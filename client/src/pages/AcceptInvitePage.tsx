import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, Eye, EyeOff, Layers, Lock, ShieldCheck } from 'lucide-react';
import { api, extractApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface InvitePreview {
  token: string;
  email: string;
  role: 'ADMIN' | 'MANAGER' | 'MEMBER';
  organizationName: string;
  planName: string;
  inviterName: string;
  expiresAt: string;
}

const ROLE_DESCRIPTIONS: Record<string, string> = {
  ADMIN: 'As an Admin, you can invite team members, manage projects, customers, and tasks, and view organization analytics.',
  MANAGER: 'As a Manager, you will be able to create projects, assign tasks, and manage team deliverables inside this workspace.',
  MEMBER: 'As a Member, you can view assigned projects, collaborate on tasks, and update your own task statuses.',
};

function getPasswordStrength(pw: string): number {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  return score;
}

export default function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setSession } = useAuth();

  const token = searchParams.get('token') || '';

  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(true);
  const [acceptedOrg, setAcceptedOrg] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  useEffect(() => {
    let active = true;
    async function loadInvite() {
      if (!token) {
        setPreviewError('No invitation token was found in this URL. Please paste your full invite link.');
        setLoadingPreview(false);
        return;
      }

      try {
        const res = await api.get(`/org/invites/${encodeURIComponent(token)}`);
        if (active) {
          setPreview(res.data.data);
        }
      } catch (err) {
        if (active) {
          setPreviewError(extractApiError(err, 'This invitation link is invalid or has expired.'));
        }
      } finally {
        if (active) {
          setLoadingPreview(false);
        }
      }
    }
    loadInvite();
    return () => {
      active = false;
    };
  }, [token]);

  async function handleAccept(e: React.FormEvent) {
    e.preventDefault();
    if (!preview) return;

    if (!agreedTerms || !acceptedOrg) {
      setSubmitError('Please accept both workspace agreements to join.');
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError('Passwords do not match.');
      return;
    }

    setSubmitError(null);
    setSubmitting(true);

    try {
      const res = await api.post('/org/invites/accept', {
        token: preview.token,
        fullName,
        password,
      });
      setSession(res.data.data);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setSubmitError(extractApiError(err, 'Unable to accept invitation.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] relative overflow-hidden flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full border border-[#14B8A6]/20 bg-[#14B8A6]/5" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 rounded-full border border-[#F59E0B]/20 bg-[#F59E0B]/5" />

      <div className="flex items-center gap-2.5 mb-5">
        <div className="h-9 w-9 rounded-lg bg-[#0F5257] flex items-center justify-center text-white">
          <Layers className="h-5 w-5 text-[#14B8A6]" />
        </div>
        <span className="text-xl font-bold tracking-tight text-[#0F5257]">FLOWSUITE</span>
      </div>

      {loadingPreview ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 shadow-lg flex items-center gap-3 text-sm text-[#0F5257] font-medium">
          <span className="h-4 w-4 rounded-full border-2 border-[#0F5257] border-t-transparent animate-spin" />
          Verifying workspace invitation...
        </div>
      ) : previewError || !preview ? (
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] p-7 shadow-lg text-center space-y-4">
          <div className="mx-auto h-11 w-11 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-[#D97706]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">Invitation Unavailable</h1>
          <p className="text-xs text-slate-600 leading-relaxed">{previewError}</p>
          <div className="pt-2 flex justify-center gap-3">
            <Link
              to="/login"
              className="rounded-lg bg-[#0F5257] text-white px-4 py-2 text-xs font-semibold hover:bg-[#0B3E42]"
            >
              Go to Login
            </Link>
            <Link
              to="/register"
              className="rounded-lg border border-slate-300 text-slate-700 px-4 py-2 text-xs font-semibold hover:bg-slate-50"
            >
              Create New Workspace
            </Link>
          </div>
        </div>
      ) : (
        <div className="w-full max-w-3xl flex flex-col lg:flex-row items-center lg:items-end justify-center gap-6">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] shadow-xl shadow-slate-200/60 p-6 sm:p-7">
            {/* Screen 04 Ocean Teal -> Warm Amber Gradient Invite Banner */}
            <div className="rounded-xl bg-gradient-to-r from-[#0F5257] via-[#136F63] to-[#F59E0B] p-4 text-white shadow-sm">
              <h1 className="text-base font-bold leading-snug">
                You&apos;ve been invited to join {preview.organizationName}
              </h1>
              <p className="text-xs text-white/90 mt-1">
                Invited by {preview.inviterName} • Assigned Role:{' '}
                <span className="font-semibold capitalize">{preview.role.toLowerCase()}</span>
              </p>
              <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-amber-100/95 text-amber-950 px-2.5 py-1 text-[11px] font-semibold">
                <Building2 className="h-3.5 w-3.5 text-[#B45309]" />
                {preview.organizationName} Workspace • {preview.planName} Plan
              </div>
            </div>

            <h2 className="text-center text-sm font-bold text-slate-900 mt-5">
              Create your account to accept the invitation
            </h2>

            {submitError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {submitError}
              </div>
            )}

            <form onSubmit={handleAccept} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Marcus Vance"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                <div className="relative">
                  <Lock className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    readOnly
                    value={preview.email}
                    className="w-full rounded-lg border border-slate-200 bg-slate-100 pl-9 pr-3.5 py-2 text-sm text-slate-600 cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Choose Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 pr-10 text-sm text-slate-900 focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((idx) => (
                    <div
                      key={idx}
                      className={`h-1.5 rounded-full ${
                        strength >= idx
                          ? idx <= 2
                            ? 'bg-emerald-500'
                            : idx === 3
                              ? 'bg-[#14B8A6]'
                              : 'bg-[#F59E0B]'
                          : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                />
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreedTerms}
                    onChange={(e) => setAgreedTerms(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#0F5257] focus:ring-[#0F5257]"
                  />
                  <span>
                    I agree to the <span className="font-medium text-[#0F5257]">Terms of Service</span> and{' '}
                    <span className="font-medium text-[#0F5257]">Privacy Policy</span>
                  </span>
                </label>

                <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedOrg}
                    onChange={(e) => setAcceptedOrg(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#0F5257] focus:ring-[#0F5257]"
                  />
                  <span>I accept joining {preview.organizationName} workspace</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] disabled:opacity-60 text-white font-semibold py-2.5 text-sm transition-colors border-r-4 border-[#F59E0B] shadow-sm"
              >
                {submitting ? 'Joining Workspace...' : 'Accept Invitation & Join Workspace'}
              </button>
            </form>

            <p className="mt-4 text-center text-xs text-slate-500">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-[#0F5257] hover:underline">
                Sign in to join
              </Link>
            </p>
          </div>

          {/* Right Role Capability Note (Screen 04) */}
          <div className="w-full max-w-md lg:max-w-[220px] lg:mb-4 text-xs leading-relaxed text-slate-600 bg-white/80 lg:bg-transparent border lg:border-0 border-slate-200 rounded-xl p-4 lg:p-0">
            {ROLE_DESCRIPTIONS[preview.role] || ROLE_DESCRIPTIONS.MEMBER}
          </div>
        </div>
      )}
    </div>
  );
}
