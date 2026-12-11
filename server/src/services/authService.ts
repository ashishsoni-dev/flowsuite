import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { signAccessToken, signRefreshToken, verifyRefreshToken, WorkspaceRole } from '../lib/jwt';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

function slugifyOrg(name: string): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'workspace';
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}

async function getOrgSummary(organizationId: string) {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, name: true },
  });

  const subscription = await prisma.subscription.findUnique({
    where: { organizationId },
    include: { plan: { select: { code: true } } },
  });

  return {
    organizationId,
    organizationName: org?.name || 'Workspace',
    planCode: subscription?.plan.code || 'FREE',
  };
}

export async function registerWorkspace(input: {
  name: string;
  email: string;
  password: string;
  organizationName: string;
}) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existingUser) {
    const err = new Error('An account with this email already exists.') as Error & { statusCode?: number; code?: string };
    err.statusCode = 409;
    err.code = 'EMAIL_IN_USE';
    throw err;
  }

  const freePlan = await prisma.plan.findUnique({ where: { code: 'FREE' } });
  if (!freePlan) {
    const err = new Error('Default FREE plan is not seeded in database.') as Error & { statusCode?: number; code?: string };
    err.statusCode = 500;
    err.code = 'PLAN_MISSING';
    throw err;
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        fullName: input.name.trim(),
        email: normalizedEmail,
        passwordHash,
      },
    });

    const org = await tx.organization.create({
      data: {
        name: input.organizationName.trim(),
        slug: slugifyOrg(input.organizationName),
      },
    });

    await tx.membership.create({
      data: {
        userId: user.id,
        organizationId: org.id,
        role: 'OWNER',
      },
    });

    const now = new Date();
    const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    await tx.subscription.create({
      data: {
        organizationId: org.id,
        planId: freePlan.id,
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
      },
    });

    await tx.auditLog.create({
      data: {
        organizationId: org.id,
        actorId: user.id,
        actorEmail: user.email,
        actorRole: 'OWNER',
        action: 'WORKSPACE_CREATED',
        targetType: 'ORGANIZATION',
        targetId: org.id,
        details: `Created workspace "${org.name}" on ${freePlan.code} plan`,
        metadata: {
          ownerEmail: user.email,
          planCode: freePlan.code,
        },
      },
    });

    return { user, org, planCode: freePlan.code };
  });

  const tokenId = crypto.randomUUID();
  const accessToken = signAccessToken({
    sub: result.user.id,
    email: result.user.email,
    organizationId: result.org.id,
    role: 'OWNER',
  });
  const refreshToken = signRefreshToken({
    sub: result.user.id,
    organizationId: result.org.id,
    tokenId,
  });

  return {
    accessToken,
    refreshToken,
    user: {
      id: result.user.id,
      fullName: result.user.fullName,
      email: result.user.email,
      role: 'OWNER' as const,
      organizationId: result.org.id,
      organizationName: result.org.name,
      planCode: result.planCode,
    },
  };
}

export async function loginUser(input: { email: string; password: string }) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const attemptKey = `login_fail:${normalizedEmail}`;

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      membership: true,
    },
  });

  if (!user) {
    const err = new Error('Invalid email or password.') as Error & { statusCode?: number; code?: string };
    err.statusCode = 401;
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }

  const recentFailures = await prisma.auditLog.count({
    where: {
      action: 'LOGIN_FAILED',
      targetId: user.id,
      createdAt: { gte: new Date(Date.now() - LOCKOUT_WINDOW_MS) },
    },
  });

  if (recentFailures >= MAX_FAILED_ATTEMPTS) {
    const err = new Error('Too many failed login attempts for this account. Try again in 15 minutes.') as Error & {
      statusCode?: number;
      code?: string;
    };
    err.statusCode = 429;
    err.code = 'ACCOUNT_RATE_LIMITED';
    throw err;
  }

  const passwordValid = await bcrypt.compare(input.password, user.passwordHash);
  const primaryMembership = user.membership;

  if (!passwordValid || !primaryMembership) {
    if (primaryMembership) {
      await prisma.auditLog.create({
        data: {
          organizationId: primaryMembership.organizationId,
          actorId: user.id,
          actorEmail: user.email,
          actorRole: primaryMembership.role,
          action: 'LOGIN_FAILED',
          targetType: 'USER',
          targetId: user.id,
          details: `Failed login attempt for ${normalizedEmail}`,
          metadata: { email: normalizedEmail, attemptKey },
        },
      });
    }
    const err = new Error('Invalid email or password.') as Error & { statusCode?: number; code?: string };
    err.statusCode = 401;
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }

  const orgSummary = await getOrgSummary(primaryMembership.organizationId);
  const tokenId = crypto.randomUUID();
  const role = primaryMembership.role as WorkspaceRole;
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    organizationId: primaryMembership.organizationId,
    role,
  });
  const refreshToken = signRefreshToken({
    sub: user.id,
    organizationId: primaryMembership.organizationId,
    tokenId,
  });

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role,
      organizationId: orgSummary.organizationId,
      organizationName: orgSummary.organizationName,
      planCode: orgSummary.planCode,
    },
  };
}

export async function refreshSession(refreshToken: string) {
  let payload: ReturnType<typeof verifyRefreshToken>;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    const err = new Error('Invalid or expired refresh token.') as Error & { statusCode?: number; code?: string };
    err.statusCode = 401;
    err.code = 'INVALID_REFRESH_TOKEN';
    throw err;
  }

  const membership = await prisma.membership.findFirst({
    where: {
      userId: payload.sub,
      organizationId: payload.organizationId,
    },
  });

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, fullName: true, email: true },
  });

  if (!membership || !user) {
    const err = new Error('Session is no longer valid.') as Error & { statusCode?: number; code?: string };
    err.statusCode = 401;
    err.code = 'INVALID_REFRESH_TOKEN';
    throw err;
  }

  const orgSummary = await getOrgSummary(membership.organizationId);
  const role = membership.role as WorkspaceRole;
  const nextAccessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    organizationId: membership.organizationId,
    role,
  });
  const nextRefreshToken = signRefreshToken({
    sub: user.id,
    organizationId: membership.organizationId,
    tokenId: crypto.randomUUID(),
  });

  return {
    accessToken: nextAccessToken,
    refreshToken: nextRefreshToken,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role,
      organizationId: orgSummary.organizationId,
      organizationName: orgSummary.organizationName,
      planCode: orgSummary.planCode,
    },
  };
}

const resetTokenStore = new Map<string, { userId: string; email: string; expiresAt: number }>();

export async function requestPasswordReset(email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (!user) {
    return {
      message: 'If an account exists for that email, a reset token has been generated.',
      resetToken: null,
      resetUrl: null,
    };
  }

  const resetToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + 60 * 60 * 1000;
  resetTokenStore.set(resetToken, { userId: user.id, email: user.email, expiresAt });

  return {
    message: 'Password reset token generated (valid for 60 minutes).',
    resetToken,
    resetUrl: `/reset-password?token=${resetToken}&email=${encodeURIComponent(user.email)}`,
  };
}

export async function confirmPasswordReset(token: string, newPassword: string) {
  const entry = resetTokenStore.get(token);
  if (!entry || entry.expiresAt < Date.now()) {
    const err = new Error('Password reset token is invalid or has expired.') as Error & {
      statusCode?: number;
      code?: string;
    };
    err.statusCode = 400;
    err.code = 'INVALID_RESET_TOKEN';
    throw err;
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id: entry.userId },
    data: { passwordHash },
  });

  resetTokenStore.delete(token);
  return { message: 'Password updated successfully. You can now sign in.' };
}


