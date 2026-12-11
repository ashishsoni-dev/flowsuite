import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  FolderKanban,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type ProjectStatus = 'PLANNING' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED' | 'ARCHIVED';

interface ProjectItem {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  customer: { id: string; companyName: string } | null;
  assignedUsers: Array<{ id: string; fullName: string; email: string }>;
  taskStats: { total: number; completed: number; progressPercent: number };
  createdAt: string;
}

interface CustomerOption {
  id: string;
  companyName: string;
}

interface MemberOption {
  userId: string;
  fullName: string;
  email: string;
  role: string;
}

const STATUS_OPTIONS: ProjectStatus[] = [
  'PLANNING',
  'IN_PROGRESS',
  'REVIEW',
  'COMPLETED',
  'ARCHIVED',
];

const STATUS_BADGE: Record<ProjectStatus, string> = {
  PLANNING: 'bg-slate-100 text-slate-700 border-slate-200',
  IN_PROGRESS: 'bg-[#CCFBF1]/70 text-[#0F5257] border-[#14B8A6]/40',
  REVIEW: 'bg-[#FFFBEB] text-[#B45309] border-[#F59E0B]/40',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ARCHIVED: 'bg-slate-100 text-slate-500 border-slate-200',
};

export default function ProjectsPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('PLANNING');
  const [customerId, setCustomerId] = useState('');
  const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [limitExceeded, setLimitExceeded] = useState(false);

  const [assignModalProject, setAssignModalProject] = useState<ProjectItem | null>(null);
  const [editAssigneeIds, setEditAssigneeIds] = useState<string[]>([]);
  const [savingAssignees, setSavingAssignees] = useState(false);

  const canManageProjects =
    user?.role === 'OWNER' || user?.role === 'ADMIN' || user?.role === 'MANAGER';
  const canDeleteProjects = user?.role === 'OWNER' || user?.role === 'ADMIN';

  async function fetchProjects() {
    try {
      setLoading(true);
      const query = statusFilter !== 'ALL' ? `?status=${statusFilter}` : '';
      const res = await api.get<{ success: boolean; data: ProjectItem[] }>(`/projects${query}`);
      setProjects(res.data.data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchProjects();
  }, [statusFilter]);

  useEffect(() => {
    if (!canManageProjects) return;
    async function loadLookups() {
      try {
        const [custRes, teamRes] = await Promise.all([
          api.get<{ success: boolean; data: CustomerOption[] }>('/customers'),
          api.get<{ success: boolean; data: { members: MemberOption[] } }>('/org/members'),
        ]);
        setCustomers(custRes.data.data || []);
        setMembers(teamRes.data.data?.members || []);
      } catch {
        // Non-blocking if lookups fail
      }
    }
    loadLookups();
  }, [canManageProjects]);

  function openCreateModal() {
    setName('');
    setDescription('');
    setStatus('PLANNING');
    setCustomerId('');
    setSelectedAssigneeIds([]);
    setFormError('');
    setLimitExceeded(false);
    setModalOpen(true);
  }

  function toggleAssignee(userId: string) {
    setSelectedAssigneeIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  function openAssignModal(project: ProjectItem) {
    setAssignModalProject(project);
    setEditAssigneeIds(project.assignedUsers.map((u) => u.id));
  }

  function toggleEditAssignee(userId: string) {
    setEditAssigneeIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  async function handleSaveAssignees(e: React.FormEvent) {
    e.preventDefault();
    if (!assignModalProject) return;
    setSavingAssignees(true);
    try {
      await api.patch(`/projects/${assignModalProject.id}`, {
        assigneeIds: editAssigneeIds,
      });
      setAssignModalProject(null);
      await fetchProjects();
    } finally {
      setSavingAssignees(false);
    }
  }

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setLimitExceeded(false);
    setSubmitting(true);

    try {
      await api.post('/projects', {
        name,
        description: description || null,
        status,
        customerId: customerId || null,
        assigneeIds: selectedAssigneeIds,
      });
      setModalOpen(false);
      await fetchProjects();
    } catch (err: any) {
      const apiErr = err?.response?.data?.error;
      if (apiErr?.code === 'PLAN_LIMIT_EXCEEDED') {
        setLimitExceeded(true);
      }
      setFormError(apiErr?.message || 'Unable to create project.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(projectId: string, nextStatus: ProjectStatus) {
    try {
      await api.patch(`/projects/${projectId}`, { status: nextStatus });
      await fetchProjects();
    } catch {
      // Ignore transient failure
    }
  }

  async function handleDeleteProject(projectId: string, projectName: string) {
    if (!window.confirm(`Delete project "${projectName}" and all its tasks?`)) return;
    try {
      await api.delete(`/projects/${projectId}`);
      await fetchProjects();
    } catch {
      // Ignore transient failure
    }
  }

  const activeCount = projects.filter((p) => p.status !== 'ARCHIVED').length;
  const maxAllowed = user?.planCode === 'FREE' ? 2 : user?.planCode === 'STARTER' ? 15 : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Projects</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {canManageProjects
              ? 'Manage client engagements, track task progress, and assign team members.'
              : 'Showing projects you are assigned to in this workspace.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {maxAllowed !== null && (
            <span className="inline-flex items-center rounded-full bg-[#FFFBEB] border border-[#F59E0B]/40 px-3 py-1 text-xs font-semibold text-[#B45309]">
              {activeCount} / {maxAllowed} Active Projects ({user?.planCode})
            </span>
          )}

          {canManageProjects && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] px-4 py-2 text-xs font-semibold text-white shadow-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Create Project</span>
            </button>
          )}
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {['ALL', ...STATUS_OPTIONS].map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setStatusFilter(item)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              statusFilter === item
                ? 'bg-[#0F5257] text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {item === 'ALL' ? 'All Projects' : item.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Project Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-52 rounded-2xl bg-white border border-[#E2E8F0]" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 text-center space-y-3">
          <div className="mx-auto h-12 w-12 rounded-xl bg-[#CCFBF1]/70 flex items-center justify-center text-[#0F5257]">
            <FolderKanban className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">No projects found</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {canManageProjects
              ? 'Create a project to organize deliverables, link a customer account, and assign team members.'
              : 'You are not assigned to any projects matching this filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {projects.map((project) => (
            <div
              key={project.id}
              className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm flex flex-col justify-between space-y-4 hover:border-[#14B8A6]/60 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-snug">
                      {project.name}
                    </h3>
                    {project.customer ? (
                      <div className="inline-flex items-center gap-1 text-xs text-[#0F5257] font-medium mt-1">
                        <Building2 className="h-3.5 w-3.5" />
                        <span>{project.customer.companyName}</span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 mt-1">Internal Project</div>
                    )}
                  </div>

                  {canManageProjects ? (
                    <select
                      value={project.status}
                      onChange={(e) =>
                        handleStatusChange(project.id, e.target.value as ProjectStatus)
                      }
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold focus:outline-none ${
                        STATUS_BADGE[project.status]
                      }`}
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st.replace('_', ' ')}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        STATUS_BADGE[project.status]
                      }`}
                    >
                      {project.status.replace('_', ' ')}
                    </span>
                  )}
                </div>

                {project.description && (
                  <p className="text-xs text-slate-600 line-clamp-2">{project.description}</p>
                )}
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-100">
                {/* Progress Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      Tasks: {project.taskStats.completed}/{project.taskStats.total}
                    </span>
                    <span className="font-semibold text-slate-800">
                      {project.taskStats.progressPercent}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#14B8A6]"
                      style={{ width: `${project.taskStats.progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Assigned Members + Actions */}
                <div className="flex items-center justify-between">
                  {canManageProjects ? (
                    <button
                      type="button"
                      onClick={() => openAssignModal(project)}
                      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 -ml-2 text-xs text-slate-600 hover:bg-[#CCFBF1]/50 hover:text-[#0F5257] transition-colors"
                      title="Assign team members to this project"
                    >
                      <Users className="h-3.5 w-3.5 text-[#0F5257]" />
                      <span className="font-medium">
                        {project.assignedUsers.length === 0
                          ? 'Assign Team'
                          : project.assignedUsers.map((u) => u.fullName.split(' ')[0]).join(', ')}
                      </span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      <span>
                        {project.assignedUsers.length === 0
                          ? 'Unassigned'
                          : project.assignedUsers.map((u) => u.fullName.split(' ')[0]).join(', ')}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <Link
                      to={`/tasks?projectId=${project.id}`}
                      className="text-xs font-semibold text-[#0F5257] hover:underline"
                    >
                      Tasks →
                    </Link>
                    {canDeleteProjects && (
                      <button
                        type="button"
                        onClick={() => handleDeleteProject(project.id, project.name)}
                        className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        title="Delete Project"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Assign Team Members Modal */}
      {assignModalProject && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Assign Team Members</h2>
                <p className="text-xs text-slate-500 mt-0.5">{assignModalProject.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalProject(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAssignees} className="space-y-4">
              <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 p-2 space-y-1 bg-[#F8FAFC]">
                {members.length === 0 ? (
                  <p className="text-xs text-slate-400 p-3 text-center">No active team members found.</p>
                ) : (
                  members.map((m) => (
                    <label
                      key={m.userId}
                      className="flex items-center gap-2.5 text-xs text-slate-700 px-2.5 py-1.5 rounded hover:bg-white cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={editAssigneeIds.includes(m.userId)}
                        onChange={() => toggleEditAssignee(m.userId)}
                        className="rounded border-slate-300 text-[#0F5257]"
                      />
                      <span className="font-medium">{m.fullName}</span>
                      <span className="text-[11px] text-slate-400">({m.role.toLowerCase()})</span>
                    </label>
                  ))
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAssignModalProject(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAssignees}
                  className="rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
                >
                  {savingAssignees ? 'Saving...' : 'Save Assignments'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Project Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Create New Project</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl bg-[#FFFBEB] border border-[#F59E0B]/50 p-3.5 text-xs text-[#92400E] space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706] mt-0.5" />
                  <span>{formError}</span>
                </div>
                {limitExceeded && user?.role === 'OWNER' && (
                  <Link
                    to="/billing"
                    className="inline-flex items-center rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-white font-semibold px-3 py-1.5 text-xs"
                  >
                    Upgrade Plan in Billing →
                  </Link>
                )}
              </div>
            )}

            <form onSubmit={handleCreateProject} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Project Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Q1 Website Redesign"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Key objectives, deliverables, or timeline..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st.replace('_', ' ')}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Linked Customer (Optional)
                  </label>
                  <select
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                  >
                    <option value="">No linked customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.companyName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Team Member Assignment Checkboxes */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Assign Team Members (Controls Member visibility)
                </label>
                <div className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 p-2 space-y-1 bg-[#F8FAFC]">
                  {members.map((m) => (
                    <label
                      key={m.userId}
                      className="flex items-center gap-2 text-xs text-slate-700 px-2 py-1 rounded hover:bg-white cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedAssigneeIds.includes(m.userId)}
                        onChange={() => toggleAssignee(m.userId)}
                        className="rounded border-slate-300 text-[#0F5257]"
                      />
                      <span className="font-medium">{m.fullName}</span>
                      <span className="text-[11px] text-slate-400">({m.role.toLowerCase()})</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
                >
                  {submitting ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}