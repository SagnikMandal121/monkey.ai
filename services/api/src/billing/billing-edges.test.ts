import { describe, it, expect, afterEach } from 'vitest';
import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { RazorpayBilling, reconcileEntitlement } from './razorpay';
import { MemoryStore } from '../store/memory';
import { buildApp } from '../app';
import type { ApiConfig } from '../config';
import type { Transcriber } from '../transcriber';

const env = {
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

const activated = (email: string, currentEnd?: number) => ({
  event: 'subscription.activated',
  payload: {
    subscription: {
      entity: {
        notes: { email },
        ...(currentEnd !== undefined ? { current_end: currentEnd } : {}),
      },
    },
  },
});

describe('billing edge events', () => {
  it('marks a subscription past_due on subscription.pending', async () => {
    const store = new MemoryStore();
    const billing = new RazorpayBilling(env);
    await billing.applyEvent(activated('p@test.com'), store);
    await billing.applyEvent(
      { event: 'subscription.pending', payload: { subscription: { entity: { notes: { email: 'p@test.com' } } } } },
      store
    );
    const user = await store.upsertUserByEmail('p@test.com');
    expect((await store.getSubscription(user.id))?.status).toBe('past_due');
  });

  it('marks a subscription past_due on payment.failed (payment notes)', async () => {
    const store = new MemoryStore();
    const billing = new RazorpayBilling(env);
    await billing.applyEvent(activated('f@test.com'), store);
    await billing.applyEvent(
      { event: 'payment.failed', payload: { payment: { entity: { notes: { email: 'f@test.com' } } } } },
      store
    );
    const user = await store.upsertUserByEmail('f@test.com');
    expect((await store.getSubscription(user.id))?.status).toBe('past_due');
  });

  it('reconciles an expired active subscription to past_due', async () => {
    const store = new MemoryStore();
    const user = await store.upsertUserByEmail('e@test.com');
    await store.setSubscription({
      userId: user.id,
      plan: 'pro',
      status: 'active',
      minutesIncluded: 1000,
      currentPeriodStart: new Date('2026-01-01T00:00:00Z'),
      currentPeriodEnd: new Date('2026-02-01T00:00:00Z'),
    });
    const res = await reconcileEntitlement(store, user.id, new Date('2026-03-01T00:00:00Z'));
    expect(res.changed).toBe(true);
    expect(res.subscription?.status).toBe('past_due');
  });
});

describe('billing reconcile endpoint', () => {
  let app: FastifyInstance;
  afterEach(async () => {
    if (app) await app.close();
  });

  it('reconciles via HTTP for the authenticated user', async () => {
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
    const fakeTranscriber: Transcriber = async () => ({
      raw: 'r',
      cleaned: 'c',
      usage: { seconds: 1 },
    });
    const billing = new RazorpayBilling(env);
    app = await buildApp({
      store: new MemoryStore(),
      transcriber: fakeTranscriber,
      config,
      billing,
    });

    const auth = await app.inject({
      method: 'POST',
      url: '/v1/auth/device',
      payload: { email: 'r@test.com' },
    });
    const token = auth.json().token;

    const pastEnd = Math.floor(Date.now() / 1000) - 3600;
    const event = {
      id: 'evt_past',
      created_at: Math.floor(Date.now() / 1000),
      ...activated('r@test.com', pastEnd),
    };
    const raw = JSON.stringify(event);
    const hook = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/razorpay',
      headers: { 'content-type': 'application/json', 'x-razorpay-signature': sign(raw) },
      payload: raw,
    });
    expect(hook.statusCode).toBe(200);

    const rec = await app.inject({
      method: 'POST',
      url: '/v1/billing/reconcile',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(rec.statusCode).toBe(200);
    expect(rec.json().changed).toBe(true);
    expect(rec.json().subscription.status).toBe('past_due');
  });
});
