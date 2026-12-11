import { BillingCycle, SubscriptionStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { writeAuditLog } from './auditService';

function buildHttpError(statusCode: number, code: string, message: string) {
  const err = new Error(message) as Error & { statusCode: number; code: string };
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

export async function getBillingSummary(organizationId: string) {
  const [plans, subscription, usage, org] = await Promise.all([
    prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { priceInr: 'asc' },
    }),
    prisma.subscription.findUnique({
      where: { organizationId },
      include: { plan: true },
    }),
    prisma.usageCounter.findUnique({
      where: { organizationId },
    }),
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true, slug: true },
    }),
  ]);

  if (!subscription || !org) {
    throw buildHttpError(404, 'SUBSCRIPTION_NOT_FOUND', 'Organization subscription record not found.');
  }

  return {
    organization: org,
    subscription: {
      id: subscription.id,
      status: subscription.status,
      billingCycle: subscription.billingCycle,
      currentPeriodStart: subscription.currentPeriodStart,
      currentPeriodEnd: subscription.currentPeriodEnd,
      cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
      gracePeriodEndsAt: subscription.gracePeriodEndsAt,
      stripeCustomerId: subscription.stripeCustomerId,
      stripeSubscriptionId: subscription.stripeSubscriptionId,
      plan: subscription.plan,
    },
    usage: usage || {
      seatsUsed: 1,
      projectsUsed: 0,
      apiRequestsUsed: 0,
    },
    plans,
  };
}

export async function createCheckoutSession(params: {
  organizationId: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  planCode: string;
  billingCycle: BillingCycle;
}) {
  const targetPlan = await prisma.plan.findUnique({
    where: { code: params.planCode.toUpperCase() },
  });

  if (!targetPlan || !targetPlan.isActive) {
    throw buildHttpError(404, 'PLAN_NOT_FOUND', 'Selected subscription plan does not exist.');
  }

  const currentSub = await prisma.subscription.findUnique({
    where: { organizationId: params.organizationId },
    include: { plan: true },
  });

  if (!currentSub) {
    throw buildHttpError(404, 'SUBSCRIPTION_NOT_FOUND', 'Subscription record not found.');
  }

  // Handle downgrade to FREE directly with quota validation
  if (targetPlan.code === 'FREE') {
    const usage = await prisma.usageCounter.findUnique({
      where: { organizationId: params.organizationId },
    });

    if (usage && usage.seatsUsed > targetPlan.maxSeats) {
      throw buildHttpError(
        409,
        'PLAN_DOWNGRADE_BLOCKED',
        `Cannot switch to Free plan while using ${usage.seatsUsed} seats (Free limit: ${targetPlan.maxSeats}). Remove extra members first.`
      );
    }

    if (usage && targetPlan.maxProjects !== null && usage.projectsUsed > targetPlan.maxProjects) {
      throw buildHttpError(
        409,
        'PLAN_DOWNGRADE_BLOCKED',
        `Cannot switch to Free plan with ${usage.projectsUsed} active projects (Free limit: ${targetPlan.maxProjects}). Delete or archive extra projects first.`
      );
    }

    const updated = await prisma.subscription.update({
      where: { organizationId: params.organizationId },
      data: {
        planId: targetPlan.id,
        status: SubscriptionStatus.ACTIVE,
        billingCycle: params.billingCycle,
        cancelAtPeriodEnd: false,
        gracePeriodEndsAt: null,
      },
      include: { plan: true },
    });

    await writeAuditLog({
      organizationId: params.organizationId,
      actorId: params.actorId,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: 'BILLING_PLAN_CHANGED',
      targetType: 'Subscription',
      targetId: updated.id,
      details: `Switched subscription plan from ${currentSub.plan.name} to ${targetPlan.name}`,
    });

    return {
      mode: 'DIRECT_SWITCH' as const,
      sessionId: null,
      plan: targetPlan,
      billingCycle: params.billingCycle,
      amountInr: 0,
      subscription: updated,
    };
  }

  // Self-contained local checkout session (no external payment gateway required)
  const amountInr =
    params.billingCycle === 'YEARLY'
      ? Math.round(targetPlan.priceInr * 12 * 0.8)
      : targetPlan.priceInr;

  const sessionId = `chk_local_${Date.now()}`;

  return {
    mode: 'LOCAL_CHECKOUT' as const,
    sessionId,
    plan: targetPlan,
    billingCycle: params.billingCycle,
    amountInr,
  };
}

export async function completeLocalCheckout(params: {
  organizationId: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  planCode: string;
  billingCycle: BillingCycle;
  sessionId?: string;
}) {
  const targetPlan = await prisma.plan.findUnique({
    where: { code: params.planCode.toUpperCase() },
  });

  if (!targetPlan) {
    throw buildHttpError(404, 'PLAN_NOT_FOUND', 'Plan not found.');
  }

  const periodDays = params.billingCycle === 'YEARLY' ? 365 : 30;
  const now = new Date();
  const periodEnd = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);

  const updated = await prisma.subscription.update({
    where: { organizationId: params.organizationId },
    data: {
      planId: targetPlan.id,
      status: SubscriptionStatus.ACTIVE,
      billingCycle: params.billingCycle,
      stripeCustomerId: `cus_local_${params.organizationId.slice(0, 8)}`,
      stripeSubscriptionId: `sub_local_${Date.now()}`,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: false,
      gracePeriodEndsAt: null,
    },
    include: { plan: true },
  });

  await writeAuditLog({
    organizationId: params.organizationId,
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    action: 'BILLING_SUBSCRIPTION_ACTIVATED',
    targetType: 'Subscription',
    targetId: updated.id,
    details: `Activated ${targetPlan.name} (${params.billingCycle}) subscription via Local Test Checkout`,
    metadata: { sessionId: params.sessionId || null, planCode: targetPlan.code },
  });

  return updated;
}

