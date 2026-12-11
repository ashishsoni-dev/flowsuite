import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  Link2,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { api, extractApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface OrgOverview {
  id: string;
  name: string;
  plan: {
    code: string;
    name: string;
    maxSeats: number;
  } | null;
  usage: {
    seatsUsed: number;
    pendingInvites: number;
    maxSeats: number;
  };
}

interface TeamMemberItem {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  role: 'OWNER' | 'ADMIN' | 'MANAGER' | 'MEMBER';
  joinedAt: string;
}

interface PendingInviteItem {
  id: string;
  email: string;
  role: 'ADMIN' | 'MANAGER' | 'MEMBER';
  token: string;
  inviteUrl: string;
  expiresAt: string;
  createdAt: string;
}

const ROLE_BADGE_STYLES: Record<string, string> = {
  OWNER: 'bg-[#FFFBEB] text-[#B45309] border-[#F59E0B]/40',
  ADMIN: 'bg-[#CCFBF1]/60 text-[#0F5257] border-[#14B8A6]/40',
  MANAGER: 'bg-sky-50 text-sky-800 border-sky-200',
  MEMBER: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function TeamPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const isOwner = user?.role === 'OWNER';
  const canInvite = user?.role === 'OWNER' || user?.role === 'ADMIN';

  const [overview, setOverview] = useState<OrgOverview | null>(null);
  const [members, setMembers] = useState<TeamMemberItem[]>([]);
  const [invites, setInvites] = useState<PendingInviteItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'ADMIN' | 'MANAGER' | 'MEMBER'>('MEMBER');
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [latestInviteLink, setLatestInviteLink] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingOrg, setDeletingOrg] = useState(false);

  const loadDirectory = useCallback(async () => {
    try {
      const [orgRes, dirRes] = await Promise.all([api.get('/org'), api.get('/org/members')]);
      setOverview(orgRes.data.data);
      setMembers(dirRes.data.data.members || []);
      setInvites(dirRes.data.data.pendingInvites || []);
    } catch (err) {
      setInviteError(extractApiError(err, 'Failed to load team directory.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  }

  async function handleGenerateInvite(e: React.FormEvent) {
    e.preventDefault();
    setInviteError(null);
    setInviting(true);

    try {
      const res = await api.post('/org/invites', {
        email: inviteEmail,
        role: inviteRole,
      });
      const fullUrl = `${window.location.origin}${res.data.data.inviteUrl}`;
      setLatestInviteLink(fullUrl);
      setInviteEmail('');
      await loadDirectory();
      showToast('Invitation link generated and logged to audit trail.');
    } catch (err) {
      setInviteError(extractApiError(err, 'Unable to create invitation.'));
    } finally {
      setInviting(false);
    }
  }

  async function handleRoleChange(memberId: string, newRole: 'ADMIN' | 'MANAGER' | 'MEMBER') {
    setActionBusyId(memberId);
    try {
      await api.patch(`/org/members/${memberId}/role`, { role: newRole });
      await loadDirectory();
      showToast(`Member role updated to ${newRole}.`);
    } catch (err) {
      setInviteError(extractApiError(err, 'Failed to update member role.'));
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleRemoveMember(memberId: string, name: string) {
    if (!window.confirm(`Remove ${name} from ${overview?.name || 'this workspace'}?`)) return;
    setActionBusyId(memberId);
    try {
      await api.delete(`/org/members/${memberId}`);
      await loadDirectory();
      showToast(`${name} has been removed from the organization.`);
    } catch (err) {
      setInviteError(extractApiError(err, 'Failed to remove member.'));
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleRevokeInvite(inviteId: string) {
    setActionBusyId(inviteId);
    try {
      await api.delete(`/org/invites/${inviteId}`);
      await loadDirectory();
      showToast('Pending invitation revoked.');
    } catch (err) {
      setInviteError(extractApiError(err, 'Failed to revoke invite.'));
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleDeleteWorkspace() {
    setDeletingOrg(true);
    try {
      await api.delete('/org');
      await logout();
      navigate('/register', { replace: true });
    } catch (err) {
      setInviteError(extractApiError(err, 'Failed to delete organization.'));
      setDeletingOrg(false);
    }
  }

  function copyText(text: string) {
    navigator.clipboard.writeText(text);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }

  const seatsUsed = overview?.usage.seatsUsed ?? members.length;
  const maxSeats = overview?.usage.maxSeats ?? 3;
  const seatsRemaining = Math.max(0, maxSeats - seatsUsed - invites.length);
  const seatPercent = Math.min(100, Math.round((seatsUsed / Math.max(1, maxSeats)) * 100));

  if (loading) {
    return (
      <div className="p-8 flex items-center gap-3 text-sm text-[#0F5257] font-medium">
        <span className="h-4 w-4 rounded-full border-2 border-[#0F5257] border-t-transparent animate-spin" />
        Loading Team & Organization Settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Team &amp; Organization Settings</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage organization members, assign roles, and invite colleagues
          </p>
        </div>

        {canInvite && (
          <a
            href="#invite-member-card"
            className="inline-flex items-center gap-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-white font-semibold px-4 py-2 text-sm shadow-sm transition-colors self-start"
          >
            <Plus className="h-4 w-4" />
            Invite Member
          </a>
        )}
      </div>

      {toastMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {toastMsg}
        </div>
      )}

      {/* Seat Meter Card (Screen 09 Top Card) */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 shadow-sm">
        <div className="flex items-center justify-between text-sm mb-2.5">
          <span className="font-bold text-slate-900">
            Seats Used: {seatsUsed} / {maxSeats}
            {invites.length > 0 && (
              <span className="ml-2 text-xs font-normal text-slate-500">
                (+{invites.length} pending invite{invites.length > 1 ? 's' : ''})
              </span>
            )}
          </span>
          <span className="text-xs font-medium text-slate-500">
            {seatsRemaining} seat{seatsRemaining === 1 ? '' : 's'} remaining on{' '}
            {overview?.plan?.name || 'Free'} Plan
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#F59E0B] transition-all duration-300"
            style={{ width: `${seatPercent}%` }}
          />
        </div>
      </div>

      {/* Invite New Member Card (Owner & Admin per FR-10) */}
      {canInvite && (
        <div id="invite-member-card" className="bg-white rounded-xl border border-[#E2E8F0] p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#0F5257]" />
            Invite New Member
          </h2>

          {inviteError && (
            <div className="mt-3 rounded-lg border border-amber-300 bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-amber-900 flex items-center justify-between gap-3">
              <span>{inviteError}</span>
              {inviteError.toLowerCase().includes('upgrade') && isOwner && (
                <button
                  type="button"
                  onClick={() => navigate('/billing')}
                  className="shrink-0 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-white font-semibold px-3 py-1 text-xs"
                >
                  Upgrade Plan
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleGenerateInvite} className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-6">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="colleague@company.com"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'ADMIN' | 'MANAGER' | 'MEMBER')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
              >
                <option value="ADMIN">Admin</option>
                <option value="MANAGER">Manager</option>
                <option value="MEMBER">Member</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={inviting}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] disabled:opacity-60 text-white font-semibold px-4 py-2 text-sm transition-colors"
              >
                <Link2 className="h-4 w-4 text-[#14B8A6]" />
                {inviting ? 'Generating...' : 'Generate Invite Link'}
              </button>
            </div>
          </form>

          {latestInviteLink && (
            <div className="mt-4 rounded-lg border border-[#F59E0B]/40 bg-[#FFFBEB] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950">
              <div className="flex items-center gap-2 truncate">
                <AlertTriangle className="h-4 w-4 text-[#D97706] shrink-0" />
                <span className="truncate font-mono">{latestInviteLink}</span>
              </div>
              <button
                type="button"
                onClick={() => copyText(latestInviteLink)}
                className="shrink-0 inline-flex items-center gap-1 font-semibold text-[#0F5257] hover:underline"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedLink ? 'Copied!' : '(Copy Link)'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Members Directory Table (Screen 09) */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-900">Members Directory</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-5">Name &amp; Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Date Joined</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {members.map((member) => {
                const initials = member.fullName
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();

                return (
                  <tr key={member.id} className="hover:bg-slate-50/60">
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-[#0F5257] text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {initials}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">{member.fullName}</div>
                          <div className="text-xs text-slate-500">{member.email}</div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      {isOwner && member.role !== 'OWNER' ? (
                        <select
                          disabled={actionBusyId === member.id}
                          value={member.role}
                          onChange={(e) =>
                            handleRoleChange(member.id, e.target.value as 'ADMIN' | 'MANAGER' | 'MEMBER')
                          }
                          className={`rounded-md border px-2.5 py-1 text-xs font-semibold focus:outline-none ${
                            ROLE_BADGE_STYLES[member.role]
                          }`}
                        >
                          <option value="ADMIN">Admin</option>
                          <option value="MANAGER">Manager</option>
                          <option value="MEMBER">Member</option>
                        </select>
                      ) : (
                        <span
                          className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                            ROLE_BADGE_STYLES[member.role]
                          }`}
                        >
                          {member.role.toLowerCase()}
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="text-xs font-semibold text-emerald-700">Active</span>
                    </td>

                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      Joined {new Date(member.joinedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </td>

                    <td className="py-3.5 px-5 text-right text-xs">
                      {member.role === 'OWNER' ? (
                        <span className="text-slate-400">Manage (Disabled)</span>
                      ) : isOwner ? (
                        <button
                          type="button"
                          disabled={actionBusyId === member.id}
                          onClick={() => handleRemoveMember(member.id, member.fullName)}
                          className="font-semibold text-red-600 hover:text-red-700 hover:underline disabled:opacity-50"
                        >
                          Remove
                        </button>
                      ) : (
                        <span className="text-slate-400">View Only</span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {invites.map((inv) => {
                const fullInviteUrl = `${window.location.origin}${inv.inviteUrl}`;
                return (
                  <tr key={inv.id} className="bg-amber-50/25 hover:bg-amber-50/40">
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-amber-100 text-[#B45309] text-xs font-bold flex items-center justify-center shrink-0">
                          {inv.email.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">{inv.email}</div>
                          <div className="text-[11px] text-slate-500">Awaiting account creation</div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          ROLE_BADGE_STYLES[inv.role]
                        }`}
                      >
                        {inv.role.toLowerCase()}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center rounded-md border border-[#F59E0B]/40 bg-[#FFFBEB] px-2 py-0.5 text-xs font-semibold text-[#B45309]">
                        Pending Invite
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      Sent {new Date(inv.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </td>

                    <td className="py-3.5 px-5 text-right text-xs space-x-3">
                      <button
                        type="button"
                        onClick={() => {
                          copyText(fullInviteUrl);
                          showToast('Invite link copied to clipboard.');
                        }}
                        className="font-semibold text-[#0F5257] hover:underline"
                      >
                        Copy Link
                      </button>
                      {canInvite && (
                        <button
                          type="button"
                          disabled={actionBusyId === inv.id}
                          onClick={() => handleRevokeInvite(inv.id)}
                          className="font-semibold text-red-600 hover:underline disabled:opacity-50"
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Danger Zone (Owner Only per PRD Sec. 4 & Screen 09) */}
      {isOwner && (
        <div className="rounded-xl border border-red-200 bg-red-50/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-red-900">Danger Zone — Delete Organization</h3>
              <p className="text-xs text-red-700 mt-0.5">
                Permanently remove {overview?.name} and all its projects, tasks, customers, and billing records
                (Owner only).
              </p>
            </div>
          </div>

          {!deleteConfirmOpen ? (
            <button
              type="button"
              onClick={() => setDeleteConfirmOpen(true)}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold px-4 py-2 text-xs shadow-sm transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Workspace
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={deletingOrg}
                onClick={handleDeleteWorkspace}
                className="rounded-lg bg-red-700 hover:bg-red-800 text-white font-semibold px-3.5 py-2 text-xs"
              >
                {deletingOrg ? 'Deleting...' : 'Confirm Permanent Delete'}
              </button>
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                className="rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold px-3 py-2 text-xs"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
