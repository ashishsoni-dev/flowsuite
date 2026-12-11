import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Database, Layers, Server, ShieldAlert } from 'lucide-react';
import { api } from '../lib/api';
import { useWorkspace } from '../context/WorkspaceContext';
import { PlanInfo } from '../types/workspace';

interface HealthPayload {
  service: string;
  version: string;
  dependencies: {
    database: string;
    databaseLatencyMs?: number;
    redis: string;
    redisLatencyMs?: number;
  };
}

export function FoundationDashboardPage() {
  const { session } = useWorkspace();
  const [plans, setPlans] = useState<PlanInfo[]>([]);
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/health'), api.get('/plans')])
      .then(([healthRes, plansRes]) => {
        if (!active) return;
        setHealth(healthRes.data);
        setPlans(plansRes.data?.data ?? []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Unable to reach FlowSuite API');
      });
    return () => {
      active = false;
    };
  }, []);

  const seatsPct = Math.round((session.usage.seatsUsed / session.plan.maxSeats) * 100);
  const projectsLimit = session.plan.maxProjects ?? 999;
  const projectsPct = session.plan.maxProjects
    ? Math.round((session.usage.projectsUsed / session.plan.maxProjects) * 100)
    : 10;
  const apiPct = Math.round(
    (session.usage.apiRequestsUsed / session.plan.maxApiRequestsPerMonth) * 100
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Workspace Overview</h1>
          <p className="mt-1 text-sm text-slate-500">
            Phase 1 Foundation Shell • Connected to PostgreSQL 16 & Redis 7
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            to="/403"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-[#F59E0B]" />
            Test 403 Screen
          </Link>
          <Link
            to="/invalid-route"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5257] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B3F44]"
          >
            Test 404 Screen
          </Link>
        </div>
      </div>

      {/* Live API Connection Status Banner */}
      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          API Connection Error: {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Seats Used
              </span>
              <span className="text-xs font-bold text-[#14B8A6]">{seatsPct}%</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {session.usage.seatsUsed}{' '}
              <span className="text-sm font-normal text-slate-500">
                / {session.plan.maxSeats} seats
              </span>
            </p>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#14B8A6]"
                style={{ width: `${Math.min(seatsPct, 100)}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Active Projects
              </span>
              <span className="text-xs font-bold text-[#14B8A6]">{projectsPct}%</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {session.usage.projectsUsed}{' '}
              <span className="text-sm font-normal text-slate-500">
                / {session.plan.maxProjects ?? 'Unlimited'} projects
              </span>
            </p>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#14B8A6]"
                style={{ width: `${Math.min((session.usage.projectsUsed / projectsLimit) * 100, 100)}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                API Requests (This Month)
              </span>
              <span className="text-xs font-bold text-[#14B8A6]">{apiPct}%</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {session.usage.apiRequestsUsed.toLocaleString()}{' '}
              <span className="text-sm font-normal text-slate-500">
                / {session.plan.maxApiRequestsPerMonth.toLocaleString()}
              </span>
            </p>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#14B8A6]"
                style={{ width: `${Math.min(apiPct, 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Backend Dependencies & Live PostgreSQL Plan Catalog */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Live Stack Telemetry</h2>
          <p className="mt-0.5 text-xs text-slate-500">Real-time probe from GET /api/health</p>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
              <span className="flex items-center gap-2 font-medium text-slate-700">
                <Server className="h-4 w-4 text-[#0F5257]" /> Express API
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> {health ? 'Online' : 'Checking...'}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
              <span className="flex items-center gap-2 font-medium text-slate-700">
                <Database className="h-4 w-4 text-[#0F5257]" /> PostgreSQL 16
              </span>
              <span className="text-xs font-semibold text-emerald-700">
                {health?.dependencies.database ?? 'checking'}
                {health?.dependencies.databaseLatencyMs !== undefined
                  ? ` (${health.dependencies.databaseLatencyMs}ms)`
                  : ''}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
              <span className="flex items-center gap-2 font-medium text-slate-700">
                <Layers className="h-4 w-4 text-[#0F5257]" /> Redis 7
              </span>
              <span className="text-xs font-semibold text-emerald-700">
                {health?.dependencies.redis ?? 'checking'}
                {health?.dependencies.redisLatencyMs !== undefined
                  ? ` (${health.dependencies.redisLatencyMs}ms)`
                  : ''}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Database-Driven Subscription Tiers (GET /api/plans)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                PRD Section 7 limits loaded live from PostgreSQL
              </p>
            </div>
            <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-[#0F5257]">
              {plans.length} Plans Active
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {plans.map((plan) => (
              <div
                key={plan.code}
                className={`rounded-xl border p-4 ${
                  plan.code === session.plan.code
                    ? 'border-[#14B8A6] bg-teal-50/30'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0F5257]">
                    {plan.name}
                  </span>
                  {plan.code === session.plan.code && (
                    <span className="rounded bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-bold text-[#D97706]">
                      CURRENT
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xl font-bold text-slate-900">
                  ₹{plan.priceInr}
                  <span className="text-xs font-normal text-slate-500">/mo</span>
                </p>
                <ul className="mt-3 space-y-1 text-xs text-slate-600">
                  <li>• {plan.maxSeats} Seats</li>
                  <li>• {plan.maxProjects ?? 'Unlimited'} Projects</li>
                  <li>• {plan.maxApiRequestsPerMonth.toLocaleString()} API req/mo</li>
                  <li>
                    •{' '}
                    {plan.entitlements.includes('ADVANCED_ANALYTICS')
                      ? 'Advanced Analytics'
                      : 'Basic Analytics'}
                  </li>
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