export async function toggleCancelSubscription(params: {
  organizationId: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  cancelAtPeriodEnd: boolean;
}) {
  const existing = await prisma.subscription.findUnique({
    where: { organizationId: params.organizationId },
    include: { plan: true },
  });

  if (!existing) {
    throw buildHttpError(404, 'SUBSCRIPTION_NOT_FOUND', 'Subscription not found.');
  }

  if (existing.plan.code === 'FREE') {
    throw buildHttpError(400, 'FREE_PLAN_NO_CANCEL', 'Free plan subscriptions do not require cancellation.');
  }

  const updated = await prisma.subscription.update({
    where: { organizationId: params.organizationId },
    data: {
      cancelAtPeriodEnd: params.cancelAtPeriodEnd,
    },
    include: { plan: true },
  });

  await writeAuditLog({
    organizationId: params.organizationId,
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    action: params.cancelAtPeriodEnd ? 'BILLING_CANCEL_SCHEDULED' : 'BILLING_SUBSCRIPTION_RESUMED',
    targetType: 'Subscription',
    targetId: updated.id,
    details: params.cancelAtPeriodEnd
      ? `Scheduled ${existing.plan.name} subscription to cancel at period end`
      : `Resumed ${existing.plan.name} subscription renewal`,
  });

  return updated;
}

export async function handleBillingWebhookEvent(rawBody: Buffer) {
  let event: any;

  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw buildHttpError(400, 'INVALID_WEBHOOK_PAYLOAD', 'Malformed JSON webhook payload.');
  }

  const eventType: string = event?.type || '';
  const obj = event?.data?.object || {};

  if (eventType === 'checkout.session.completed') {
    const organizationId = obj.metadata?.organizationId;
    const planCode = obj.metadata?.planCode;
    const billingCycle = (obj.metadata?.billingCycle as BillingCycle) || 'MONTHLY';

    if (organizationId && planCode) {
      const plan = await prisma.plan.findUnique({ where: { code: planCode } });
      if (plan) {
        const periodDays = billingCycle === 'YEARLY' ? 365 : 30;
        const now = new Date();
        await prisma.subscription.update({
          where: { organizationId },
          data: {
            planId: plan.id,
            status: SubscriptionStatus.ACTIVE,
            billingCycle,
            stripeCustomerId: obj.customer || undefined,
            stripeSubscriptionId: obj.subscription || undefined,
            currentPeriodStart: now,
            currentPeriodEnd: new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000),
            cancelAtPeriodEnd: false,
            gracePeriodEndsAt: null,
          },
        });

        await writeAuditLog({
          organizationId,
          actorId: obj.metadata?.actorId || null,
          actorEmail: obj.metadata?.actorEmail || 'billing-webhook@flowsuite.local',
          actorRole: 'SYSTEM',
          action: 'WEBHOOK_CHECKOUT_COMPLETED',
          targetType: 'Subscription',
          details: `Billing webhook activated ${plan.name} (${billingCycle})`,
        });
      }
    }
  } else if (eventType === 'invoice.payment_failed') {
    const stripeCustomerId = obj.customer;
    const organizationId = obj.metadata?.organizationId;
    const sub = stripeCustomerId
      ? await prisma.subscription.findFirst({ where: { stripeCustomerId } })
      : organizationId
        ? await prisma.subscription.findUnique({ where: { organizationId } })
        : null;

    if (sub) {
      const graceEnd = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await prisma.subscription.update({
        where: { id: sub.id },
        data: {
          status: SubscriptionStatus.PAST_DUE,
          gracePeriodEndsAt: graceEnd,
        },
      });

      await writeAuditLog({
        organizationId: sub.organizationId,
        actorEmail: 'billing-webhook@flowsuite.local',
        actorRole: 'SYSTEM',
        action: 'WEBHOOK_PAYMENT_FAILED',
        targetType: 'Subscription',
        targetId: sub.id,
        details: 'Subscription marked PAST_DUE with 7-day grace period after simulated payment failure',
      });
    }
  } else if (eventType === 'customer.subscription.deleted') {
    const stripeSubscriptionId = obj.id;
    const organizationId = obj.metadata?.organizationId;
    const freePlan = await prisma.plan.findUnique({ where: { code: 'FREE' } });

    if (freePlan) {
      const sub = stripeSubscriptionId
        ? await prisma.subscription.findFirst({ where: { stripeSubscriptionId } })
        : organizationId
          ? await prisma.subscription.findUnique({ where: { organizationId } })
          : null;

      if (sub) {
        await prisma.subscription.update({
          where: { id: sub.id },
          data: {
            planId: freePlan.id,
            status: SubscriptionStatus.ACTIVE,
            stripeSubscriptionId: null,
            cancelAtPeriodEnd: false,
            gracePeriodEndsAt: null,
          },
        });

        await writeAuditLog({
          organizationId: sub.organizationId,
          actorEmail: 'billing-webhook@flowsuite.local',
          actorRole: 'SYSTEM',
          action: 'WEBHOOK_SUBSCRIPTION_CANCELLED',
          targetType: 'Subscription',
          targetId: sub.id,
          details: 'Subscription reverted to Free plan after cancellation webhook event',
        });
      }
    }
  }

  return { received: true, type: eventType };
}
