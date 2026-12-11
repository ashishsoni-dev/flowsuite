import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { AppError } from '../src/utils/AppError';
import { globalErrorHandler } from '../src/middleware/errorHandler';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';

const app = createApp();

describe('FlowSuite Comprehensive Coverage Suite (Dashboard, Org, Billing Webhooks, Errors)', () => {
  const runId = Date.now().toString(36);
  const ownerEmail = `cov-owner-${runId}@flowsuite.in`;
  const memberEmail = `cov-member-${runId}@flowsuite.in`;
  const secondMemberEmail = `cov-member2-${runId}@flowsuite.in`;
  const orgName = `Coverage Org ${runId}`;
  const password = 'Password123!';

  let ownerToken = '';
  let memberToken = '';
  let orgId = '';
  let projectId = '';
  let taskId = '';
  let customerId = '';
  let memberId = '';
  let secondInviteId = '';

  afterAll(async () => {
    await prisma.organization.deleteMany({
      where: { name: orgName },
    });
  });

  it('1. Health probe, plans catalog, and auth middleware error branches', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.success).toBe(true);

    const plans = await request(app).get('/api/plans');
    expect(plans.status).toBe(200);
    expect(plans.body.data.length).toBeGreaterThanOrEqual(3);

    const noAuth = await request(app).get('/api/projects');
    expect(noAuth.status).toBe(401);

    const badAuth = await request(app)
      .get('/api/projects')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badAuth.status).toBe(401);
  });

  it('2. Register workspace, exercise auth validation, profile & 404 route', async () => {
    const badReg = await request(app).post('/api/auth/register').send({ email: 'bad' });
    expect(badReg.status).toBe(400);

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Coverage Owner',
      email: ownerEmail,
      password,
      organizationName: orgName,
    });
    expect(reg.status).toBe(201);
    ownerToken = reg.body.data.accessToken;
    orgId = reg.body.data.user?.organizationId || reg.body.data.organization?.id || '';

    // Authenticated unknown route -> notFoundHandler -> globalErrorHandler (404)
    const unknown = await request(app)
      .get('/api/non-existent-endpoint')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('NOT_FOUND');

    // Duplicate registration -> 409 conflict
    const dupReg = await request(app).post('/api/auth/register').send({
      name: 'Coverage Owner',
      email: ownerEmail,
      password,
      organizationName: `Duplicate Org ${runId}`,
    });
    expect(dupReg.status).toBe(409);

    // Invalid login password
    const badLogin = await request(app).post('/api/auth/login').send({
      email: ownerEmail,
      password: 'WrongPassword123!',
    });
    expect(badLogin.status).toBe(401);

    // Current user profile
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(me.status).toBe(200);
  });

  it('3. Customers, Projects, Tasks CRUD, filtering, and validation branches', async () => {
    const badCust = await request(app)
      .post('/api/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ companyName: '' });
    expect(badCust.status).toBe(400);

    const cust = await request(app)
      .post('/api/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        companyName: 'Infosys BPM',
        contactName: 'Ananya Rao',
        contactEmail: `ananya-${runId}@infosys.com`,
        phone: '+91-80-28520261',
      });
    expect(cust.status).toBe(201);
    customerId = cust.body.data.id;

    const listCust = await request(app)
      .get('/api/customers?search=Infosys')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listCust.status).toBe(200);

    const patchCust = await request(app)
      .patch(`/api/customers/${customerId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'INACTIVE' });
    expect(patchCust.status).toBe(200);

    const badProj = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'A' });
    expect(badProj.status).toBe(400);

    const proj = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Cloud Migration Phase 1',
        description: 'Enterprise migration workflow',
        customerId,
      });
    expect(proj.status).toBe(201);
    projectId = proj.body.data.id;

    const listProj = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listProj.status).toBe(200);

    const patchProj = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'IN_PROGRESS', description: 'Updated description' });
    expect(patchProj.status).toBe(200);

    const badTask = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: '' });
    expect(badTask.status).toBe(400);

    const task = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        projectId,
        title: 'Configure VPC & Subnets',
        description: 'Set up isolated network',
        priority: 'HIGH',
      });
    expect(task.status).toBe(201);
    taskId = task.body.data.id;

    const listTasks = await request(app)
      .get(`/api/tasks?projectId=${projectId}&status=TODO`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listTasks.status).toBe(200);

    const patchTask = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'DONE', priority: 'HIGH' });
    expect(patchTask.status).toBe(200);
  });

  it('4. Team Invites, Role Updates, Member Dashboard Scope & Member Removal', async () => {
    const inv1 = await request(app)
      .post('/api/org/invites')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: memberEmail, role: 'MEMBER' });
    expect(inv1.status).toBe(201);
    const token1 = inv1.body.data.token;

    const preview = await request(app).get(`/api/org/invites/${token1}`);
    expect(preview.status).toBe(200);

    const accept = await request(app).post('/api/org/invites/accept').send({
      token: token1,
      fullName: 'Coverage Member',
      password,
    });
    expect(accept.status).toBe(201);
    memberToken = accept.body.data.accessToken;

    const inv2 = await request(app)
      .post('/api/org/invites')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: secondMemberEmail, role: 'MANAGER' });
    expect(inv2.status).toBe(201);
    secondInviteId = inv2.body.data.id;

    const revoke = await request(app)
      .delete(`/api/org/invites/${secondInviteId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(revoke.status).toBe(200);

    const orgOverview = await request(app)
      .get('/api/org')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(orgOverview.status).toBe(200);

    const directory = await request(app)
      .get('/api/org/members')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(directory.status).toBe(200);
    const memberRecord = directory.body.data.members.find((m: { email: string }) => m.email === memberEmail);
    memberId = memberRecord.id;

    const ownerDash = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerDash.status).toBe(200);
    expect(ownerDash.body.data.kpis.completedTasks).toBe(1);

    const memberDash = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(memberDash.status).toBe(200);

    const rolePatch = await request(app)
      .patch(`/api/org/members/${memberId}/role`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ role: 'MANAGER' });
    expect(rolePatch.status).toBe(200);

    const removeMem = await request(app)
      .delete(`/api/org/members/${memberId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(removeMem.status).toBe(200);
  });

  it('5. Billing Summary, Upgrade, Cancel/Resume, Webhook Lifecycle & Cleanup', async () => {
    const summary = await request(app)
      .get('/api/billing')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(summary.status).toBe(200);

    const checkout = await request(app)
      .post('/api/billing/checkout')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ planCode: 'STARTER', billingCycle: 'YEARLY' });
    expect(checkout.status).toBe(200);

    const complete = await request(app)
      .post('/api/billing/checkout/complete-test')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ planCode: 'STARTER', billingCycle: 'YEARLY' });
    expect(complete.status).toBe(200);

    const cancel = await request(app)
      .post('/api/billing/cancel')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ cancelAtPeriodEnd: true });
    expect(cancel.status).toBe(200);

    const resume = await request(app)
      .post('/api/billing/cancel')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ cancelAtPeriodEnd: false });
    expect(resume.status).toBe(200);

    const whPaid = await request(app)
      .post('/api/webhooks/stripe')
      .send({
        id: `evt_paid_${runId}`,
        type: 'invoice.paid',
        data: { object: { metadata: { organizationId: orgId } } },
      });
    expect(whPaid.status).toBe(200);

    const whFailed = await request(app)
      .post('/api/webhooks/stripe')
      .send({
        id: `evt_fail_${runId}`,
        type: 'invoice.payment_failed',
        data: { object: { metadata: { organizationId: orgId } } },
      });
    expect(whFailed.status).toBe(200);

    expect((await request(app).delete(`/api/tasks/${taskId}`).set('Authorization', `Bearer ${ownerToken}`)).status).toBe(200);
    expect((await request(app).delete(`/api/projects/${projectId}`).set('Authorization', `Bearer ${ownerToken}`)).status).toBe(200);
    expect((await request(app).delete(`/api/customers/${customerId}`).set('Authorization', `Bearer ${ownerToken}`)).status).toBe(200);
    expect((await request(app).delete('/api/org').set('Authorization', `Bearer ${ownerToken}`)).status).toBe(200);
  });

  it('6. Error handler & AppError helper unit branches', () => {
    expect(AppError.badRequest('bad').statusCode).toBe(400);
    expect(AppError.unauthorized('unauth').statusCode).toBe(401);
    expect(AppError.forbidden('forbid').statusCode).toBe(403);
    expect(AppError.conflict('conflict').statusCode).toBe(409);
    expect(AppError.planLimitExceeded('limit').statusCode).toBe(403);
    expect(AppError.rateLimited('rate').statusCode).toBe(429);

    const mockRes = () => {
      const res: Record<string, unknown> = {};
      res.status = (code: number) => {
        res.statusCode = code;
        return res;
      };
      res.json = (payload: unknown) => {
        res.body = payload;
        return res;
      };
      return res as unknown as Parameters<typeof globalErrorHandler>[2];
    };

    const req = {} as Parameters<typeof globalErrorHandler>[1];
    const next = (() => {}) as Parameters<typeof globalErrorHandler>[3];

    const r1 = mockRes();
    globalErrorHandler(new ZodError([]), req, r1, next);
    expect((r1 as unknown as { statusCode: number }).statusCode).toBe(400);

    const r2 = mockRes();
    globalErrorHandler(
      new Prisma.PrismaClientKnownRequestError('Unique', { code: 'P2002', clientVersion: '5.22.0' }),
      req,
      r2,
      next
    );
    expect((r2 as unknown as { statusCode: number }).statusCode).toBe(409);

    const r3 = mockRes();
    globalErrorHandler(
      new Prisma.PrismaClientKnownRequestError('Missing', { code: 'P2025', clientVersion: '5.22.0' }),
      req,
      r3,
      next
    );
    expect((r3 as unknown as { statusCode: number }).statusCode).toBe(404);

    const r4 = mockRes();
    globalErrorHandler(new Error('Boom'), req, r4, next);
    expect((r4 as unknown as { statusCode: number }).statusCode).toBe(500);
  });
});

