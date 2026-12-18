import { describe, it, expect, afterEach } from 'vitest';
import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';
import { MemoryStore } from './store/memory';
import { RazorpayBilling } from './billing/razorpay';
import type { ApiConfig } from './config';
import type { Transcriber } from './transcriber';

const config: ApiConfig = {
  port: 0,
  host: '127.0.0.1',
  jwtSecret: 'test-secret',
  freeMinutes: 60,
  maxAudioBytes: 10_000_000,
  rateLimitWindowMs: 60_000,
  rateLimitMax: 1000,
  tokenTtlSeconds: 3600,
  dataPath: 'test-data/state.json',
};

const fakeTranscriber: Transcriber = async () => ({ raw: 'r', cleaned: 'c', usage: { seconds: 1 } });

const billingEnv = {
  keyId: 'rzp_test',
  keySecret: 'secret',
  webhookSecret: 'whsec',
  planId: 'plan_x',
  priceInr: 499,
  minutesIncluded: 1000,
};

function sign(body: string): string {
  return crypto.createHmac('sha256', 'whsec').update(body).digest('hex');
}

let app: FastifyInstance;
afterEach(async () => {
  if (app) await app.close();
});

async function authToken(a: FastifyInstance, email: string): Promise<string> {
  const res = await a.inject({ method: 'POST', url: '/v1/auth/device', payload: { email } });
  return res.json().token;
}

describe('billing integration', () => {
  it('activates pro entitlement via a signed webhook and reflects it in /v1/me', async () => {
    const billing = new RazorpayBilling(billingEnv);
    app = await buildApp({ store: new MemoryStore(), transcriber: fakeTranscriber, config, billing });

    const token = await authToken(app, 'pay@test.com');

    const event = {
      event: 'subscription.activated',
      payload: {
        subscription: {
          entity: {
            id: 'sub_1',
            current_end: Math.floor(Date.now() / 1000) + 30 * 86400,
            notes: { email: 'pay@test.com' },
          },
        },
      },
    };
    const raw = JSON.stringify(event);
    const hook = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/razorpay',
      headers: { 'content-type': 'application/json', 'x-razorpay-signature': sign(raw) },
      payload: raw,
    });
    expect(hook.statusCode).toBe(200);

    const me = await app.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(me.json().entitlement.plan).toBe('pro');
    expect(me.json().entitlement.minutesIncluded).toBe(1000);
  });

  it('rejects an unsigned/invalid webhook', async () => {
    const billing = new RazorpayBilling(billingEnv);
    app = await buildApp({ store: new MemoryStore(), transcriber: fakeTranscriber, config, billing });
    const raw = JSON.stringify({ event: 'subscription.activated', payload: {} });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/razorpay',
      headers: { 'content-type': 'application/json', 'x-razorpay-signature': 'bad' },
      payload: raw,
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('invalid_signature');
  });

  it('serves the plan and the billing page', async () => {
    const billing = new RazorpayBilling(billingEnv);
    app = await buildApp({ store: new MemoryStore(), transcriber: fakeTranscriber, config, billing });
    const plans = await app.inject({ method: 'GET', url: '/v1/billing/plans' });
    expect(plans.json()).toMatchObject({ priceInr: 499, minutesIncluded: 1000, configured: true });
    const page = await app.inject({ method: 'GET', url: '/billing' });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('Upgrade to monkey.ai Pro');
    expect(page.body).toContain('499');
  });
});
