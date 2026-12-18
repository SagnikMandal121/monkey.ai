import crypto from 'node:crypto';
import type { Store, Subscription, User } from '../store/types';

export interface BillingEnv {
  enabled?: boolean;
  keyId?: string;
  keySecret?: string;
  webhookSecret?: string;
  planId?: string;
  priceInr: number;
  minutesIncluded: number;
}

export interface CreateSubscriptionOptions {
  userId?: string;
}

export interface BillingService {
  priceInr: number;
  minutesIncluded: number;
  isConfigured(): boolean;
  createSubscription(
    email: string,
    opts?: CreateSubscriptionOptions
  ): Promise<{ subscriptionId: string; shortUrl: string }>;
  verifyWebhook(rawBody: string, signature: string | null): boolean;
  applyEvent(event: any, store: Store): Promise<void>;
}

export function verifyRazorpaySignature(
  rawBody: string,
  signature: string,
  secret: string
): boolean {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function fetchJson(res: Response): Promise<any> {
  const text = await res.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const msg =
      data?.error?.description || data?.error?.reason || text || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

export class RazorpayBilling implements BillingService {
  constructor(private env: BillingEnv) {}

  get priceInr(): number {
    return this.env.priceInr;
  }

  get minutesIncluded(): number {
    return this.env.minutesIncluded;
  }

  isConfigured(): boolean {
    return !!(
      this.env.enabled !== false &&
      this.env.keyId &&
      this.env.keySecret &&
      this.env.planId
    );
  }

  async createSubscription(
    email: string,
    opts: CreateSubscriptionOptions = {}
  ): Promise<{ subscriptionId: string; shortUrl: string }> {
    const auth = Buffer.from(`${this.env.keyId}:${this.env.keySecret}`).toString('base64');
    const notes: Record<string, string> = { email };
    if (opts.userId) notes.userId = opts.userId;
    const res = await fetch('https://api.razorpay.com/v1/subscriptions', {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        plan_id: this.env.planId,
        customer_notify: 1,
        quantity: 1,
        total_count: 120, // 10 years of monthly cycles; cancel anytime
        notes,
      }),
    });
    const data = await fetchJson(res);
    return { subscriptionId: String(data.id), shortUrl: String(data.short_url || '') };
  }

  verifyWebhook(rawBody: string, signature: string | null): boolean {
    if (!this.env.webhookSecret || !signature) return false;
    return verifyRazorpaySignature(rawBody, signature, this.env.webhookSecret);
  }

  private async resolveUser(
    store: Store,
    email: string | undefined,
    userId: string | undefined,
    subscriptionId: string | undefined
  ): Promise<User | undefined> {
    if (email) return store.upsertUserByEmail(email);
    if (userId) {
      const byId = await store.getUser(userId);
      if (byId) return byId;
    }
    if (subscriptionId) {
      const sub = await store.getSubscriptionByRazorpayId(subscriptionId);
      if (sub) return store.getUser(sub.userId);
    }
    return undefined;
  }

  async applyEvent(event: any, store: Store): Promise<void> {
    const type = event?.event as string | undefined;
    if (!type) return;
    const subEntity = event?.payload?.subscription?.entity;
    const payEntity = event?.payload?.payment?.entity;
    const notes = (subEntity?.notes ?? payEntity?.notes ?? {}) as Record<string, string | undefined>;
    const email = notes.email || (payEntity?.email as string | undefined);
    const userIdFromNotes = notes.userId;
    const subscriptionId =
      (subEntity?.id as string | undefined) ||
      (payEntity?.subscription_id as string | undefined);

    const user = await this.resolveUser(store, email, userIdFromNotes, subscriptionId);
    if (!user) return;

    if (type === 'payment.captured') {
      const paymentId = payEntity?.id as string | undefined;
      if (!paymentId) return;
      await store.recordPayment({
        id: String(paymentId),
        userId: user.id,
        amountPaise: Number(payEntity?.amount) || 0,
        currency: String(payEntity?.currency || 'INR'),
        status: String(payEntity?.status || 'captured'),
        createdAt: payEntity?.created_at
          ? new Date(Number(payEntity.created_at) * 1000)
          : new Date(),
      });
      const existingSub = await store.getSubscription(user.id);
      if (existingSub && subscriptionId && !existingSub.razorpaySubscriptionId) {
        await store.setSubscription({ ...existingSub, razorpaySubscriptionId: subscriptionId });
      }
      return;
    }

    const existing = await store.getSubscription(user.id);
    const rzpSubId = subscriptionId ?? existing?.razorpaySubscriptionId;
    const attach = (sub: Subscription): Subscription =>
      rzpSubId ? { ...sub, razorpaySubscriptionId: rzpSubId } : sub;

    if (
      type === 'subscription.activated' ||
      type === 'subscription.charged' ||
      type === 'subscription.authenticated'
    ) {
      const now = new Date();
      const end = subEntity?.current_end
        ? new Date(subEntity.current_end * 1000)
        : new Date(now.getTime() + 30 * 86400000);
      await store.setSubscription(
        attach({
          userId: user.id,
          plan: 'pro',
          status: 'active',
          minutesIncluded: this.env.minutesIncluded,
          currentPeriodStart: now,
          currentPeriodEnd: end,
        })
      );
    } else if (type === 'subscription.pending' || type === 'payment.failed' || type === 'subscription.paused') {
      await store.setSubscription(
        attach({
          userId: user.id,
          plan: existing?.plan ?? 'pro',
          status: 'past_due',
          minutesIncluded: existing?.minutesIncluded ?? this.env.minutesIncluded,
          currentPeriodStart: existing?.currentPeriodStart ?? new Date(),
          currentPeriodEnd: existing?.currentPeriodEnd ?? new Date(),
        })
      );
    } else if (type === 'subscription.resumed') {
      const now = new Date();
      const end = subEntity?.current_end
        ? new Date(subEntity.current_end * 1000)
        : existing?.currentPeriodEnd ?? new Date(now.getTime() + 30 * 86400000);
      await store.setSubscription(
        attach({
          userId: user.id,
          plan: 'pro',
          status: 'active',
          minutesIncluded: existing?.minutesIncluded ?? this.env.minutesIncluded,
          currentPeriodStart: existing?.currentPeriodStart ?? now,
          currentPeriodEnd: end,
        })
      );
    } else if (
      type === 'subscription.cancelled' ||
      type === 'subscription.halted' ||
      type === 'subscription.completed'
    ) {
      await store.setSubscription(
        attach({
          userId: user.id,
          plan: 'pro',
          status: 'canceled',
          minutesIncluded: existing?.minutesIncluded ?? this.env.minutesIncluded,
          currentPeriodStart: existing?.currentPeriodStart ?? new Date(),
          currentPeriodEnd: existing?.currentPeriodEnd ?? new Date(),
        })
      );
    }
  }
}

/**
 * Reconcile a user's entitlement against local state: an active subscription
 * whose paid period has ended is downgraded to `past_due`.
 */
export async function reconcileEntitlement(
  store: Store,
  userId: string,
  now = new Date()
): Promise<{ subscription?: Subscription; changed: boolean }> {
  const sub = await store.getSubscription(userId);
  if (!sub) return { subscription: undefined, changed: false };
  if (sub.status === 'active' && sub.currentPeriodEnd.getTime() < now.getTime()) {
    const next: Subscription = { ...sub, status: 'past_due' };
    await store.setSubscription(next);
    return { subscription: next, changed: true };
  }
  return { subscription: sub, changed: false };
}
