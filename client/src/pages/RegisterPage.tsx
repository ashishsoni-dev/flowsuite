import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Layers, Shield } from 'lucide-react';
import { api, extractApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { setSession } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [acknowledgedOwner, setAcknowledgedOwner] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!agreedTerms || !acknowledgedOwner) {
      setError('Please confirm both workspace agreements to continue.');
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const res = await api.post('/auth/register', {
        name,
        email,
        password,
        organizationName,
      });
      setSession(res.data.data);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Unable to create workspace.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] relative overflow-hidden flex items-center justify-center p-4 sm:p-6">
      <div className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full border border-[#14B8A6]/20 bg-[#14B8A6]/5" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full border border-[#F59E0B]/20 bg-[#F59E0B]/5" />

      <div className="w-full max-w-3xl flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
        {/* Main Registration Card */}
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] shadow-xl shadow-slate-200/60 p-7 sm:p-8">
          <div className="flex items-center justify-center gap-2.5 mb-4">
            <div className="h-9 w-9 rounded-lg bg-[#0F5257] flex items-center justify-center text-white">
              <Layers className="h-5 w-5 text-[#14B8A6]" />
            </div>
            <span className="text-xl font-bold tracking-tight text-[#0F5257]">FLOWSUITE</span>
          </div>

          <div className="text-center">
            <h1 className="text-2xl font-bold text-slate-900">Create Your Workspace</h1>
            <p className="text-xs text-slate-500 mt-1">Register and launch your organization as Owner</p>

            <div className="mt-3 inline-flex items-center rounded-full bg-[#FFFBEB] border border-[#F59E0B]/30 px-3 py-1 text-[11px] font-medium text-[#B45309]">
              Default: Free Plan • 3 Seats, 2 Projects, 1,000 API Requests/mo
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Johnson"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@company.com"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">Password</label>
                <span className="text-[11px] text-slate-400">min. 8 characters</span>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 pr-10 text-sm text-slate-900 placeholder-slate-400 focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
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
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Organization / Company Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="e.g., Acme Corp"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-[#0F5257] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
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
                  checked={acknowledgedOwner}
                  onChange={(e) => setAcknowledgedOwner(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#0F5257] focus:ring-[#0F5257]"
                />
                <span>I understand I am the Organization Owner</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] disabled:opacity-60 text-white font-semibold py-2.5 text-sm transition-colors border-r-4 border-[#F59E0B] shadow-sm"
            >
              {submitting ? 'Creating Workspace...' : 'Create Workspace & Account'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-500">
            Already have an organization?{' '}
            <Link to="/login" className="font-semibold text-[#0F5257] hover:underline">
              Sign In
            </Link>
          </p>
        </div>

        {/* Owner Access Callout Card (Screen 02 Side Note) */}
        <div className="w-full max-w-md lg:max-w-[230px] lg:mt-48 rounded-xl bg-white/95 border border-[#E2E8F0] p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F5257] mb-1.5">
            <Shield className="h-4 w-4 text-[#F59E0B]" />
            Owner Access:
          </div>
          <p className="text-xs leading-relaxed text-slate-600">
            Full administrative rights, user invites, billing controls, and project management.
          </p>
        </div>
      </div>
    </div>
  );
}
