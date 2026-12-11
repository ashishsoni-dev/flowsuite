import React, { createContext, useContext, useState } from 'react';
import { UserRole, WorkspaceNotification, WorkspaceSession } from '../types/workspace';

const INITIAL_SESSION: WorkspaceSession = {
  user: {
    id: 'usr_demo_owner',
    fullName: 'Sarah Chen',
    email: 'sarah@acmecorp.io',
  },
  organization: {
    id: 'org_demo_acme',
    name: 'Acme Corp',
    slug: 'acme-corp',
  },
  role: 'OWNER',
  plan: {
    code: 'FREE',
    name: 'Free Plan',
    priceInr: 0,
    maxSeats: 3,
    maxProjects: 2,
    maxApiRequestsPerMonth: 1000,
    entitlements: [],
  },
  subscriptionStatus: 'ACTIVE',
  usage: {
    seatsUsed: 2,
    projectsUsed: 1,
    apiRequestsUsed: 148,
  },
};

const INITIAL_NOTIFICATIONS: WorkspaceNotification[] = [
  {
    id: 'notif_1',
    title: 'Workspace Initialized on Free Plan',
    description: 'Acme Corp is active with 3 seats, 2 projects, and 1,000 API requests/mo.',
    timestamp: 'Just now',
    unread: true,
    category: 'billing',
  },
  {
    id: 'notif_2',
    title: 'PostgreSQL & Redis Connected',
    description: 'Multi-tenant isolation and plan catalog endpoints are online.',
    timestamp: '2 mins ago',
    unread: true,
    category: 'role',
  },
];

interface WorkspaceContextValue {
  session: WorkspaceSession;
  setPreviewRole: (role: UserRole) => void;
  notifications: WorkspaceNotification[];
  unreadCount: number;
  markAllNotificationsRead: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<WorkspaceSession>(INITIAL_SESSION);
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>(INITIAL_NOTIFICATIONS);

  const setPreviewRole = (role: UserRole) => {
    setSession((prev) => ({ ...prev, role }));
  };

  const unreadCount = notifications.filter((n) => n.unread).length;

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  return (
    <WorkspaceContext.Provider
      value={{
        session,
        setPreviewRole,
        notifications,
        unreadCount,
        markAllNotificationsRead,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
