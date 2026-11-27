import { describe, it, expect, vi, afterEach } from 'vitest';
import crypto from 'node:crypto';
import { RazorpayBilling, verifyRazorpaySignature } from './razorpay';
import { MemoryStore } from '../store/memory';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const env = {
  keyId: 'rzp_test_key',
  keySecret: 'secret',
  webhookSecret: 'whsec',
  planId: 'plan_123',
  priceInr: 499,
  minutesIncluded: 1000,
};

describe('verifyRazorpaySignature', () => {
  it('accepts a correct signature', () => {
    const body = '{"event":"x"}';
    const sig = crypto.createHmac('sha256', 'whsec').update(body).digest('hex');
    expect(verifyRazorpaySignature(body, sig, 'whsec')).toBe(true);
  });

  it('rejects a wrong signature', () => {
    expect(verifyRazorpaySignature('{}', 'deadbeef', 'whsec')).toBe(false);
  });
});

describe('RazorpayBilling.createSubscription', () => {
  it('posts to Razorpay and returns the short url', async () => {
    let captured: any;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: any) => {
        captured = init;
        return new Response(JSON.stringify({ id: 'sub_1', short_url: 'https://rzp.io/x' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      })
    );
    const billing = new RazorpayBilling(env);
    const r = await billing.createSubscription('a@b.com');
    expect(r).toEqual({ subscriptionId: 'sub_1', shortUrl: 'https://rzp.io/x' });
    expect(captured.headers.Authorization).toMatch(/^Basic /);
  });
});

describe('RazorpayBilling.applyEvent', () => {
  it('activates a pro subscription on subscription.activated', async () => {
    const store = new MemoryStore();
    const billing = new RazorpayBilling(env);
    await billing.applyEvent(
      {
        event: 'subscription.activated',
        payload: {
          subscription: {
            entity: { id: 'sub_1', current_end: Math.floor(Date.now() / 1000) + 86400, notes: { email: 'a@b.com' } },
          },
        },
      },
      store
    );
    const user = await store.upsertUserByEmail('a@b.com');
    const sub = await store.getSubscription(user.id);
    expect(sub?.plan).toBe('pro');
    expect(sub?.status).toBe('active');
    expect(sub?.minutesIncluded).toBe(1000);
  });

  it('marks canceled on subscription.cancelled', async () => {
    const store = new MemoryStore();
    const billing = new RazorpayBilling(env);
    await billing.applyEvent(
      { event: 'subscription.activated', payload: { subscription: { entity: { notes: { email: 'c@d.com' } } } } },
      store
    );
    await billing.applyEvent(
      { event: 'subscription.cancelled', payload: { subscription: { entity: { notes: { email: 'c@d.com' } } } } },
      store
    );
    const user = await store.upsertUserByEmail('c@d.com');
    const sub = await store.getSubscription(user.id);
    expect(sub?.status).toBe('canceled');
  });
});
