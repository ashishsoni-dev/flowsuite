import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Filter,
  Loader2,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';

interface AuditLogItem {
  id: string;
  actorId: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

interface AuditLogsResponse {
  items: AuditLogItem[];
  availableActions: string[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

function getActionBadgeStyle(action: string): string {
  if (action.includes('BILLING') || action.includes('WEBHOOK') || action.includes('SUBSCRIPTION')) {
    return 'bg-[#FFFBEB] text-[#B45309] border-[#F59E0B]/40';
  }
  if (action.includes('ROLE') || action.includes('INVITE') || action.includes('MEMBER')) {
    return 'bg-[#CCFBF1]/70 text-[#0F5257] border-[#14B8A6]/40';
  }
  if (action.includes('DELETE') || action.includes('REMOVE') || action.includes('REVOKE')) {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [availableActions, setAvailableActions] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [selectedAction, setSelectedAction] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchLogs(targetPage = page, targetSearch = search, targetAction = selectedAction) {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get<{ success: boolean; data: AuditLogsResponse }>('/org/audit-logs', {
        params: {
          page: targetPage,
          limit: 15,
          search: targetSearch || undefined,
          action: targetAction !== 'ALL' ? targetAction : undefined,
        },
      });
      setLogs(res.data.data.items);
      setAvailableActions(res.data.data.availableActions);
      setTotalPages(res.data.data.pagination.totalPages);
      setTotal(res.data.data.pagination.total);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Unable to load organization audit logs.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLogs(1, search, selectedAction);
      setPage(1);
    }, 200);
    return () => clearTimeout(timer);
  }, [search, selectedAction]);

  function handlePageChange(nextPage: number) {
    if (nextPage < 1 || nextPage > totalPages) return;
    setPage(nextPage);
    fetchLogs(nextPage, search, selectedAction);
  }

  async function handleExportCsv() {
    try {
      setExporting(true);
      const res = await api.get('/org/audit-logs/export', { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `flowsuite-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      setError('Failed to export audit logs CSV.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#CCFBF1]/60 border border-[#14B8A6]/40 px-2.5 py-0.5 text-[11px] font-bold text-[#0F5257] mb-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Immutable Security &amp; Compliance Trail</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Audit Logs</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Append-only activity log of team invites, role changes, billing upgrades, and workspace actions ({total} events).
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={exporting || total === 0}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F5257] hover:bg-[#0B3E42] disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-white shadow-sm self-start"
        >
          {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          <span>{exporting ? 'Exporting CSV...' : 'Export CSV'}</span>
        </button>
      </div>

      {/* Filters Card */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-sm flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by actor email, action, or event description..."
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0F5257] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-slate-400 shrink-0" />
          <select
            value={selectedAction}
            onChange={(e) => setSelectedAction(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 bg-white focus:border-[#0F5257] focus:outline-none"
          >
            <option value="ALL">All Event Types</option>
            {availableActions.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Audit Trail Table */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3 animate-pulse">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-10 rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <FileText className="h-8 w-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-800">No matching audit log events</p>
            <p className="text-xs text-slate-500">
              Try clearing your search query or switching the event filter to All Event Types.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Event Action</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${getActionBadgeStyle(
                          entry.action
                        )}`}
                      >
                        {entry.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-800">{entry.actorEmail}</div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        {entry.actorRole}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-md">{entry.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-[#F8FAFC] px-4 py-3 text-xs text-slate-600">
          <span>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total} total events)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => handlePageChange(page - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => handlePageChange(page + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
