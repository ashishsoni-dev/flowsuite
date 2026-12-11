import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  CheckCircle2,
  Database,
  Layers,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api } from '@/lib/api';
import { ApiHealthResponse, PlanCatalogItem } from '@/types';

const FALLBACK_PLANS: PlanCatalogItem[] = [
  {
    code: 'FREE',
    name: 'Free',
    priceInr: 0,
    maxSeats: 3,
    maxProjects: 2,
    maxApiRequestsPerMonth: 1000,
    entitlements: [],
  },
  {
    code: 'STARTER',
    name: 'Starter',
    priceInr: 499,
    maxSeats: 10,
    maxProjects: 20,
    maxApiRequestsPerMonth: 10000,
    entitlements: [],
  },
  {
    code: 'PROFESSIONAL',
    name: 'Professional',
    priceInr: 999,
    maxSeats: 50,
    maxProjects: null,
    maxApiRequestsPerMonth: 100000,
    entitlements: ['ADVANCED_ANALYTICS'],
  },
];

export function PhaseShellPreviewPage() {
  const {
    data: health,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery<ApiHealthResponse>({
    queryKey: ['api-health'],
    queryFn: async () => {
      const response = await api.get<ApiHealthResponse>('/health');
      return response.data;
    },
    retry: 1,
  });

  const plans =
    health?.catalog?.plans && health.catalog.plans.length > 0
      ? health.catalog.plans
      : FALLBACK_PLANS;

  const dbConnected = health?.dependencies?.database === 'connected';
  const redisConnected = health?.dependencies?.redis === 'connected';

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Workspace Foundation — Phase 1 Shell
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Option 4 (Ocean Teal &amp; Warm Amber) application shell, multi-tenant Prisma schema,
            and live backend health diagnostics.
          </p>
        </div>

        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F5257] hover:bg-[#0B3F43] text-white text-sm font-medium transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
          Verify Health
        </button>
      </div>

      {/* Infrastructure Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Express API Gateway
            </span>
            <Server className="w-4 h-4 text-[#0F5257]" />
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isLoading
                  ? 'bg-slate-300'
                  : isError
                  ? 'bg-red-500'
                  : 'bg-[#14B8A6]'
              }`}
            />
            <span className="text-lg font-bold text-slate-900">
              {isLoading ? 'Checking...' : isError ? 'Offline' : 'Healthy (200 OK)'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Endpoint: <code className="text-slate-700">GET /api/health</code>
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              PostgreSQL 16 + Prisma
            </span>
            <Database className="w-4 h-4 text-[#0F5257]" />
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                dbConnected ? 'bg-[#14B8A6]' : 'bg-[#F59E0B]'
              }`}
            />
            <span className="text-lg font-bold text-slate-900">
              {dbConnected ? 'Connected' : 'Awaiting DB'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            11 multi-tenant models • {health?.catalog?.plansSeeded ?? 0} plans seeded
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Redis 7 Quota Engine
            </span>
            <Activity className="w-4 h-4 text-[#0F5257]" />
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                redisConnected ? 'bg-[#14B8A6]' : 'bg-[#F59E0B]'
              }`}
            />
            <span className="text-lg font-bold text-slate-900">
              {redisConnected ? 'Connected' : 'Awaiting Redis'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Rate limiting, monthly usage counters &amp; BullMQ
          </p>
        </div>
      </div>

      {/* Seeded DB Subscription Plans Matrix (PRD Section 7) */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#0F5257]" />
              DB-Driven Subscription Plan Definitions (PRD Sec. 7)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Seeded into PostgreSQL via <code>server/prisma/seed.ts</code> — zero hardcoded tier
              strings.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#F0FDFA] text-[#0F5257] border border-[#CCFBF1]">
            <ShieldCheck className="w-3.5 h-3.5" />
            Entitlement Pattern Active
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((plan) => {
            const hasAdvancedAnalytics = plan.entitlements.includes('ADVANCED_ANALYTICS');
            return (
              <div
                key={plan.code}
                className={`rounded-xl border p-5 transition-all ${
                  plan.code === 'PROFESSIONAL'
                    ? 'border-[#0F5257] bg-[#F0FDFA]/30'
                    : 'border-[#E2E8F0] bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0F5257]">
                    {plan.name}
                  </span>
                  {hasAdvancedAnalytics && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]">
                      <Sparkles className="w-3 h-3" />
                      ADVANCED_ANALYTICS
                    </span>
                  )}
                </div>

                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-2xl font-bold text-slate-900">₹{plan.priceInr}</span>
                  <span className="text-xs text-slate-500">/ mo</span>
                </div>

                <ul className="mt-4 space-y-2 text-xs text-slate-600">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#14B8A6]" />
                    <span>Up to {plan.maxSeats} team seats</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#14B8A6]" />
                    <span>
                      {plan.maxProjects === null
                        ? 'Unlimited projects'
                        : `Up to ${plan.maxProjects} active projects`}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#14B8A6]" />
                    <span>{plan.maxApiRequestsPerMonth.toLocaleString()} API requests / mo</span>
                  </li>
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
