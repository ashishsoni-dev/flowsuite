import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type BillingCycle = 'MONTHLY' | 'YEARLY';

interface PlanItem {
  id: string;
  code: 'FREE' | 'STARTER' | 'PRO';
  name: string;
  description: string;
  priceInr: number;
  maxSeats: number;
  maxProjects: number | null;
  maxApiRequestsPerMonth: number;
  entitlements: string[];
}

interface BillingSummary {
  organization: { id: string; name: string; slug: string };
  subscription: {
    id: string;
    status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED';
    billingCycle: BillingCycle;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    cancelAtPeriodEnd: boolean;
    gracePeriodEndsAt: string | null;
    stripeCustomerId: string | null;
    stripeSubscriptionId: string | null;
    plan: PlanItem;
  };
  usage: {
    seatsUsed: number;
    projectsUsed: number;
    apiRequestsUsed: number;
  };
  plans: PlanItem[];
}

interface CheckoutModalState {
  plan: PlanItem;
  billingCycle: BillingCycle;
  amountInr: number;
  sessionId: string;
  paymentMethod: 'UPI' | 'CARD' | 'NETBANKING';
}

export default function BillingPage() {
  const { user, refreshUser } = useAuth();
  const [data, setData] = useState<BillingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>('MONTHLY');
  const [processingPlan, setProcessingPlan] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [checkoutModal, setCheckoutModal] = useState<CheckoutModalState | null>(null);
  const [confirmingPayment, setConfirmingPayment] = useState(false);

  const isOwner = user?.role === 'OWNER';

  async function loadBilling() {
    try {
      setLoading(true);
      const res = await api.get<{ success: boolean; data: BillingSummary }>('/billing');
      setData(res.data.data);
      if (res.data.data?.subscription?.billingCycle) {
        setSelectedCycle(res.data.data.subscription.billingCycle);
      }
    } catch (err: any) {
      setBanner({
        type: 'error',
        message: err?.response?.data?.error?.message || 'Unable to load billing details.',
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBilling();
  }, []);

  async function handleSelectPlan(plan: PlanItem) {
    if (!isOwner) return;
    setBanner(null);
    setProcessingPlan(plan.code);

    try {
      const res = await api.post<{
        success: boolean;
        data: {
          mode: 'DIRECT_SWITCH' | 'LOCAL_CHECKOUT';
          sessionId: string | null;
          plan: PlanItem;
          billingCycle: BillingCycle;
          amountInr: number;
        };
      }>('/billing/checkout', {
        planCode: plan.code,
        billingCycle: selectedCycle,
      });

      const payload = res.data.data;

      if (payload.mode === 'DIRECT_SWITCH') {
        await loadBilling();
        await refreshUser();
        setBanner({
          type: 'success',
          message: `Switched workspace to the ${plan.name} plan.`,
        });
      } else if (payload.sessionId) {
        setCheckoutModal({
          plan: payload.plan,
          billingCycle: payload.billingCycle,
          amountInr: payload.amountInr,
          sessionId: payload.sessionId,
          paymentMethod: 'UPI',
        });
      }
    } catch (err: any) {
      setBanner({
        type: 'error',
        message: err?.response?.data?.error?.message || 'Unable to initiate plan change.',
      });
    } finally {
      setProcessingPlan(null);
    }
  }

  async function handleConfirmLocalPayment() {
    if (!checkoutModal) return;
    setConfirmingPayment(true);
    setBanner(null);

    try {
      await api.post('/billing/checkout/complete-test', {
        planCode: checkoutModal.plan.code,
        billingCycle: checkoutModal.billingCycle,
        sessionId: checkoutModal.sessionId,
      });

      const upgradedName = checkoutModal.plan.name;
      setCheckoutModal(null);
      await loadBilling();
      await refreshUser();
      setBanner({
        type: 'success',
        message: `Subscription upgraded to ${upgradedName} (${checkoutModal.billingCycle}). New workspace quotas are active immediately.`,
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        message: err?.response?.data?.error?.message || 'Test checkout confirmation failed.',
      });
    } finally {
      setConfirmingPayment(false);
    }
  }

  async function handleToggleCancel(cancelAtPeriodEnd: boolean) {
    if (!isOwner) return;
    setBanner(null);
    try {
      await api.post('/billing/cancel', { cancelAtPeriodEnd });
      await loadBilling();
      setBanner({
        type: 'success',
        message: cancelAtPeriodEnd
          ? 'Subscription scheduled to cancel at the end of the current billing period.'
          : 'Auto-renewal resumed for your active subscription.',
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        message: err?.response?.data?.error?.message || 'Unable to update renewal status.',
      });
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 rounded-2xl bg-white border border-[#E2E8F0]" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-96 rounded-2xl bg-white border border-[#E2E8F0]" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { subscription, usage, plans } = data;
  const activePlan = subscription.plan;

  function formatDisplayPrice(plan: PlanItem) {
    if (plan.priceInr === 0) return '₹0';
    if (selectedCycle === 'YEARLY') {
      const monthlyEquivalent = Math.round(plan.priceInr * 0.8);
      return `₹${monthlyEquivalent}`;
    }
    return `₹${plan.priceInr}`;
  }

  return (
    <div className="space-y-6">
      {/* Header & Billing Cycle Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Billing &amp; Subscription Plans</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage your workspace plan, usage limits, and renewal schedule in INR (built-in offline test mode).
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl bg-white border border-[#E2E8F0] p-1 self-start">
          <button
            type="button"
            onClick={() => setSelectedCycle('MONTHLY')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              selectedCycle === 'MONTHLY'
                ? 'bg-[#0F5257] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setSelectedCycle('YEARLY')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              selectedCycle === 'YEARLY'
                ? 'bg-[#0F5257] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Yearly</span>
            <span className="rounded-full bg-[#FFFBEB] text-[#B45309] border border-[#F59E0B]/40 px-1.5 py-0.2 text-[10px] font-bold">
              Save 20%
            </span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`rounded-xl border p-3.5 text-xs flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{banner.message}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="p-1 hover:opacity-70">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Current Subscription & Usage Summary Card */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Current Plan
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#CCFBF1]/70 border border-[#14B8A6]/40 px-2.5 py-0.5 text-xs font-bold text-[#0F5257]">
                <Crown className="h-3.5 w-3.5" />
                {activePlan.name}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  subscription.status === 'PAST_DUE'
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {subscription.status}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Billing Cycle: <span className="font-semibold text-slate-700">{subscription.billingCycle}</span> •
              Current period ends{' '}
              <span className="font-semibold text-slate-700">
                {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
              </span>
              {subscription.cancelAtPeriodEnd && (
                <span className="ml-2 font-semibold text-[#B45309]">
                  (Cancels at period end)
                </span>
              )}
            </p>
          </div>

          {isOwner && activePlan.code !== 'FREE' && (
            <div>
              {subscription.cancelAtPeriodEnd ? (
                <button
                  type="button"
                  onClick={() => handleToggleCancel(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Resume Auto-Renewal</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleToggleCancel(true)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel at Period End
                </button>
              )}
            </div>
          )}
        </div>

        {/* Live Entitlement Usage Bars */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Team Seats</span>
              <span className="font-bold text-[#0F5257]">
                {usage.seatsUsed} / {activePlan.maxSeats}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-[#14B8A6] rounded-full"
                style={{
                  width: `${Math.min(100, Math.round((usage.seatsUsed / activePlan.maxSeats) * 100))}%`,
                }}
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Active Projects</span>
              <span className="font-bold text-[#0F5257]">
                {usage.projectsUsed} / {activePlan.maxProjects === null ? 'Unlimited' : activePlan.maxProjects}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-[#0F5257] rounded-full"
                style={{
                  width:
                    activePlan.maxProjects === null
                      ? '25%'
                      : `${Math.min(100, Math.round((usage.projectsUsed / activePlan.maxProjects) * 100))}%`,
                }}
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Monthly API Quota</span>
              <span className="font-bold text-[#0F5257]">
                {usage.apiRequestsUsed.toLocaleString()} / {activePlan.maxApiRequestsPerMonth.toLocaleString()}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-[#F59E0B] rounded-full"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((usage.apiRequestsUsed / activePlan.maxApiRequestsPerMonth) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Pricing Tier Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {plans.map((plan) => {
          const isCurrent = plan.code === activePlan.code && subscription.billingCycle === selectedCycle;
          const isPopular = plan.code === 'STARTER';

          return (
            <div
              key={plan.id}
              className={`rounded-2xl bg-white p-6 flex flex-col justify-between transition-all ${
                isPopular
                  ? 'border-2 border-[#0F5257] shadow-md relative'
                  : 'border border-[#E2E8F0] shadow-sm'
              }`}
            >
              {isPopular && (
                <span className="absolute -top-3 right-5 inline-flex items-center gap-1 rounded-full bg-[#F59E0B] px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950 shadow-sm">
                  <Sparkles className="h-3 w-3" />
                  Most Popular
                </span>
              )}

              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{plan.name}</h2>
                  <p className="text-xs text-slate-500 mt-1">{plan.description}</p>
                </div>

                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold text-slate-900">
                    {formatDisplayPrice(plan)}
                  </span>
                  <span className="text-xs text-slate-500">
                    / month {plan.priceInr > 0 && selectedCycle === 'YEARLY' ? '(billed yearly)' : ''}
                  </span>
                </div>

                <ul className="space-y-2.5 pt-3 border-t border-slate-100 text-xs text-slate-700">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#14B8A6] shrink-0" />
                    <span>
                      Up to <strong>{plan.maxSeats}</strong> workspace seats
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#14B8A6] shrink-0" />
                    <span>
                      <strong>
                        {plan.maxProjects === null ? 'Unlimited' : plan.maxProjects}
                      </strong>{' '}
                      active projects
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-[#14B8A6] shrink-0" />
                    <span>
                      <strong>{plan.maxApiRequestsPerMonth.toLocaleString()}</strong> API requests / month
                    </span>
                  </li>
                  {plan.entitlements.map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-[#14B8A6] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-6">
                {isCurrent ? (
                  <button
                    type="button"
                    disabled
                    className="w-full rounded-xl bg-slate-100 py-2.5 text-xs font-bold text-slate-500 cursor-default"
                  >
                    Current Active Plan
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!isOwner || processingPlan === plan.code}
                    onClick={() => handleSelectPlan(plan)}
                    className={`w-full rounded-xl py-2.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                      isPopular
                        ? 'bg-[#0F5257] hover:bg-[#0B3E42] text-white'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {processingPlan === plan.code
                      ? 'Preparing Checkout...'
                      : !isOwner
                        ? 'Owner Access Required'
                        : plan.code === 'FREE'
                          ? 'Downgrade to Free'
                          : `Upgrade to ${plan.name}`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Self-Contained Local Test Checkout Modal */}
      {checkoutModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-md w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-[#CCFBF1] flex items-center justify-center text-[#0F5257]">
                  <CreditCard className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">FlowSuite Local Test Checkout</h3>
                  <p className="text-[11px] text-slate-500">
                    Offline sandbox — no external payment account required
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Workspace</span>
                <span className="font-semibold text-slate-900">{data.organization.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Selected Plan</span>
                <span className="font-bold text-[#0F5257]">
                  {checkoutModal.plan.name} ({checkoutModal.billingCycle})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Session ID</span>
                <span className="font-mono text-[11px] text-slate-600">{checkoutModal.sessionId}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm">
                <span className="font-bold text-slate-900">Total Payable (INR)</span>
                <span className="font-extrabold text-slate-900">
                  ₹{checkoutModal.amountInr.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Simulated Payment Method
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['UPI', 'CARD', 'NETBANKING'] as const).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setCheckoutModal({ ...checkoutModal, paymentMethod: method })}
                    className={`rounded-lg border py-2 text-xs font-bold transition-colors ${
                      checkoutModal.paymentMethod === method
                        ? 'border-[#0F5257] bg-[#CCFBF1]/40 text-[#0F5257]'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {method === 'NETBANKING' ? 'NetBanking' : method}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#FFFBEB] border border-[#F59E0B]/40 p-3 text-[11px] text-[#92400E] flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[#D97706]" />
              <span>
                Clicking <strong>Simulate Successful Payment</strong> immediately upgrades your tenant
                subscription, updates seat/project quotas, and writes an immutable audit log entry.
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCheckoutModal(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmingPayment}
                onClick={handleConfirmLocalPayment}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
              >
                {confirmingPayment && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{confirmingPayment ? 'Activating...' : 'Simulate Successful Payment'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
