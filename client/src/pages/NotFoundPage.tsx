import { Unlink } from 'lucide-react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-teal-50 text-[#0F5257]">
          <Unlink className="h-6 w-6" />
        </div>
        <h1 className="mt-5 text-xl font-bold text-slate-900">404 — Page Not Found</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          The workspace page you are looking for does not exist. It may have been moved, deleted, or never existed.
        </p>
        <div className="mt-6">
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center rounded-lg bg-[#0F5257] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0B3F44]"
          >
            Back to Workspace
          </Link>
        </div>
      </div>
    </div>
  );
}
