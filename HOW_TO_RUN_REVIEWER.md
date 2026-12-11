# FlowSuite - Offline Reviewer & Evaluation Guide

FlowSuite is a multi-tenant B2B workspace SaaS (Projects, Tasks, CRM, RBAC, Immutable Audit Logs, and INR Subscription Billing) configured to run 100% locally with zero external API keys or payment gateways.

## 1. Prerequisites
- Docker Desktop (running)
- Node.js 20+ and npm (for running automated tests locally)

## 2. Start the Full Stack (Single Command)
From the extracted flowsuite root directory, run:

```bash
docker compose up -d --build
docker compose exec api npx prisma db push
docker compose exec api npx prisma db seed
```

- Web App (Frontend): http://localhost:25173
- API Health Check: http://localhost:24000/api/health

## 3. Offline INR Checkout & Multi-Tenant Walkthrough
1. Register Workspace A at /register (automatically assigned OWNER role and FREE INR plan - max 2 projects).
2. Create 2 projects; confirm the 3rd project triggers the Free plan quota block (403). Open Billing (/billing), initiate a Starter (INR 499/mo) or Professional (INR 999/mo) upgrade, and click Complete Local Test Checkout to activate the subscription and generate an INR invoice offline.
3. Invite a team member with MEMBER role under Settings -> Team, accept the invite in an incognito window, and verify MEMBER users only see assigned projects/tasks and are blocked from Billing and Audit Logs. Inspect Audit Logs (/audit-logs) and click Export CSV.
4. Register Workspace B and confirm zero cross-tenant visibility.

## 4. Run the Automated PRD Acceptance & Isolation Test Suite
With PostgreSQL and Redis running via Docker:

```bash
cd server
npm install
DATABASE_URL="postgresql://flowsuite:flowsuite_secret@localhost:25432/flowsuite_db?schema=public" REDIS_URL="redis://localhost:26379" JWT_ACCESS_SECRET="flowsuite-dev-access-secret-change-in-prod-2026" JWT_REFRESH_SECRET="flowsuite-dev-refresh-secret-change-in-prod-2026" npx vitest run
```
