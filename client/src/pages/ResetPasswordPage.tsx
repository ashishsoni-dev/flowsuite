import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, Copy, Check, Eye, EyeOff, Layers } from 'lucide-react';
import { api, extractApiError } from '../lib/api';

function getPasswordStrength(pw: string): { score: number; label: string } {
  if (!pw) return { score: 0, label: 'Enter a password' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak' };
  if (score === 2) return { score: 2, label: 'Fair' };
  if (score === 3) return { score: 3, label: 'Good' };
  return { score: 4, label: 'Strong' };
}

export default function ResetPasswordPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const tokenFromUrl = searchParams.get('token') || '';
  const emailFromUrl = searchParams.get('email') || '';

  const [email, setEmail] = useState(emailFromUrl);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const strength = useMemo(() => getPasswordStrength(newPassword), [newPassword]);
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const res = await api.post('/auth/forgot-password', { email });
      const data = res.data.data as {
        message: string;
        resetToken: string | null;
        resetUrl: string | null;
      };
      setSuccessMsg(data.message);
      if (data.resetUrl && data.resetToken) {
        setGeneratedUrl(`${window.location.origin}${data.resetUrl}`);
      }
    } catch (err) {
      setError(extractApiError(err, 'Could not request password reset.'));
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmReset(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const res = await api.post('/auth/reset-password', {
        token: tokenFromUrl,
        newPassword,
      });
      setSuccessMsg(res.data.data.message || 'Password updated successfully.');
      setTimeout(() => navigate('/login', { replace: true }), 1200);
    } catch (err) {
      setError(extractApiError(err, 'Reset token is invalid or expired.'));
    } finally {
      setLoading(false);
    }
  }

  function handleCopyLink() {
    if (!generatedUrl) return;
    navigator.clipboard.writeText(generatedUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] relative overflow-hidden flex flex-col items-center justify-center p-4">
      <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full border border-[#14B8A6]/20 bg-[#14B8A6]/5" />
      <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full border border-[#F59E0B]/20 bg-[#F59E0B]/5" />

      <div className="flex items-center gap-2.5 mb-6">
        <div className="h-9 w-9 rounded-lg bg-[#0F5257] flex items-center justify-center text-white">
          <Layers className="h-5 w-5 text-[#14B8A6]" />
        </div>
        <span className="text-xl font-bold tracking-tight text-[#0F5257]">FLOWSUITE</span>
      </div>

      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] shadow-xl shadow-slate-200/60 p-7 sm:p-8">
        {tokenFromUrl ? (
          <>
            <div className="flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFBEB] border border-[#F59E0B]/30 px-3 py-1 text-xs font-medium text-[#B45309]">
                <Clock className="h-3.5 w-3.5" />
                Time-Limited Secure Token • Expires in 60 mins
              </span>
            </div>

            <div className="text-center mt-4">
              <h1 className="text-2xl font-bold text-slate-900">Set New Password</h1>
              <p className="text-xs text-slate-500 mt-1">
                Choose a strong password to secure your account
                {emailFromUrl && (
                  <>
                    {' '}
                    for <span className="font-semibold text-slate-800">{emailFromUrl}</span>
                  </>
                )}
              </p>
            </div>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}

            {successMsg && (
              <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                {successMsg}
              </div>
            )}

            <form onSubmit={handleConfirmReset} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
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

                {/* Strength meter matching Screen 03 */}
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((idx) => (
                    <div
                      key={idx}
                      className={`h-1.5 rounded-full transition-colors ${
                        strength.score >= idx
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
                <p className="mt-1 text-[11px] text-slate-500">
                  <span className="font-semibold text-emerald-600">{strength.label}</span> • Minimum 8 characters,
                  including numbers and symbols
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 pr-10 text-sm text-slate-900 focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                  />
                  {passwordsMatch && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 absolute right-3 top-1/2 -translate-y-1/2" />
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] disabled:opacity-60 text-white font-semibold py-2.5 text-sm transition-colors"
              >
                {loading ? 'Updating Password...' : 'Update Password & Sign In'}
              </button>
            </form>
          </>
        ) : (
          <>
            <div className="text-center">
              <h1 className="text-2xl font-bold text-slate-900">Reset Your Password</h1>
              <p className="text-xs text-slate-500 mt-1">
                Enter your work email to generate a time-limited reset link
              </p>
            </div>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}

            {successMsg && (
              <div className="mt-4 rounded-lg border border-[#F59E0B]/40 bg-[#FFFBEB] p-3 text-xs text-amber-900 space-y-2">
                <p className="font-medium">{successMsg}</p>
                {generatedUrl && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between gap-2 rounded bg-white border border-amber-200 px-2.5 py-1.5 font-mono text-[11px] text-slate-700 truncate">
                      <span className="truncate">{generatedUrl}</span>
                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="shrink-0 inline-flex items-center gap-1 text-[#0F5257] font-sans font-semibold hover:underline"
                      >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = new URL(generatedUrl);
                        setSearchParams({
                          token: parsed.searchParams.get('token') || '',
                          email: parsed.searchParams.get('email') || '',
                        });
                        setSuccessMsg(null);
                      }}
                      className="w-full rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-white font-semibold py-1.5 text-xs transition-colors"
                    >
                      Open Reset Form Now →
                    </button>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleRequestReset} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Work Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@company.com"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] disabled:opacity-60 text-white font-semibold py-2.5 text-sm transition-colors"
              >
                {loading ? 'Generating Reset Link...' : 'Generate Reset Link'}
              </button>
            </form>
          </>
        )}

        <div className="mt-5 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D97706] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Login
          </Link>
        </div>

        <p className="mt-6 pt-4 border-t border-slate-100 text-center text-[11px] text-slate-400">
          Didn&apos;t request this reset? Please contact{' '}
          <span className="text-[#0F5257] font-medium">security@flowsuite.com</span>
        </p>
      </div>
    </div>
  );
}
