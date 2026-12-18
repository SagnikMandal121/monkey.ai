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

  it('passes the signed-in user id in notes when provided', async () => {
    let body: any;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: any) => {
        body = JSON.parse(init.body);
        return new Response(JSON.stringify({ id: 'sub_1', short_url: 'https://rzp.io/x' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      })
    );
    const billing = new RazorpayBilling(env);
    await billing.createSubscription('a@b.com', { userId: 'user_42' });
    expect(body.notes).toEqual({ email: 'a@b.com', userId: 'user_42' });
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

  it('persists the razorpay subscription id and resolves later events by it', async () => {
    const store = new MemoryStore();
    const billing = new RazorpayBilling(env);
    await billing.applyEvent(
      {
        event: 'subscription.activated',
        payload: {
          subscription: {
            entity: { id: 'sub_lookup', notes: { email: 'lookup@test.com' } },
          },
        },
      },
      store
    );
    const user = await store.upsertUserByEmail('lookup@test.com');
    expect((await store.getSubscription(user.id))?.razorpaySubscriptionId).toBe('sub_lookup');

    await billing.applyEvent(
      {
        event: 'subscription.cancelled',
        payload: { subscription: { entity: { id: 'sub_lookup' } } },
      },
      store
    );
    expect((await store.getSubscription(user.id))?.status).toBe('canceled');
  });

  it('marks past_due on subscription.paused and active again on subscription.resumed', async () => {
    const store = new MemoryStore();
    const billing = new RazorpayBilling(env);
    await billing.applyEvent(
      {
        event: 'subscription.activated',
        payload: {
          subscription: { entity: { id: 'sub_pause', notes: { email: 'paused@test.com' } } },
        },
      },
      store
    );
    await billing.applyEvent(
      {
        event: 'subscription.paused',
        payload: { subscription: { entity: { id: 'sub_pause' } } },
      },
      store
    );
    const user = await store.upsertUserByEmail('paused@test.com');
    expect((await store.getSubscription(user.id))?.status).toBe('past_due');

    await billing.applyEvent(
      {
        event: 'subscription.resumed',
        payload: {
          subscription: {
            entity: {
              id: 'sub_pause',
              current_end: Math.floor(Date.now() / 1000) + 86400,
            },
          },
        },
      },
      store
    );
    const resumed = await store.getSubscription(user.id);
    expect(resumed?.status).toBe('active');
    expect(resumed?.plan).toBe('pro');
    expect(resumed?.razorpaySubscriptionId).toBe('sub_pause');
  });

  it('records payment.captured amounts idempotently', async () => {
    const store = new MemoryStore();
    const billing = new RazorpayBilling(env);
    const event = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_123',
            amount: 49900,
            currency: 'INR',
            status: 'captured',
            created_at: Math.floor(Date.now() / 1000),
            notes: { email: 'paid@test.com' },
          },
        },
      },
    };
    await billing.applyEvent(event, store);
    await billing.applyEvent(event, store);
    const user = await store.upsertUserByEmail('paid@test.com');
    const payments = await store.listPayments(user.id);
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      id: 'pay_123',
      amountPaise: 49900,
      currency: 'INR',
      status: 'captured',
    });
  });
});
