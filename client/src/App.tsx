import { Navigate, Route, Routes, Link } from 'react-router-dom';
import { Lock, Link2Off } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { ProtectedRoute, PublicOnlyRoute, RoleGuard } from './components/RouteGuards';
import AppShell from './components/AppShell';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import AcceptInvitePage from './pages/AcceptInvitePage';
import DashboardPage from './pages/DashboardPage';
import ProjectsPage from './pages/ProjectsPage';
import TasksPage from './pages/TasksPage';
import CustomersPage from './pages/CustomersPage';
import TeamPage from './pages/TeamPage';
import BillingPage from './pages/BillingPage';
import AuditLogsPage from './pages/AuditLogsPage';

function ForbiddenPage() {
  const { user } = useAuth();
  return (
    <div className="min-h-[65vh] flex items-center justify-center">
      <div className="max-w-md w-full bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center shadow-sm space-y-3">
        <div className="mx-auto h-12 w-12 rounded-full bg-[#FFFBEB] border border-[#F59E0B]/30 flex items-center justify-center text-[#D97706]">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">403 — Access Denied</h1>
        <p className="text-xs text-slate-600 leading-relaxed">
          Your role (<span className="font-semibold capitalize">{user?.role.toLowerCase()}</span>) does not have
          permission to access this resource. Please contact your Organization Owner to adjust your role.
        </p>
        <div className="pt-2">
          <Link
            to="/dashboard"
            className="inline-flex items-center rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] text-white font-semibold px-4 py-2 text-xs"
          >
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="min-h-[65vh] flex items-center justify-center">
      <div className="max-w-md w-full bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center shadow-sm space-y-3">
        <div className="mx-auto h-12 w-12 rounded-full bg-[#CCFBF1]/50 border border-[#14B8A6]/30 flex items-center justify-center text-[#0F5257]">
          <Link2Off className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">404 — Page Not Found</h1>
        <p className="text-xs text-slate-600 leading-relaxed">
          The workspace page you are looking for does not exist. It may have been moved, deleted, or never existed.
        </p>
        <div className="pt-2">
          <Link
            to="/dashboard"
            className="inline-flex items-center rounded-lg bg-[#0F5257] hover:bg-[#0B3E42] text-white font-semibold px-4 py-2 text-xs"
          >
            Back to Workspace
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      {/* Public Auth Routes */}
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/accept-invite" element={<AcceptInvitePage />} />

      {/* Authenticated Tenant Workspace */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route
            path="/customers"
            element={
              <RoleGuard allowedRoles={['OWNER', 'ADMIN', 'MANAGER']}>
                <CustomersPage />
              </RoleGuard>
            }
          />
          <Route
            path="/team"
            element={
              <RoleGuard allowedRoles={['OWNER', 'ADMIN']}>
                <TeamPage />
              </RoleGuard>
            }
          />
          <Route
            path="/billing"
            element={
              <RoleGuard allowedRoles={['OWNER', 'ADMIN']}>
                <BillingPage />
              </RoleGuard>
            }
          />
          <Route
            path="/audit-logs"
            element={
              <RoleGuard allowedRoles={['OWNER', 'ADMIN']}>
                <AuditLogsPage />
              </RoleGuard>
            }
          />
          <Route path="/403" element={<ForbiddenPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
