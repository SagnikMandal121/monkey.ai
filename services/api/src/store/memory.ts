import { randomUUID } from 'node:crypto';
import type { Device, Payment, Store, Subscription, UsageEvent, User } from './types';

/** In-memory store for tests and local dev. Swap for Postgres in production. */
export class MemoryStore implements Store {
  readonly kind = 'memory';
  private users = new Map<string, User>();
  private emailIndex = new Map<string, string>();
  private devices = new Map<string, Device>();
  private usage: UsageEvent[] = [];
  private subs = new Map<string, Subscription>();
  private payments = new Map<string, Payment>();
  private revoked = new Set<string>();
  private processed = new Set<string>();

  async upsertUserByEmail(email: string): Promise<User> {
    const existingId = this.emailIndex.get(email);
    if (existingId) return this.users.get(existingId)!;
    const user: User = { id: randomUUID(), email, createdAt: new Date() };
    this.users.set(user.id, user);
    this.emailIndex.set(email, user.id);
    return user;
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async createDevice(userId: string, name: string): Promise<Device> {
    const device: Device = { id: randomUUID(), userId, name, createdAt: new Date() };
    this.devices.set(device.id, device);
    return device;
  }

  async getDevice(id: string): Promise<Device | undefined> {
    return this.devices.get(id);
  }

  async recordUsage(userId: string, seconds: number, provider: string): Promise<UsageEvent> {
    const event: UsageEvent = {
      id: randomUUID(),
      userId,
      seconds,
      provider,
      createdAt: new Date(),
    };
    this.usage.push(event);
    return event;
  }

  async sumUsageSecondsSince(userId: string, since: Date): Promise<number> {
    let total = 0;
    for (const e of this.usage) {
      if (e.userId === userId && e.createdAt.getTime() >= since.getTime()) total += e.seconds;
    }
    return total;
  }

  async getSubscription(userId: string): Promise<Subscription | undefined> {
    return this.subs.get(userId);
  }

  async setSubscription(sub: Subscription): Promise<void> {
    this.subs.set(sub.userId, sub);
  }

  async getSubscriptionByRazorpayId(razorpaySubscriptionId: string): Promise<Subscription | undefined> {
    for (const sub of this.subs.values()) {
      if (sub.razorpaySubscriptionId === razorpaySubscriptionId) return sub;
    }
    return undefined;
  }

  async recordPayment(payment: Payment): Promise<Payment> {
    this.payments.set(payment.id, payment);
    return payment;
  }

  async getPayment(paymentId: string): Promise<Payment | undefined> {
    return this.payments.get(paymentId);
  }

  async listPayments(userId: string): Promise<Payment[]> {
    const out: Payment[] = [];
    for (const payment of this.payments.values()) {
      if (payment.userId === userId) out.push(payment);
    }
    return out;
  }

  async listDevices(userId: string): Promise<Device[]> {
    const out: Device[] = [];
    for (const d of this.devices.values()) {
      if (d.userId === userId) out.push(d);
    }
    return out;
  }

  async revokeDevice(deviceId: string): Promise<void> {
    this.revoked.add(deviceId);
  }

  async isDeviceRevoked(deviceId: string): Promise<boolean> {
    return this.revoked.has(deviceId);
  }

  async hasProcessedEvent(eventId: string): Promise<boolean> {
    return this.processed.has(eventId);
  }

  async markEventProcessed(eventId: string): Promise<void> {
    this.processed.add(eventId);
  }
}
