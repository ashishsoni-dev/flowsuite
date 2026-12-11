import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckSquare,
  FolderKanban,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';

interface TaskItem {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  project: { id: string; name: string };
  assignee: { id: string; fullName: string; email: string } | null;
  createdBy: { id: string; fullName: string };
}

interface ProjectOption {
  id: string;
  name: string;
}

interface MemberOption {
  userId: string;
  fullName: string;
  email: string;
  role: string;
}

const COLUMNS: Array<{ key: TaskStatus; title: string; accent: string }> = [
  { key: 'TODO', title: 'To Do', accent: 'border-t-slate-400' },
  { key: 'IN_PROGRESS', title: 'In Progress', accent: 'border-t-[#14B8A6]' },
  { key: 'DONE', title: 'Done', accent: 'border-t-emerald-500' },
];

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  LOW: 'bg-slate-100 text-slate-600 border-slate-200',
  MEDIUM: 'bg-[#FFFBEB] text-[#B45309] border-[#F59E0B]/40',
  HIGH: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function TasksPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialProjectFilter = searchParams.get('projectId') || 'ALL';

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [projectFilter, setProjectFilter] = useState<string>(initialProjectFilter);
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [dueDate, setDueDate] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const isMember = user?.role === 'MEMBER';
  const canDeleteTasks =
    user?.role === 'OWNER' || user?.role === 'ADMIN' || user?.role === 'MANAGER';

  async function fetchTasks() {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (projectFilter !== 'ALL') params.set('projectId', projectFilter);
      if (priorityFilter !== 'ALL') params.set('priority', priorityFilter);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await api.get<{ success: boolean; data: TaskItem[] }>(`/tasks${qs}`);
      setTasks(res.data.data || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchTasks();
  }, [projectFilter, priorityFilter]);

  useEffect(() => {
    async function loadLookups() {
      try {
        const projRes = await api.get<{ success: boolean; data: ProjectOption[] }>('/projects');
        const list = projRes.data.data || [];
        setProjects(list);
        if (list.length > 0 && !projectId) {
          setProjectId(projectFilter !== 'ALL' ? projectFilter : list[0].id);
        }
      } catch {
        // Ignore lookup error
      }

      if (!isMember) {
        try {
          const teamRes = await api.get<{ success: boolean; data: { members: MemberOption[] } }>(
            '/org/members'
          );
          setMembers(teamRes.data.data?.members || []);
        } catch {
          // Ignore lookup error
        }
      }
    }
    loadLookups();
  }, [isMember]);

  function handleProjectFilterChange(val: string) {
    setProjectFilter(val);
    if (val === 'ALL') {
      searchParams.delete('projectId');
    } else {
      searchParams.set('projectId', val);
    }
    setSearchParams(searchParams);
  }

  function openCreateModal() {
    setTitle('');
    setDescription('');
    setPriority('MEDIUM');
    setDueDate('');
    setAssigneeId(isMember && user?.id ? user.id : '');
    if (projectFilter !== 'ALL') {
      setProjectId(projectFilter);
    } else if (projects.length > 0) {
      setProjectId(projects[0].id);
    }
    setFormError('');
    setModalOpen(true);
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);

    try {
      await api.post('/tasks', {
        projectId,
        title,
        description: description || null,
        priority,
        dueDate: dueDate || null,
        assigneeId: assigneeId || null,
      });
      setModalOpen(false);
      await fetchTasks();
    } catch (err: any) {
      setFormError(err?.response?.data?.error?.message || 'Unable to create task.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMoveStatus(taskId: string, nextStatus: TaskStatus) {
    try {
      await api.patch(`/tasks/${taskId}`, { status: nextStatus });
      await fetchTasks();
    } catch {
      // Ignore transient failure
    }
  }

  async function handleDeleteTask(taskId: string, taskTitle: string) {
    if (!window.confirm(`Delete task "${taskTitle}"?`)) return;
    try {
      await api.delete(`/tasks/${taskId}`);
      await fetchTasks();
    } catch {
      // Ignore transient failure
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tasks Board</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isMember
              ? 'Showing tasks assigned to you or inside your assigned projects.'
              : 'Track execution across To Do, In Progress, and Done stages.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={projects.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white shadow-sm"
          title={projects.length === 0 ? 'Create or join a project first' : 'New Task'}
        >
          <Plus className="h-4 w-4" />
          <span>New Task</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 bg-white rounded-xl border border-[#E2E8F0] p-3.5">
        <div className="flex items-center gap-2">
          <FolderKanban className="h-4 w-4 text-slate-400" />
          <select
            value={projectFilter}
            onChange={(e) => handleProjectFilterChange(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#0F5257] focus:outline-none"
          >
            <option value="ALL">All Visible Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          {(['ALL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((prio) => (
            <button
              key={prio}
              type="button"
              onClick={() => setPriorityFilter(prio)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                priorityFilter === prio
                  ? 'bg-[#0F5257] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {prio === 'ALL' ? 'All Priorities' : prio}
            </button>
          ))}
        </div>
      </div>

      {/* 3-Column Kanban Board */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-80 rounded-2xl bg-white border border-[#E2E8F0]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.key);
            return (
              <div
                key={col.key}
                className={`bg-white rounded-2xl border border-[#E2E8F0] border-t-4 ${col.accent} p-4 shadow-sm space-y-3`}
              >
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-sm font-bold text-slate-900">{col.title}</h2>
                  <span className="inline-flex items-center justify-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                    {colTasks.length}
                  </span>
                </div>

                {colTasks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                    No tasks in {col.title}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {colTasks.map((task) => (
                      <div
                        key={task.id}
                        className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2.5 hover:border-[#14B8A6]/60 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              PRIORITY_BADGE[task.priority]
                            }`}
                          >
                            {task.priority}
                          </span>

                          {canDeleteTasks && (
                            <button
                              type="button"
                              onClick={() => handleDeleteTask(task.id, task.title)}
                              className="p-1 rounded text-slate-400 hover:text-rose-600"
                              title="Delete Task"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>

                        <div>
                          <div className="text-xs font-bold text-slate-900 leading-snug">
                            {task.title}
                          </div>
                          {task.description && (
                            <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                              {task.description}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 rounded bg-white border border-slate-200 px-2 py-0.5 font-medium text-[#0F5257]">
                            <CheckSquare className="h-3 w-3" />
                            {task.project.name}
                          </span>

                          {task.assignee && (
                            <span className="inline-flex items-center gap-1">
                              <User className="h-3 w-3" />
                              {task.assignee.fullName}
                            </span>
                          )}

                          {task.dueDate && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {new Date(task.dueDate).toLocaleDateString()}
                            </span>
                          )}
                        </div>

                        {/* Quick Stage Transition Buttons */}
                        <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-200/80">
                          {col.key !== 'TODO' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleMoveStatus(
                                  task.id,
                                  col.key === 'DONE' ? 'IN_PROGRESS' : 'TODO'
                                )
                              }
                              className="rounded bg-white border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                            >
                              ← Back
                            </button>
                          )}
                          {col.key !== 'DONE' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleMoveStatus(
                                  task.id,
                                  col.key === 'TODO' ? 'IN_PROGRESS' : 'DONE'
                                )
                              }
                              className="inline-flex items-center gap-1 rounded bg-[#0F5257] hover:bg-[#0B3E42] px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                              <span>{col.key === 'TODO' ? 'Start' : 'Complete'}</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Task Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Create New Task</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreateTask} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Project *</label>
                <select
                  required
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Task Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Finalize homepage wireframes"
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
                  placeholder="Acceptance criteria or notes..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                  />
                </div>
              </div>

              {!isMember && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Assignee
                  </label>
                  <select
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.fullName} ({m.role.toLowerCase()})
                      </option>
                    ))}
                  </select>
                </div>
              )}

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
                  {submitting ? 'Creating...' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
