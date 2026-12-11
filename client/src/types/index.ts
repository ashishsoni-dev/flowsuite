export type Role = 'OWNER' | 'ADMIN' | 'MANAGER' | 'MEMBER';

export type SubscriptionStatus =
  | 'TRIALING'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'CANCELLED'
  | 'EXPIRED';

export interface PlanCatalogItem {
  code: 'FREE' | 'STARTER' | 'PROFESSIONAL' | string;
  name: string;
  priceInr: number;
  maxSeats: number;
  maxProjects: number | null;
  maxApiRequestsPerMonth: number;
  entitlements: string[];
}

export interface WorkspaceUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  organization: {
    id: string;
    name: string;
    slug: string;
    planName: string;
    planCode: string;
    subscriptionStatus: SubscriptionStatus;
  };
}

export interface NotificationItem {
  id: string;
  type: 'INVITE' | 'ROLE_UPDATE' | 'BILLING' | 'SYSTEM';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
}

export interface ApiHealthResponse {
  success: boolean;
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  dependencies: {
    database: 'connected' | 'disconnected';
    redis: 'connected' | 'disconnected';
  };
  catalog: {
    plansSeeded: number;
    plans: PlanCatalogItem[];
  };
}
