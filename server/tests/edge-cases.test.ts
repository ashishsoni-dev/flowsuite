import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';

const app = createApp();

describe('FlowSuite Edge-Case & Branch Coverage Suite (Auth Refresh, Password Reset, Billing & RBAC)', () => {
  const runId = Date.now().toString(36);
  const email = `edge-owner-${runId}@flowsuite.in`;
  const orgName = `Edge Org ${runId}`;
  const password = 'Password123!';
  const newPassword = 'NewPassword456!';

  let accessToken = '';
  let refreshToken = '';
  let orgId = '';

  afterAll(async () => {
    await prisma.organization.deleteMany({
      where: { name: orgName },
    });
  });

  it('1. Auth refresh, logout, forgot-password, reset-password, and validation branches', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Edge Owner',
      email,
      password,
      organizationName: orgName,
    });
    expect(reg.status).toBe(201);
    accessToken = reg.body.data.accessToken;
    refreshToken = reg.body.data.refreshToken;
    orgId = reg.body.data.user.organizationId;

    // Validation errors (400)
    expect((await request(app).post('/api/auth/login').send({ email: 'bad', password: '' })).status).toBe(400);
    expect((await request(app).post('/api/auth/refresh').send({})).status).toBe(400);
    expect((await request(app).post('/api/auth/forgot-password').send({ email: 'bad' })).status).toBe(400);
    expect((await request(app).post('/api/auth/reset-password').send({ token: '', newPassword: '123' })).status).toBe(400);

    // Invalid refresh token -> 401
    const badRefresh = await request(app).post('/api/auth/refresh').send({ refreshToken: 'invalid.token.value' });
    expect(badRefresh.status).toBe(401);

    // Valid refresh token rotation
    const refreshed = await request(app).post('/api/auth/refresh').send({ refreshToken });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();

    // Forgot password (known & unknown email)
    const forgotKnown = await request(app).post('/api/auth/forgot-password').send({ email });
    expect(forgotKnown.status).toBe(200);

    const forgotUnknown = await request(app).post('/api/auth/forgot-password').send({ email: `ghost-${runId}@flowsuite.in` });
    expect(forgotUnknown.status).toBe(200);

    // Reset password using generated token if exposed, plus invalid token branch
    const badReset = await request(app).post('/api/auth/reset-password').send({
      token: 'non-existent-reset-token',
      newPassword,
    });
    expect([400, 401, 404]).toContain(badReset.status);

    if (forgotKnown.body.data?.resetToken) {
      const okReset = await request(app).post('/api/auth/reset-password').send({
        token: forgotKnown.body.data.resetToken,
        newPassword,
      });
      expect(okReset.status).toBe(200);
    }

    // Logout
    const logout = await request(app).post('/api/auth/logout').send({});
    expect(logout.status).toBe(200);
    expect(logout.body.data.loggedOut).toBe(true);
  });

  it('2. Billing validation errors, FREE downgrade, and duplicate webhook idempotency', async () => {
    // Validation errors (400)
    expect((await request(app).post('/api/billing/checkout').set('Authorization', `Bearer ${accessToken}`).send({ planCode: 'INVALID' })).status).toBe(400);
    expect((await request(app).post('/api/billing/checkout/complete-test').set('Authorization', `Bearer ${accessToken}`).send({ planCode: 'FREE' })).status).toBe(400);
    expect((await request(app).post('/api/billing/cancel').set('Authorization', `Bearer ${accessToken}`).send({ cancelAtPeriodEnd: 'yes' })).status).toBe(400);

    // Initiate checkout then complete local test session for PRO, then downgrade back to FREE
    const proCheckout = await request(app)
      .post('/api/billing/checkout')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ planCode: 'STARTER', billingCycle: 'MONTHLY' });
    expect(proCheckout.status).toBe(200);

    const proUpgrade = await request(app)
      .post('/api/billing/checkout/complete-test')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ planCode: 'STARTER', billingCycle: 'MONTHLY', sessionId: proCheckout.body.data.sessionId });
    expect(proUpgrade.status).toBe(200);

    const freeDowngrade = await request(app)
      .post('/api/billing/checkout')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ planCode: 'FREE', billingCycle: 'MONTHLY' });
    expect(freeDowngrade.status).toBe(200);

    // Duplicate Stripe webhook event idempotency check
    const eventPayload = {
      id: `evt_idem_${runId}`,
      type: 'customer.subscription.deleted',
      data: { object: { metadata: { organizationId: orgId } } },
    };
    const firstWh = await request(app).post('/api/webhooks/stripe').send(eventPayload);
    expect(firstWh.status).toBe(200);

    const secondWh = await request(app).post('/api/webhooks/stripe').send(eventPayload);
    expect(secondWh.status).toBe(200);
  });

  it('3. Not-found resource IDs across workspace & org endpoints', async () => {
    const fakeId = '00000000-0000-4000-8000-000000000000';

    expect((await request(app).patch(`/api/customers/${fakeId}`).set('Authorization', `Bearer ${accessToken}`).send({ companyName: 'Ghost' })).status).toBe(404);
    expect((await request(app).delete(`/api/customers/${fakeId}`).set('Authorization', `Bearer ${accessToken}`)).status).toBe(404);
    expect((await request(app).patch(`/api/projects/${fakeId}`).set('Authorization', `Bearer ${accessToken}`).send({ name: 'Ghost' })).status).toBe(404);
    expect((await request(app).delete(`/api/projects/${fakeId}`).set('Authorization', `Bearer ${accessToken}`)).status).toBe(404);
    expect((await request(app).patch(`/api/tasks/${fakeId}`).set('Authorization', `Bearer ${accessToken}`).send({ title: 'Ghost' })).status).toBe(404);
    expect((await request(app).delete(`/api/tasks/${fakeId}`).set('Authorization', `Bearer ${accessToken}`)).status).toBe(404);
    expect((await request(app).patch(`/api/org/members/${fakeId}/role`).set('Authorization', `Bearer ${accessToken}`).send({ role: 'ADMIN' })).status).toBe(404);
    expect((await request(app).delete(`/api/org/members/${fakeId}`).set('Authorization', `Bearer ${accessToken}`)).status).toBe(404);
  });
});


