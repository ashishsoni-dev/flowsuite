import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, CreditCard, ShieldAlert, UserPlus } from 'lucide-react';
import { NotificationItem } from '@/types';

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    type: 'SYSTEM',
    title: 'Workspace Initialized on Free Plan',
    message: 'Your organization starts with 3 seats, 2 projects, and 1,000 monthly API requests.',
    timestamp: 'Just now',
    read: false,
  },
  {
    id: 'notif-2',
    type: 'INVITE',
    title: 'Team Invitations Ready (Phase 2)',
    message: 'Owners & Admins can invite team members and assign RBAC roles in /team.',
    timestamp: '5m ago',
    read: false,
  },
  {
    id: 'notif-3',
    type: 'BILLING',
    title: 'Stripe Test Mode Configured',
    message: 'Upgrade anytime to Starter (₹499/mo) or Professional (₹999/mo) in /billing.',
    timestamp: '1h ago',
    read: true,
  },
];

export function NotificationsPopover() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const popoverRef = useRef<HTMLDivElement>(null);

  const unreadCount = items.filter((item) => !item.read).length;

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  const markAllAsRead = () => {
    setItems((prev) => prev.map((item) => ({ ...item, read: true })));
  };

  const renderIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'INVITE':
        return <UserPlus className="w-4 h-4 text-[#0F5257]" />;
      case 'ROLE_UPDATE':
        return <ShieldAlert className="w-4 h-4 text-[#F59E0B]" />;
      case 'BILLING':
        return <CreditCard className="w-4 h-4 text-[#F59E0B]" />;
      default:
        return <Bell className="w-4 h-4 text-[#14B8A6]" />;
    }
  };

  return (
    <div className="relative" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative p-2 rounded-lg text-slate-600 hover:text-[#0F5257] hover:bg-slate-100 transition-colors"
        aria-label="Open notifications"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#F59E0B] ring-2 ring-white" />
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-96 bg-white border border-[#E2E8F0] rounded-xl shadow-lg z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5257] hover:text-[#14B8A6]"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="divide-y divide-[#E2E8F0] max-h-80 overflow-y-auto">
            {items.map((item) => (
              <div
                key={item.id}
                className={`p-3.5 flex items-start gap-3 transition-colors ${
                  item.read ? 'bg-white' : 'bg-[#F0FDFA]/50'
                }`}
              >
                <div className="mt-0.5 w-8 h-8 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center shrink-0">
                  {renderIcon(item.type)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {item.title}
                    </p>
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {item.timestamp}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {item.message}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] text-center">
            <span className="text-xs text-slate-500">
              In-app workspace activity feed • PRD Sec. 3.2
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
