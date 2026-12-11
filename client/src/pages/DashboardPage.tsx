import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  Layers,
  Plus,
  UserCheck,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface DashboardData {
  kpis: {
    activeProjects: number;
    openTasks: number;
    completedTasks: number;
    activeCustomers: number;
    teamMembers: number;
  };
  usageMeters: {
    planCode: string;
    planName: string;
    seats: { used: number; pending: number; limit: number };
    projects: { used: number; limit: number | null };
    apiRequests: { used: number; limit: number };
  };
  recentProjects: Array<{
    id: string;
    name: string;
    status: string;
    customerName: string | null;
    progressPercent: number;
    totalTasks: number;
    completedTasks: number;
  }>;
  recentActivity: Array<{
    id: string;
    actorEmail: string;
    actorRole: string;
    action: string;
    details: string;
    createdAt: string;
  }>;
}

const STATUS_BADGE: Record<string, string> = {
  PLANNING: 'bg-slate-100 text-slate-700 border-slate-200',
  IN_PROGRESS: 'bg-[#CCFBF1]/70 text-[#0F5257] border-[#14B8A6]/40',
  REVIEW: 'bg-[#FFFBEB] text-[#B45309] border-[#F59E0B]/40',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ARCHIVED: 'bg-slate-100 text-slate-500 border-slate-200',
};

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isMember = user?.role === 'MEMBER';
  const canCreateProject =
    user?.role === 'OWNER' || user?.role === 'ADMIN' || user?.role === 'MANAGER';

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const res = await api.get<{ success: boolean; data: DashboardData }>('/dashboard');
        if (active) setData(res.data.data);
      } catch (err: any) {
        if (active) {
          setError(err?.response?.data?.error?.message || 'Failed to load dashboard overview.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-20 rounded-2xl bg-white border border-[#E2E8F0]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-white border border-[#E2E8F0]" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-white border border-[#E2E8F0]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 text-sm text-rose-800 flex items-center gap-3">
        <AlertTriangle className="h-5 w-5 shrink-0" />
        <span>{error || 'Unable to load workspace metrics.'}</span>
      </div>
    );
  }

  const { kpis, usageMeters, recentProjects, recentActivity } = data;

  const seatPct = Math.min(100, Math.round((usageMeters.seats.used / usageMeters.seats.limit) * 100));
  const projPct =
    usageMeters.projects.limit === null
      ? 25
      : Math.min(100, Math.round((usageMeters.projects.used / usageMeters.projects.limit) * 100));
  const apiPct = Math.min(
    100,
    Math.round((usageMeters.apiRequests.used / Math.max(1, usageMeters.apiRequests.limit)) * 100)
  );

  return (
    <div className="space-y-6">
      {/* Top Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#CCFBF1]/70 border border-[#14B8A6]/40 px-3 py-1 text-xs font-semibold text-[#0F5257] mb-2">
            <span>{user?.organizationName}</span>
            <span>•</span>
            <span>{usageMeters.planName} Plan</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Workspace Overview</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isMember
              ? 'Showing projects and tasks assigned to you across this organization.'
              : 'Live tenant operations, delivery progress, and subscription quota meters.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/tasks"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <span>Open Tasks Board</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
          {canCreateProject && (
            <Link
              to="/projects"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] px-4 py-2 text-xs font-semibold text-white shadow-sm"
            >
              <Plus className="h-4 w-4" />
              <span>New Project</span>
            </Link>
          )}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {isMember ? 'Assigned Projects' : 'Active Projects'}
            </span>
            <div className="h-8 w-8 rounded-lg bg-[#CCFBF1]/70 flex items-center justify-center text-[#0F5257]">
              <FolderKanban className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">{kpis.activeProjects}</div>
          <div className="mt-1 text-[11px] text-slate-500">
            {usageMeters.projects.limit !== null
              ? `${kpis.activeProjects} of ${usageMeters.projects.limit} plan slots used`
              : 'Unlimited projects on current tier'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Open Tasks</span>
            <div className="h-8 w-8 rounded-lg bg-[#FFFBEB] flex items-center justify-center text-[#D97706]">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">{kpis.openTasks}</div>
          <div className="mt-1 text-[11px] text-slate-500">To Do &amp; In Progress items</div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Completed Tasks</span>
            <div className="h-8 w-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">{kpis.completedTasks}</div>
          <div className="mt-1 text-[11px] text-slate-500">Delivered in workspace</div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              {isMember ? 'Team Members' : 'Active Customers'}
            </span>
            <div className="h-8 w-8 rounded-lg bg-[#CCFBF1]/70 flex items-center justify-center text-[#0F5257]">
              {isMember ? <Users className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">
            {isMember ? kpis.teamMembers : kpis.activeCustomers}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {isMember ? 'Collaborating in organization' : 'Tenant-isolated CRM accounts'}
          </div>
        </div>
      </div>

      {/* Plan Usage Meters */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#0F5257]" />
              <span>Subscription Quota &amp; Usage Meters ({usageMeters.planName})</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Real-time tenant resource limits enforced across seats, projects, and API calls.
            </p>
          </div>
          {user?.role === 'OWNER' && (
            <Link
              to="/billing"
              className="text-xs font-semibold text-[#D97706] hover:text-[#B45309]"
            >
              Upgrade Plan →
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Seats Meter */}
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Team Seats</span>
              <span className="font-bold text-slate-900">
                {usageMeters.seats.used} / {usageMeters.seats.limit}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#14B8A6] transition-all"
                style={{ width: `${seatPct}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-500">
              {usageMeters.seats.pending > 0
                ? `${usageMeters.seats.pending} pending invite(s)`
                : `${Math.max(0, usageMeters.seats.limit - usageMeters.seats.used)} seats available`}
            </div>
          </div>

          {/* Projects Meter */}
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Active Projects</span>
              <span className="font-bold text-slate-900">
                {usageMeters.projects.used} /{' '}
                {usageMeters.projects.limit === null ? 'Unlimited' : usageMeters.projects.limit}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  usageMeters.projects.limit !== null &&
                  usageMeters.projects.used >= usageMeters.projects.limit
                    ? 'bg-[#F59E0B]'
                    : 'bg-[#0F5257]'
                }`}
                style={{ width: `${projPct}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-500">
              {usageMeters.projects.limit === null
                ? 'No project cap on current tier'
                : usageMeters.projects.used >= usageMeters.projects.limit
                  ? 'Project quota reached — upgrade for more'
                  : `${usageMeters.projects.limit - usageMeters.projects.used} project slot(s) remaining`}
            </div>
          </div>

          {/* API Requests Meter */}
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Monthly API Requests</span>
              <span className="font-bold text-slate-900">
                {usageMeters.apiRequests.used.toLocaleString()} /{' '}
                {usageMeters.apiRequests.limit.toLocaleString()}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#14B8A6] transition-all"
                style={{ width: `${apiPct}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-500">Resets on the 1st of each month</div>
          </div>
        </div>
      </div>

      {/* Bottom Split: Recent Projects + Workspace Activity Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900">Recent Projects</h2>
            <Link to="/projects" className="text-xs font-semibold text-[#0F5257] hover:underline">
              View All Projects →
            </Link>
          </div>

          {recentProjects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800">No projects yet</p>
              <p className="text-xs text-slate-500">
                {canCreateProject
                  ? 'Create your first project to organize tasks and assign team members.'
                  : 'You have not been assigned to any projects yet.'}
              </p>
              {canCreateProject && (
                <div className="pt-2">
                  <Link
                    to="/projects"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5257] px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create First Project</span>
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {recentProjects.map((project) => (
                <div
                  key={project.id}
                  className="rounded-xl border border-slate-200 p-4 hover:border-[#14B8A6]/60 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">{project.name}</div>
                      <div className="text-xs text-slate-500">
                        {project.customerName
                          ? `Client: ${project.customerName}`
                          : 'Internal Workspace Project'}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        STATUS_BADGE[project.status] || STATUS_BADGE.PLANNING
                      }`}
                    >
                      {project.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        {project.completedTasks} / {project.totalTasks} tasks completed
                      </span>
                      <span className="font-semibold text-slate-700">{project.progressPercent}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#14B8A6]"
                        style={{ width: `${project.progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Immutable Audit Activity Feed */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#0F5257]" />
              <span>Recent Activity</span>
            </h2>
          </div>

          {recentActivity.length === 0 ? (
            <p className="text-xs text-slate-500">No workspace events recorded yet.</p>
          ) : (
            <div className="space-y-3.5">
              {recentActivity.map((event) => (
                <div key={event.id} className="border-l-2 border-[#14B8A6] pl-3 py-0.5">
                  <div className="text-xs font-medium text-slate-800 leading-snug">
                    {event.details}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {event.actorEmail} • {new Date(event.createdAt).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
