import { Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';

export function ForbiddenPage() {
  const { session } = useWorkspace();

  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#FDE68A] bg-[#FFFBEB] text-[#F59E0B]">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="mt-5 text-xl font-bold text-slate-900">403 — Access Denied</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Your current role (<span className="font-semibold text-slate-800">{session.role}</span>) does not have permission to access this resource in{' '}
          <span className="font-semibold text-slate-800">{session.organization.name}</span>.
          Please contact your Organization Owner to adjust your role.
        </p>
        <div className="mt-6">
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center rounded-lg bg-[#0F5257] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0B3F44]"
          >
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
