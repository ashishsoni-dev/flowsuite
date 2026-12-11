import { Bell, CheckCheck, CreditCard, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function NotificationDrawer({ open, onClose }: NotificationDrawerProps) {
  const { notifications, unreadCount, markAllNotificationsRead } = useWorkspace();

  if (!open) return null;

  const getIcon = (category: 'invite' | 'role' | 'billing') => {
    switch (category) {
      case 'invite':
        return <UserPlus className="h-4 w-4 text-[#0F5257]" />;
      case 'role':
        return <ShieldCheck className="h-4 w-4 text-[#14B8A6]" />;
      case 'billing':
        return <CreditCard className="h-4 w-4 text-[#D97706]" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/25 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-[#0F5257]">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Workspace Notifications</h2>
              <p className="text-xs text-slate-500">
                {unreadCount > 0 ? `${unreadCount} unread updates` : 'All caught up'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#0F5257] hover:bg-teal-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
          {notifications.map((item) => (
            <div
              key={item.id}
              className={`flex gap-3.5 px-5 py-4 transition-colors ${
                item.unread ? 'bg-[#FFFBEB]/60' : 'bg-white'
              }`}
            >
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white">
                {getIcon(item.category)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900">{item.title}</p>
                  {item.unread && (
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#F59E0B]" />
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.description}</p>
                <p className="mt-1.5 text-[11px] font-medium text-slate-400">{item.timestamp}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
