import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import app from '../src/app';
import { prisma } from '../src/config/prisma';
import { hashToken } from '../src/utils/crypto';

function startTestServer(): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('Invalid address');
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('HTTP API security, CSRF, validation, RBAC, and webhook signature verification', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // 1. Health endpoint
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { success: boolean; service: string };
    assert.equal(healthJson.success, true);
    assert.equal(healthJson.service, 'ConsumerHub API');

    // 2. CSRF token endpoint
    const csrfRes = await fetch(`${baseUrl}/api/auth/csrf-token`);
    assert.equal(csrfRes.status, 200);
    const csrfJson = (await csrfRes.json()) as { data: { csrfToken: string } };
    const csrfToken = csrfJson.data.csrfToken;
    assert.ok(csrfToken.includes('.'));
    const cookieHeader = csrfRes.headers.get('set-cookie') || '';
    assert.ok(cookieHeader.includes('ch_csrf='));

    // 3. CSRF protection blocks mutating request without token
    const noCsrfRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', email: 'a@b.com', password: 'Password123' }),
    });
    assert.equal(noCsrfRes.status, 403);
    const noCsrfJson = (await noCsrfRes.json()) as { error: { code: string } };
    assert.equal(noCsrfJson.error.code, 'CSRF_INVALID');

    // 4. Zod validation catches weak password when CSRF token is present
    const badRegRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
        Cookie: `ch_csrf=${encodeURIComponent(csrfToken)}`,
      },
      body: JSON.stringify({ name: 'T', email: 'not-an-email', password: 'weak' }),
    });
    assert.equal(badRegRes.status, 400);
    const badRegJson = (await badRegRes.json()) as { error: { code: string } };
    assert.equal(badRegJson.error.code, 'VALIDATION_ERROR');

    // 5. Unauthenticated access to protected routes returns 401
    const unauthCart = await fetch(`${baseUrl}/api/cart`);
    assert.equal(unauthCart.status, 401);

    const unauthAdmin = await fetch(`${baseUrl}/api/admin/dashboard`);
    assert.equal(unauthAdmin.status, 401);

    // 6. Role-Based Access Control blocks CUSTOMER from Admin endpoints (403)
    const rawSession = 'test-customer-session-token';
    const expectedHash = hashToken(rawSession);
    const originalFindUnique = prisma.session.findUnique.bind(prisma.session);
    // Temporarily stub session lookup to simulate an authenticated CUSTOMER
    (prisma.session as unknown as { findUnique: unknown }).findUnique = async ({
      where,
    }: {
      where: { tokenHash: string };
    }) => {
      if (where.tokenHash === expectedHash) {
        return {
          id: 'sess_1',
          userId: 'user_cust_1',
          tokenHash: expectedHash,
          expiresAt: new Date(Date.now() + 60_000),
          user: {
            id: 'user_cust_1',
            name: 'Customer User',
            email: 'cust@consumerhub.in',
            role: 'CUSTOMER',
            phoneLast4: '2233',
            isActive: true,
          },
        };
      }
      return null;
    };

    try {
      const custAdminRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
        headers: { Cookie: `ch_session=${rawSession}` },
      });
      assert.equal(custAdminRes.status, 403);
      const custAdminJson = (await custAdminRes.json()) as { error: { code: string } };
      assert.equal(custAdminJson.error.code, 'FORBIDDEN');

      const custCreateProduct = await fetch(`${baseUrl}/api/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken,
          Cookie: `ch_session=${rawSession}; ch_csrf=${encodeURIComponent(csrfToken)}`,
        },
        body: JSON.stringify({ name: 'Test' }),
      });
      assert.equal(custCreateProduct.status, 403);
    } finally {
      (prisma.session as unknown as { findUnique: unknown }).findUnique = originalFindUnique;
    }

    // 7. Razorpay webhook rejects invalid HMAC signature
    const badWebhook = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': 'invalid_sig',
      },
      body: JSON.stringify({ event: 'payment.captured' }),
    });
    assert.equal(badWebhook.status, 400);
    const badWebhookJson = (await badWebhook.json()) as { error: { code: string } };
    assert.equal(badWebhookJson.error.code, 'INVALID_WEBHOOK_SIGNATURE');

    // 8. Razorpay webhook accepts valid HMAC signature for unknown/non-mutating event
    const webhookBody = JSON.stringify({ event: 'order.paid', payload: {} });
    const validSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET || 'rzp_webhook_secret_placeholder')
      .update(webhookBody)
      .digest('hex');
    const goodWebhook = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': validSig,
      },
      body: webhookBody,
    });
    assert.equal(goodWebhook.status, 200);
    const goodWebhookJson = (await goodWebhook.json()) as { received: boolean };
    assert.equal(goodWebhookJson.received, true);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
