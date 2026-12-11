import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Mail,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type CustomerStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';

interface CustomerItem {
  id: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  phone: string | null;
  status: CustomerStatus;
  notes: string | null;
  _count: { projects: number };
  createdAt: string;
}

const STATUS_BADGE: Record<CustomerStatus, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  INACTIVE: 'bg-[#FFFBEB] text-[#B45309] border-[#F59E0B]/40',
  ARCHIVED: 'bg-slate-100 text-slate-500 border-slate-200',
};

export default function CustomersPage() {
  const { user } = useAuth();
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<CustomerStatus>('ACTIVE');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const canDeleteCustomer = user?.role === 'OWNER' || user?.role === 'ADMIN';

  async function fetchCustomers(query = search) {
    try {
      setLoading(true);
      const qs = query.trim() ? `?search=${encodeURIComponent(query.trim())}` : '';
      const res = await api.get<{ success: boolean; data: CustomerItem[] }>(`/customers${qs}`);
      setCustomers(res.data.data || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCustomers(search);
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);

  function openCreateModal() {
    setCompanyName('');
    setContactName('');
    setContactEmail('');
    setPhone('');
    setStatus('ACTIVE');
    setNotes('');
    setFormError('');
    setModalOpen(true);
  }

  async function handleCreateCustomer(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);

    try {
      await api.post('/customers', {
        companyName,
        contactName,
        contactEmail,
        phone: phone || null,
        status,
        notes: notes || null,
      });
      setModalOpen(false);
      await fetchCustomers();
    } catch (err: any) {
      setFormError(err?.response?.data?.error?.message || 'Unable to create customer.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(customerId: string, nextStatus: CustomerStatus) {
    try {
      await api.patch(`/customers/${customerId}`, { status: nextStatus });
      await fetchCustomers();
    } catch {
      // Ignore transient failure
    }
  }

  async function handleDeleteCustomer(customerId: string, name: string) {
    if (!window.confirm(`Delete customer "${name}"? Linked projects will be kept as internal.`)) {
      return;
    }
    try {
      await api.delete(`/customers/${customerId}`);
      await fetchCustomers();
    } catch {
      // Ignore transient failure
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Customer Directory</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Tenant-isolated client directory linked to your organization&apos;s projects.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] px-4 py-2 text-xs font-semibold text-white shadow-sm"
        >
          <Plus className="h-4 w-4" />
          <span>Add Customer</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5">
        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by company, contact name, or email..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-xs focus:bg-white focus:border-[#0F5257] focus:outline-none"
          />
        </div>
      </div>

      {/* Customer Table */}
      {loading ? (
        <div className="h-64 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse" />
      ) : customers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-12 text-center space-y-3">
          <div className="mx-auto h-12 w-12 rounded-xl bg-[#CCFBF1]/70 flex items-center justify-center text-[#0F5257]">
            <UserCheck className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">No customers yet</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Add your client organizations here so you can associate them with projects.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Company</th>
                  <th className="py-3 px-4">Primary Contact</th>
                  <th className="py-3 px-4">Projects</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-lg bg-[#CCFBF1]/70 flex items-center justify-center text-[#0F5257] shrink-0">
                          <Building2 className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">{c.companyName}</div>
                          {c.notes && (
                            <div className="text-[11px] text-slate-400 line-clamp-1">{c.notes}</div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 space-y-0.5">
                      <div className="font-semibold text-slate-800">{c.contactName}</div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3 w-3" />
                          {c.contactEmail}
                        </span>
                        {c.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3" />
                            {c.phone}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-semibold text-slate-700">
                      {c._count.projects} linked
                    </td>

                    <td className="py-3.5 px-4">
                      <select
                        value={c.status}
                        onChange={(e) =>
                          handleStatusChange(c.id, e.target.value as CustomerStatus)
                        }
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold focus:outline-none ${
                          STATUS_BADGE[c.status]
                        }`}
                      >
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="INACTIVE">INACTIVE</option>
                        <option value="ARCHIVED">ARCHIVED</option>
                      </select>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      {canDeleteCustomer ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomer(c.id, c.companyName)}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete Customer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Add Customer Account</h2>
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

            <form onSubmit={handleCreateCustomer} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Nimbus Retail Pvt Ltd"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Priya Nair"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="priya@nimbus.io"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as CustomerStatus)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                    <option value="ARCHIVED">Archived</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Account context or SLA notes..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0F5257] focus:outline-none"
                />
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
                  {submitting ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
