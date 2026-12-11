import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  CheckSquare,
  CreditCard,
  FileText,
  FolderKanban,
  HelpCircle,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Users,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth, WorkspaceRole } from '../context/AuthContext';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: WorkspaceRole[];
}

const PRIMARY_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, roles: ['OWNER', 'ADMIN', 'MANAGER', 'MEMBER'] },
  { label: 'Projects', to: '/projects', icon: FolderKanban, roles: ['OWNER', 'ADMIN', 'MANAGER', 'MEMBER'] },
  { label: 'Tasks', to: '/tasks', icon: CheckSquare, roles: ['OWNER', 'ADMIN', 'MANAGER', 'MEMBER'] },
  { label: 'Customers', to: '/customers', icon: UserCheck, roles: ['OWNER', 'ADMIN', 'MANAGER'] },
  { label: 'Billing', to: '/billing', icon: CreditCard, roles: ['OWNER'] },
  { label: 'Team', to: '/team', icon: Users, roles: ['OWNER', 'ADMIN'] },
  { label: 'Audit Logs', to: '/audit-logs', icon: FileText, roles: ['OWNER', 'ADMIN'] },
];

export default function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const role: WorkspaceRole = user?.role || 'MEMBER';
  const orgName = user?.organizationName || 'Workspace';
  const planLabel =
    user?.planCode === 'PRO'
      ? 'Professional Plan'
      : user?.planCode === 'STARTER'
        ? 'Starter Plan'
        : 'Free Plan';

  const initials = (user?.fullName || 'FS')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const visibleNav = PRIMARY_NAV.filter((item) => item.roles.includes(role));

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
        />
      )}

      {/* Left Ocean Teal Sidebar (#0F5257) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-[#0F5257] text-white flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-white/10 flex items-center justify-center">
              <Layers className="h-5 w-5 text-[#14B8A6]" />
            </div>
            <span className="text-lg font-bold tracking-tight">FLOWSUITE</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-white/70 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Workspace Selector Card */}
        <div className="px-4 py-4">
          <div className="rounded-xl bg-[#136167] border border-white/15 px-3.5 py-2.5 flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-[#14B8A6]/20 border border-[#14B8A6]/40 flex items-center justify-center shrink-0">
              <Building2 className="h-4 w-4 text-[#14B8A6]" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{orgName}</div>
              <div className="text-[11px] text-[#5EEAD4] truncate">{planLabel}</div>
            </div>
          </div>
        </div>

        {/* Primary Navigation */}
        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#14B8A6] text-white shadow-sm'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom Utility Links */}
        <div className="p-3 border-t border-white/10 space-y-1">
          {role === 'OWNER' || role === 'ADMIN' ? (
            <NavLink
              to="/team"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-3 rounded-lg px-3.5 py-2 text-xs font-medium text-white/75 hover:bg-white/10 hover:text-white"
            >
              <Settings className="h-4 w-4" />
              <span>Workspace Settings</span>
            </NavLink>
          ) : null}

          <div className="flex items-center gap-3 rounded-lg px-3.5 py-2 text-xs font-medium text-white/60">
            <HelpCircle className="h-4 w-4" />
            <span>Help &amp; Support</span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 rounded-lg px-3.5 py-2 text-xs font-medium text-amber-200 hover:bg-white/10 hover:text-amber-100 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative flex-1 hidden sm:block">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search workspace..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:border-[#0F5257] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline-flex items-center rounded-full bg-[#FFFBEB] border border-[#F59E0B]/30 px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309] capitalize">
              {role.toLowerCase()}
            </span>

            <button
              type="button"
              className="relative p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#F59E0B]" />
            </button>

            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div className="h-8 w-8 rounded-full bg-[#0F5257] text-white text-xs font-bold flex items-center justify-center">
                {initials}
              </div>
              <div className="hidden sm:block text-left">
                <div className="text-xs font-semibold text-slate-900 leading-tight">
                  {user?.fullName}
                </div>
                <div className="text-[11px] text-slate-500 leading-tight">{user?.email}</div>
              </div>
            </div>
          </div>
        </header>

        {/* Routed Page Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
