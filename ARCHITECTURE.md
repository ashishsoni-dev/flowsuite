# FlowSuite Architecture Note — Multi-Tenancy, RBAC & Entitlements

## 1. System Topology

FlowSuite is structured as a three-tier stateless SaaS application:
1. **Presentation Layer (`client/`):** React 19 single-page application using TanStack Query for server-state caching, React Hook Form + Zod for client validation, and an Axios interceptor that transparently refreshes expired access tokens via `POST /api/auth/refresh`.
2. **Application & API Layer (`server/`):** Stateless Node.js + Express REST API written in TypeScript. Every mutating or tenant-scoped endpoint validates input with Zod, authenticates via JWT, enforces role and quota middleware, and executes tenant-scoped Prisma operations.
3. **Data & Caching Layer:**
   - **PostgreSQL 16 (via Prisma ORM):** System of record across 11 normalized models (`User`, `Organization`, `Membership`, `Invite`, `Plan`, `Subscription`, `UsageCounter`, `Project`, `Task`, `Customer`, `AuditLog`).
   - **Redis 7 (via `ioredis`):** Tracks high-frequency API request counters and login rate limits without adding row-lock contention on PostgreSQL.

---

## 2. Multi-Tenant Isolation Model

FlowSuite uses **shared-database, shared-schema row-level tenant isolation** keyed by `organizationId`:

- **Single-Organization Membership (`FR-13`):** Each `User` has a `1:1` unique constraint on `Membership.userId`, guaranteeing unambiguous tenant context per authenticated session.
- **Trusted Context Extraction:** Upon login or token refresh, the server embeds `{ sub: userId, organizationId, role }` inside the signed JWT access token. Middleware (`authenticate`) attaches `req.authUser` directly from the verified token.
- **Zero Client-Supplied Tenant IDs:** Route handlers and service functions never read `organizationId` from `req.params`, `req.query`, or `req.body`. Every `findMany`, `findFirst`, `update`, and `delete` query includes `where: { organizationId: req.authUser.organizationId }`.
- **Non-Disclosure on Cross-Tenant Access:** When an authenticated user in Organization B requests a resource UUID belonging to Organization A, the tenant-filtered lookup returns `null` and responds with `404 Not Found`, preventing cross-tenant ID enumeration.

---

## 3. Four-Check Authorization & RBAC Pipeline

Every protected API request passes through four deterministic gates before mutating state:

    Incoming Request
      |
      +--> 1. authenticate       --> Verifies Bearer JWT signature & expiration -> populates req.authUser
      +--> 2. requireRole(...)   --> Verifies req.authUser.role is permitted for the endpoint (403 on mismatch)
      +--> 3. enforceApiQuota    --> Checks monthly API usage against Plan.maxApiRequestsPerMonth (429 when exceeded)
      +--> 4. Service Scoping    --> Applies row-level organizationId filter + role-specific visibility rules

### Role Permission Matrix

| Capability | `OWNER` | `ADMIN` | `MANAGER` | `MEMBER` |
| :--- | :---: | :---: | :---: | :---: |
| Manage Billing, Checkout & Plan Downgrades | Yes | No | No | No |
| Change Member Roles & Remove Members | Yes | No | No | No |
| Invite Members & Revoke Invites | Yes | Yes | No | No |
| View Usage Dashboard & Audit Logs | Yes | Yes | No | No |
| Create / Update / Archive Projects & Customers | Yes | Yes | Yes | No |
| Create & Assign Tasks | Yes | Yes | Yes | No |
| View Projects & Tasks | All in Org | All in Org | All in Org | Assigned Only |
| Update Task Status | All in Org | All in Org | All in Org | Assigned Only |

---

## 4. Database-Driven Subscription & Entitlement Engine

Subscription limits are modeled purely as data in the `Plan` table rather than hardcoded conditionals:

- **Schema Fields:** `maxSeats` (Int), `maxProjects` (nullable Int for unlimited tiers), `maxApiRequestsPerMonth` (Int), and `entitlements` (`String[]`, e.g. `["ADVANCED_ANALYTICS"]`).
- **Pre-Action Quota Enforcement:**
  - **Seat Check:** Before creating an invite or accepting membership, `orgService` compares `activeMembers + pendingInvites` against `subscription.plan.maxSeats`, rejecting with `403 PLAN_LIMIT_EXCEEDED` when full.
  - **Project Check:** Before creating a project, `projectService` checks `usageCounter.projectsCount < subscription.plan.maxProjects` (when `maxProjects !== null`).
  - **Downgrade Safety:** Downgrading to `FREE` validates that current active seats and projects fit within the target plan's quotas before switching tiers.
- **Webhook Idempotency:** Incoming Stripe events (`POST /api/webhooks/stripe`) deduplicate by `event.id` in Redis (`SET NX` with TTL) so replayed webhook deliveries never double-mutate subscription state or duplicate audit entries.

---

## 5. Error Handling & Auditability

- **Consistent Error Envelope:** All validation, auth, RBAC, quota, and unhandled errors flow through `globalErrorHandler`, returning `{ success: false, error: { code, message, statusCode } }` with zero raw stack traces leaked in responses.
- **Immutable Audit Trail:** `recordAuditLog` persists `organizationId`, `actorId`, `action`, `targetType`, `targetId`, and structured `metadata` JSON for all security- and billing-relevant mutations.
