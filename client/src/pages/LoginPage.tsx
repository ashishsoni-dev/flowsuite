import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Layers, CheckSquare, BarChart3, ShieldCheck } from 'lucide-react';
import { api, extractApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const navigate = useNavigate();
  const { setSession } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await api.post('/auth/login', { email, password });
      setSession(res.data.data);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] relative overflow-hidden flex items-center justify-center p-4 sm:p-6">
      {/* Subtle geometric background accents matching Option 4 */}
      <div className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full border border-[#14B8A6]/20 bg-[#14B8A6]/5" />
      <div className="pointer-events-none absolute -bottom-28 -left-28 h-96 w-96 rounded-full border border-[#F59E0B]/20 bg-[#F59E0B]/5" />

      <div className="w-full max-w-4xl bg-white rounded-2xl border border-[#E2E8F0] shadow-xl shadow-slate-200/60 overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Auth Form */}
        <div className="md:col-span-7 p-8 sm:p-10">
          <div className="flex items-center gap-2.5 mb-7">
            <div className="h-9 w-9 rounded-lg bg-[#0F5257] flex items-center justify-center text-white shadow-sm">
              <Layers className="h-5 w-5 text-[#14B8A6]" />
            </div>
            <span className="text-xl font-bold tracking-tight text-[#0F5257]">FLOWSUITE</span>
          </div>

          <h1 className="text-2xl font-bold text-slate-900">Welcome back</h1>
          <p className="text-sm text-slate-500 mt-1">Sign in to your organization workspace</p>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-medium text-slate-700">Password</label>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder-slate-400 focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="flex items-center justify-between mt-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 text-[#0F5257] focus:ring-[#0F5257]"
                  />
                  Remember me
                </label>
                <Link
                  to="/reset-password"
                  className="text-xs font-medium text-[#D97706] hover:text-[#B45309]"
                >
                  Forgot password?
                </Link>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] disabled:opacity-60 text-white font-semibold py-2.5 text-sm transition-colors shadow-sm"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100 text-center space-y-2 text-xs text-slate-500">
            <p>
              Looking for invite?{' '}
              <Link to="/accept-invite" className="text-[#0F5257] font-medium hover:underline">
                Accept via your invite link
              </Link>
            </p>
            <p>
              Don&apos;t have an account?{' '}
              <Link to="/register" className="font-semibold text-[#D97706] hover:underline">
                Create an organization
              </Link>
            </p>
          </div>
        </div>

        {/* Right Product Preview Panel */}
        <div className="hidden md:flex md:col-span-5 bg-gradient-to-br from-[#F1F5F9] via-[#E2E8F0]/50 to-[#CCFBF1]/40 border-l border-slate-200/80 p-8 flex-col justify-center items-center">
          <div className="w-full max-w-xs rounded-xl bg-white border border-slate-200 shadow-lg overflow-hidden">
            <div className="bg-[#0F5257] px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-white text-xs font-semibold">
                <Layers className="h-3.5 w-3.5 text-[#14B8A6]" />
                FlowSuite
              </div>
              <span className="h-2 w-2 rounded-full bg-[#14B8A6]" />
            </div>
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200/80 p-2.5">
                <div className="flex items-center gap-2">
                  <CheckSquare className="h-4 w-4 text-[#0F5257]" />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Tasks & Projects</div>
                    <div className="text-[11px] text-slate-500">Scoped by role & org</div>
                  </div>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#14B8A6]/15 text-[#0F5257]">
                  Active
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200/80 p-2.5">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[#F59E0B]" />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">Plan Usage Meters</div>
                    <div className="text-[11px] text-slate-500">Seats, projects & API</div>
                  </div>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] border border-[#F59E0B]/30">
                  Live
                </span>
              </div>

              <div className="flex items-center gap-2 pt-1 text-[11px] text-slate-500">
                <ShieldCheck className="h-4 w-4 text-[#0F5257] shrink-0" />
                Strict row-level tenant isolation
              </div>
            </div>
          </div>

          <div className="mt-5 text-center">
            <h2 className="text-base font-bold text-slate-900">FlowSuite Core</h2>
            <p className="text-xs text-slate-500 mt-0.5">• Multi-tenant Workspace</p>
          </div>
        </div>
      </div>
    </div>
  );
}
