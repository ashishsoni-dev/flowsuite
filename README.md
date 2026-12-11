# FlowSuite — Multi-Tenant SaaS Workspace Platform

FlowSuite is a full-stack, multi-tenant B2B SaaS workspace platform enabling organizations to manage teams, role-based access control (RBAC), customers, projects, tasks, subscription tiers, usage quotas, and immutable audit logs.

Built with **TypeScript, React 19 + Vite + Tailwind CSS, Node.js + Express, PostgreSQL + Prisma ORM, and Redis (ioredis + BullMQ)**.

---

## Key Capabilities Implemented

### 1. Multi-Tenancy & Strict Row-Level Isolation
- Every tenant-owned record (`Membership`, `Invite`, `Subscription`, `UsageCounter`, `Project`, `Task`, `Customer`, `AuditLog`) is scoped by `organizationId`.
- `organizationId` is extracted **exclusively** from the cryptographically verified JWT payload—never trusted from request parameters, query strings, or body payloads.
- Cross-tenant read, update, and delete attempts return `404 Not Found` or `403 Forbidden` without leaking resource existence.

### 2. Authentication & 4-Check Server-Enforced RBAC
- **Auth Lifecycle:** Registration (auto-creates Organization + `OWNER` membership + `FREE` subscription), login with short-lived JWT access token and long-lived refresh token rotation, password reset flow, and logout.
- **Role Hierarchy:** `OWNER`, `ADMIN`, `MANAGER`, and `MEMBER`.
- **Authorization Pipeline:** Every protected endpoint enforces:
  1. `authenticate` (JWT signature & expiry verification)
  2. `requireRole(...)` (endpoint-level role gate)
  3. `enforceApiQuota` (monthly Redis/PostgreSQL API request cap)
  4. Service-layer tenant & assignment scoping (e.g., `MEMBER` sees only assigned projects/tasks).

### 3. Database-Driven Subscription Billing & Quotas
- Plans (`FREE`, `STARTER`, `PRO`) are stored as configuration records in PostgreSQL (`Plan` table)—zero hardcoded tier limits in application logic.
- Real-time enforcement of **seat limits**, **project limits**, **monthly API request limits**, and feature entitlements (`ADVANCED_ANALYTICS`).
- Supports Stripe checkout session creation, local test checkout completion, plan downgrades with quota validation, cancellation at period end, and idempotent Stripe webhook processing (`POST /api/webhooks/stripe`).

### 4. Immutable Audit Logging & CSV Export
- Sensitive actions (invites, role changes, member removals, billing plan updates, cancellations) write immutable entries to `AuditLog` with actor, target, metadata, and timestamp.
- Filterable Audit Logs UI (`/audit-logs`) with one-click CSV export for `OWNER` and `ADMIN` roles.

---

## Project Structure

    flowsuite/
    ├── client/                  # React 19 + Vite + TypeScript + Tailwind CSS SPA
    │   └── src/
    │       ├── components/      # AppShell, NotificationDrawer, route guards, UI primitives
    │       ├── pages/           # Auth, Dashboard, Projects, Tasks, Customers, Team, Billing, AuditLogs
    │       └── lib/             # Axios client with automatic JWT refresh interceptor
    ├── server/                  # Node.js + Express + TypeScript REST API
    │   ├── prisma/              # schema.prisma (11 models) & seed.ts (Plans + demo data)
    │   ├── src/
    │   │   ├── config/          # Environment validation (Zod)
    │   │   ├── lib/             # Prisma client, Redis client, JWT sign/verify helpers
    │   │   ├── middleware/      # authenticate, requireRole, enforceApiQuota, globalErrorHandler
    │   │   ├── routes/          # authRoutes, orgRoutes, workspaceRoutes, billingRoutes, webhookRoutes
    │   │   └── services/        # Business logic & tenant-scoped Prisma queries
    │   ├── tests/               # Vitest + Supertest integration, coverage & edge-case suites
    │   ├── openapi.yaml         # OpenAPI 3.0.3 API specification
    │   └── vitest.config.ts     # Vitest + V8 coverage configuration
    ├── ARCHITECTURE.md          # Multi-tenancy, RBAC, and entitlement design note
    ├── HOW_TO_RUN_REVIEWER.md   # Quick offline verification & demo credentials guide
    └── docker-compose.yml       # Full-stack local orchestration (Postgres, Redis, API, Web)

---

## Environment Variables

Copy `.env.example` to `.env` (or configure in `server/.env`):

| Variable | Description | Default / Local Dev Value |
| :--- | :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://flowsuite:flowsuite_secret@localhost:25432/flowsuite_db?schema=public` |
| `REDIS_URL` | Redis connection string | `redis://localhost:26379` |
| `JWT_ACCESS_SECRET` | Secret for signing 15m access tokens | `flowsuite-dev-access-secret-change-in-prod-2026` |
| `JWT_REFRESH_SECRET` | Secret for signing 7d refresh tokens | `flowsuite-dev-refresh-secret-change-in-prod-2026` |
| `PORT` | Express API port | `4000` (mapped to `24000` in Docker) |
| `CORS_ORIGIN` | Allowed frontend origin | `http://localhost:5173` |
| `STRIPE_SECRET_KEY` | Optional Stripe test key (falls back to local checkout when unset) | `""` |
| `STRIPE_WEBHOOK_SECRET` | Optional Stripe webhook signing secret | `""` |

---

## Local Setup & Quick Start

### Clone the Repository

    git clone https://github.com/ashishsoni-dev/flowsuite.git
    cd flowsuite

### Option A: One-Command Docker Compose Stack

    docker compose up --build -d

- **Web App:** `http://localhost:25173`
- **API Health:** `http://localhost:24000/api/health`

### Option B: Local Development (Node 20+ with Docker Postgres & Redis)

    # 1. Start PostgreSQL and Redis containers
    docker compose up -d postgres redis

    # 2. Install backend dependencies, push schema, and seed plans
    cd server
    npm install
    npx prisma db push
    npx prisma db seed
    npm run dev

    # 3. In a second terminal, start the React frontend
    cd ../client
    npm install
    npm run dev

---

## Automated Testing & Coverage

Run the Vitest + Supertest suite with V8 coverage reporting from `server/`:

    cd server
    npx vitest run --coverage

- **Test Suites (`18/18` passing):**
  - `tests/acceptance.test.ts` — End-to-end onboarding, invites, RBAC matrix, plan limits, cross-tenant isolation, and audit logs.
  - `tests/coverage.test.ts` — Team lifecycle, role updates, customer/project/task CRUD, dashboard telemetry, billing checkout, and Stripe webhooks.
  - `tests/edge-cases.test.ts` — Token refresh rotation, invalid token `401` handling, password reset, `400` validation branches, plan downgrades, webhook idempotency, and `404` isolation.
- **V8 Coverage:** **88.66% Statements** | **96.77% Functions** | **88.66% Lines** (exceeds the 70% PRD threshold).

---

## API Documentation

- **OpenAPI 3.0 Specification:** `server/openapi.yaml`
- **Live Health & Plan Discovery:** `GET /api/health` and `GET /api/plans`

