export type UserRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'MEMBER';

export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED';

export interface PlanInfo {
  code: string;
  name: string;
  priceInr: number;
  maxSeats: number;
  maxProjects: number | null;
  maxApiRequestsPerMonth: number;
  entitlements: string[];
}

export interface WorkspaceSession {
  user: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl?: string;
  };
  organization: {
    id: string;
    name: string;
    slug: string;
  };
  role: UserRole;
  plan: PlanInfo;
  subscriptionStatus: SubscriptionStatus;
  usage: {
    seatsUsed: number;
    projectsUsed: number;
    apiRequestsUsed: number;
  };
}

export interface WorkspaceNotification {
  id: string;
  title: string;
  description: string;
  timestamp: string;
  unread: boolean;
  category: 'invite' | 'role' | 'billing';
}
