import crypto from 'node:crypto';
import type { Store } from '../store/types';

export interface BillingEnv {
  keyId?: string;
  keySecret?: string;
  webhookSecret?: string;
  planId?: string;
  priceInr: number;
  minutesIncluded: number;
}

export function getBillingEnv(): BillingEnv {
  return {
    keyId: process.env.RAZORPAY_KEY_ID,
    keySecret: process.env.RAZORPAY_KEY_SECRET,
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
    planId: process.env.RAZORPAY_PLAN_ID,
    priceInr: Number(process.env.PLAN_PRICE_INR) || 499,
    minutesIncluded: Number(process.env.PLAN_MINUTES) || 1000,
  };
}

export interface BillingService {
  priceInr: number;
  minutesIncluded: number;
  isConfigured(): boolean;
  createSubscription(email: string): Promise<{ subscriptionId: string; shortUrl: string }>;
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
    return !!(this.env.keyId && this.env.keySecret && this.env.planId);
  }

  async createSubscription(email: string): Promise<{ subscriptionId: string; shortUrl: string }> {
    const auth = Buffer.from(`${this.env.keyId}:${this.env.keySecret}`).toString('base64');
    const res = await fetch('https://api.razorpay.com/v1/subscriptions', {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        plan_id: this.env.planId,
        customer_notify: 1,
        quantity: 1,
        total_count: 120, // 10 years of monthly cycles; cancel anytime
        notes: { email },
      }),
    });
    const data = await fetchJson(res);
    return { subscriptionId: String(data.id), shortUrl: String(data.short_url || '') };
  }

  verifyWebhook(rawBody: string, signature: string | null): boolean {
    if (!this.env.webhookSecret || !signature) return false;
    return verifyRazorpaySignature(rawBody, signature, this.env.webhookSecret);
  }

  async applyEvent(event: any, store: Store): Promise<void> {
    const type = event?.event as string | undefined;
    const entity = event?.payload?.subscription?.entity;
    if (!entity) return;
    const email = entity?.notes?.email as string | undefined;
    if (!email) return;

    const user = await store.upsertUserByEmail(email);

    if (
      type === 'subscription.activated' ||
      type === 'subscription.charged' ||
      type === 'subscription.authenticated'
    ) {
      const now = new Date();
      const end = entity.current_end
        ? new Date(entity.current_end * 1000)
        : new Date(now.getTime() + 30 * 86400000);
      await store.setSubscription({
        userId: user.id,
        plan: 'pro',
        status: 'active',
        minutesIncluded: this.env.minutesIncluded,
        currentPeriodStart: now,
        currentPeriodEnd: end,
      });
    } else if (
      type === 'subscription.cancelled' ||
      type === 'subscription.halted' ||
      type === 'subscription.completed'
    ) {
      const existing = await store.getSubscription(user.id);
      await store.setSubscription({
        userId: user.id,
        plan: 'pro',
        status: 'canceled',
        minutesIncluded: existing?.minutesIncluded ?? this.env.minutesIncluded,
        currentPeriodStart: existing?.currentPeriodStart ?? new Date(),
        currentPeriodEnd: existing?.currentPeriodEnd ?? new Date(),
      });
    }
  }
}
