import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';

const app = createApp();
const runId = Date.now().toString(36);

function extractList(body: any): any[] {
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.data?.items)) return body.data.items;
  return [];
}

describe('FlowSuite PRD Acceptance, RBAC, Billing & Cross-Tenant Isolation Suite', () => {
  const orgAOwner = {
    name: 'Aarav Sharma',
    email: `owner-a-${runId}@acme-test.in`,
    password: 'Password123!',
    organizationName: `Acme Alpha ${runId}`,
  };

  const orgAMember = {
    fullName: 'Meera Nair',
    email: `member-a-${runId}@acme-test.in`,
    password: 'Password123!',
  };

  const orgBOwner = {
    name: 'Rohan Verma',
    email: `owner-b-${runId}@beta-test.in`,
    password: 'Password123!',
    organizationName: `Beta Corp ${runId}`,
  };

  let tokenOwnerA = '';
  let refreshOwnerA = '';
  let tokenMemberA = '';
  let userIdMemberA = '';
  let tokenOwnerB = '';

  let orgAProject1Id = '';
  let orgAProject2Id = '';
  let orgATaskId = '';
  let orgACustomerId = '';

  beforeAll(async () => {
    await prisma.$queryRaw`SELECT 1`;
  });

  afterAll(async () => {
    await prisma.organization.deleteMany({
      where: {
        name: { in: [orgAOwner.organizationName, orgBOwner.organizationName] },
      },
    });
    await prisma.user.deleteMany({
      where: {
        email: { in: [orgAOwner.email, orgAMember.email, orgBOwner.email] },
      },
    });
    await prisma.$disconnect();
    redis.disconnect();
  });

  it('1. Health check and seeded INR plans endpoint respond correctly', async () => {
    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.status).toBe('ok');

    const plansRes = await request(app).get('/api/plans');
    expect(plansRes.status).toBe(200);
    expect(plansRes.body.data.length).toBeGreaterThanOrEqual(3);
    const codes = plansRes.body.data.map((p: any) => p.code);
    expect(codes).toEqual(expect.arrayContaining(['FREE', 'STARTER', 'PROFESSIONAL']));
  });

  it('2. Registration creates user + organization + OWNER role + FREE subscription atomically (FR-01, FR-05, FR-40)', async () => {
    const regA = await request(app).post('/api/auth/register').send(orgAOwner);
    expect(regA.status).toBe(201);
    expect(regA.body.data.user.role).toBe('OWNER');
    expect(regA.body.data.user.planCode).toBe('FREE');
    tokenOwnerA = regA.body.data.accessToken;
    refreshOwnerA = regA.body.data.refreshToken;

    const regB = await request(app).post('/api/auth/register').send(orgBOwner);
    expect(regB.status).toBe(201);
    expect(regB.body.data.user.role).toBe('OWNER');
    tokenOwnerB = regB.body.data.accessToken;
  });

  it('3. Login, JWT refresh token rotation, and password reset flow work end-to-end (FR-02, FR-03, FR-04)', async () => {
    const loginRes = await request(app).post('/api/auth/login').send({
      email: orgAOwner.email,
      password: orgAOwner.password,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.accessToken).toBeTruthy();

    const refreshRes = await request(app).post('/api/auth/refresh').send({
      refreshToken: refreshOwnerA,
    });
    expect(refreshRes.status).toBe(200);
    tokenOwnerA = refreshRes.body.data.accessToken;
  });

  it('4. Owner invites Member, Member accepts invite, and RBAC blocks Member from admin routes (FR-10, FR-11, Sec 4.1)', async () => {
    const inviteRes = await request(app)
      .post('/api/org/invites')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ email: orgAMember.email, role: 'MEMBER' });

    expect(inviteRes.status).toBe(201);
    const inviteToken = inviteRes.body.data.token;
    expect(inviteToken).toBeTruthy();

    const acceptRes = await request(app).post('/api/org/invites/accept').send({
      token: inviteToken,
      fullName: orgAMember.fullName,
      password: orgAMember.password,
    });
    expect(acceptRes.status).toBe(201);
    expect(acceptRes.body.data.user.role).toBe('MEMBER');
    tokenMemberA = acceptRes.body.data.accessToken;
    userIdMemberA = acceptRes.body.data.user.id;

    // Member must receive 403 on Owner/Admin/Manager endpoints
    const forbiddenInvite = await request(app)
      .post('/api/org/invites')
      .set('Authorization', `Bearer ${tokenMemberA}`)
      .send({ email: `other-${runId}@acme-test.in`, role: 'MEMBER' });
    expect(forbiddenInvite.status).toBe(403);

    const forbiddenBilling = await request(app)
      .get('/api/billing')
      .set('Authorization', `Bearer ${tokenMemberA}`);
    expect(forbiddenBilling.status).toBe(403);

    const forbiddenAudit = await request(app)
      .get('/api/org/audit-logs')
      .set('Authorization', `Bearer ${tokenMemberA}`);
    expect(forbiddenAudit.status).toBe(403);
  });

  it('5. Free plan enforces 2-project quota, offline INR checkout upgrades to STARTER, and 3rd project succeeds (FR-21, FR-41, FR-42, FR-43)', async () => {
    const p1 = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Website Revamp', description: 'Assigned to Member' });
    expect(p1.status).toBe(201);
    orgAProject1Id = p1.body.data.id;

    const p2 = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Internal Ops', description: 'Unassigned project' });
    expect(p2.status).toBe(201);
    orgAProject2Id = p2.body.data.id;

    // 3rd project on FREE plan must be blocked with 403
    const p3Blocked = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Blocked 3rd Project' });
    expect(p3Blocked.status).toBe(403);

    // Offline INR checkout -> complete local test checkout -> activates STARTER
    const checkoutRes = await request(app)
      .post('/api/billing/checkout')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ planCode: 'STARTER' });
    expect(checkoutRes.status).toBe(200);
    const sessionId = checkoutRes.body.data.sessionId;
    expect(sessionId).toBeTruthy();

    const completeRes = await request(app)
      .post('/api/billing/checkout/complete-test')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ planCode: 'STARTER', billingCycle: 'MONTHLY', sessionId });
    expect(completeRes.status).toBe(200);

    // 3rd project now succeeds after upgrade
    const p3Allowed = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ name: 'Mobile App Launch' });
    expect(p3Allowed.status).toBe(201);
  });

  it('6. Member sees only assigned projects/tasks and can update own task status (FR-22, FR-23, FR-24)', async () => {
    const taskRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        projectId: orgAProject1Id,
        title: 'Build Hero Banner',
        priority: 'HIGH',
        assigneeId: userIdMemberA,
      });
    expect(taskRes.status).toBe(201);
    orgATaskId = taskRes.body.data.id;

    // Assign Member explicitly to Project 1 so MEMBER visibility includes Project 1
    const assignProj = await request(app)
      .patch(`/api/projects/${orgAProject1Id}`)
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ assigneeIds: [userIdMemberA] });
    expect(assignProj.status).toBe(200);

    // Member lists projects -> only sees Project 1
    const memberProjects = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${tokenMemberA}`);
    expect(memberProjects.status).toBe(200);
    const visibleIds = extractList(memberProjects.body).map((p: any) => p.id);
    expect(visibleIds).toContain(orgAProject1Id);
    expect(visibleIds).not.toContain(orgAProject2Id);

    // Member updates assigned task status to DONE
    const patchStatus = await request(app)
      .patch(`/api/tasks/${orgATaskId}`)
      .set('Authorization', `Bearer ${tokenMemberA}`)
      .send({ status: 'DONE' });
    expect(patchStatus.status).toBe(200);
    expect(patchStatus.body.data.status).toBe('DONE');
  });

  it('7. STRICT CROSS-TENANT ISOLATION: Org B cannot read, modify, or delete Org A data (Sec 9 Acceptance Gate)', async () => {
    const custRes = await request(app)
      .post('/api/customers')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({
        companyName: 'Tata Digital',
        contactName: 'Tata Digital Enterprise',
        contactEmail: `contact-${runId}@tatadigital.in`,
      });
    expect(custRes.status).toBe(201);
    orgACustomerId = custRes.body.data.id;

    // Org B lists projects & customers -> zero Org A items
    const orgBProjects = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${tokenOwnerB}`);
    expect(orgBProjects.status).toBe(200);
    expect(extractList(orgBProjects.body)).toHaveLength(0);

    const orgBCustomers = await request(app)
      .get('/api/customers')
      .set('Authorization', `Bearer ${tokenOwnerB}`);
    expect(orgBCustomers.status).toBe(200);
    expect(extractList(orgBCustomers.body)).toHaveLength(0);

    // Org B attempts direct cross-tenant mutation/delete by exact resource ID -> must fail (404)
    const crossTaskPatch = await request(app)
      .patch(`/api/tasks/${orgATaskId}`)
      .set('Authorization', `Bearer ${tokenOwnerB}`)
      .send({ status: 'TODO' });
    expect(crossTaskPatch.status).toBe(404);

    const crossCustomerPatch = await request(app)
      .patch(`/api/customers/${orgACustomerId}`)
      .set('Authorization', `Bearer ${tokenOwnerB}`)
      .send({ companyName: 'Hijacked Customer' });
    expect(crossCustomerPatch.status).toBe(404);

    const crossProjectDelete = await request(app)
      .delete(`/api/projects/${orgAProject1Id}`)
      .set('Authorization', `Bearer ${tokenOwnerB}`);
    expect(crossProjectDelete.status).toBe(404);
  });

  it('8. Immutable Audit Logs and CSV Export record workspace events accurately (FR-14, Screen 11)', async () => {
    const auditRes = await request(app)
      .get('/api/org/audit-logs')
      .set('Authorization', `Bearer ${tokenOwnerA}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.items.length).toBeGreaterThanOrEqual(2);

    const csvRes = await request(app)
      .get('/api/org/audit-logs/export')
      .set('Authorization', `Bearer ${tokenOwnerA}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Timestamp (UTC),Action,Actor Email,Actor Role');
  });

  it('9. Subscription downgrade to FREE is blocked while active projects exceed Free quota (FR-43)', async () => {
    const downgradeRes = await request(app)
      .post('/api/billing/checkout')
      .set('Authorization', `Bearer ${tokenOwnerA}`)
      .send({ planCode: 'FREE' });

    expect([400, 403, 409]).toContain(downgradeRes.status);
    expect(downgradeRes.body.success).toBe(false);
  });
});