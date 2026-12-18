import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Device, Payment, Store, Subscription, UsageEvent, User } from './types';

interface State {
  users: User[];
  devices: Device[];
  usage: UsageEvent[];
  subscriptions: Subscription[];
  payments: Payment[];
  // Reserved for later phases (revocation, webhook idempotency).
  revokedDevices: string[];
  processedEvents: string[];
}

function emptyState(): State {
  return {
    users: [],
    devices: [],
    usage: [],
    subscriptions: [],
    payments: [],
    revokedDevices: [],
    processedEvents: [],
  };
}

function toDate(v: unknown): Date {
  return v instanceof Date ? v : new Date(String(v));
}

function fromSerialized(raw: any): State {
  const s = emptyState();
  if (!raw || typeof raw !== 'object') return s;

  if (Array.isArray(raw.users)) {
    s.users = raw.users.map((u: any) => ({
      id: String(u.id),
      email: String(u.email),
      createdAt: toDate(u.createdAt),
    }));
  }
  if (Array.isArray(raw.devices)) {
    s.devices = raw.devices.map((d: any) => ({
      id: String(d.id),
      userId: String(d.userId),
      name: String(d.name ?? 'device'),
      createdAt: toDate(d.createdAt),
    }));
  }
  if (Array.isArray(raw.usage)) {
    s.usage = raw.usage.map((e: any) => ({
      id: String(e.id),
      userId: String(e.userId),
      seconds: Number(e.seconds) || 0,
      provider: String(e.provider ?? 'unknown'),
      createdAt: toDate(e.createdAt),
    }));
  }
  if (Array.isArray(raw.subscriptions)) {
    s.subscriptions = raw.subscriptions.map((x: any) => {
      const sub: Subscription = {
        userId: String(x.userId),
        plan: (x.plan === 'pro' ? 'pro' : 'free') as Subscription['plan'],
        status: (x.status === 'past_due' || x.status === 'canceled' ? x.status : 'active') as Subscription['status'],
        minutesIncluded: Number(x.minutesIncluded) || 0,
        currentPeriodStart: toDate(x.currentPeriodStart),
        currentPeriodEnd: toDate(x.currentPeriodEnd),
      };
      if (typeof x.razorpaySubscriptionId === 'string' && x.razorpaySubscriptionId) {
        sub.razorpaySubscriptionId = x.razorpaySubscriptionId;
      }
      return sub;
    });
  }
  if (Array.isArray(raw.payments)) {
    s.payments = raw.payments.map((p: any) => ({
      id: String(p.id),
      userId: String(p.userId),
      amountPaise: Number(p.amountPaise) || 0,
      currency: String(p.currency ?? 'INR'),
      status: String(p.status ?? 'captured'),
      createdAt: toDate(p.createdAt),
    }));
  }
  if (Array.isArray(raw.revokedDevices)) s.revokedDevices = raw.revokedDevices.map(String);
  if (Array.isArray(raw.processedEvents)) s.processedEvents = raw.processedEvents.map(String);
  return s;
}

function toSerializable(state: State) {
  return {
    version: 1,
    users: state.users.map((u) => ({ ...u, createdAt: u.createdAt.toISOString() })),
    devices: state.devices.map((d) => ({ ...d, createdAt: d.createdAt.toISOString() })),
    usage: state.usage.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
    subscriptions: state.subscriptions.map((s) => ({
      ...s,
      currentPeriodStart: s.currentPeriodStart.toISOString(),
      currentPeriodEnd: s.currentPeriodEnd.toISOString(),
    })),
    payments: state.payments.map((p) => ({ ...p, createdAt: p.createdAt.toISOString() })),
    revokedDevices: state.revokedDevices,
    processedEvents: state.processedEvents,
  };
}

/**
 * Persistent JSON-file store. State survives API restarts.
 * Writes are atomic (temp file + rename); a corrupt file is moved aside and
 * replaced with an empty state rather than crashing the service.
 */
export class FileStore implements Store {
  readonly kind = 'file';
  private state: State;
  private readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = path.resolve(filePath);
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    this.state = this.read();
  }

  private read(): State {
    if (!fs.existsSync(this.filePath)) return emptyState();
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      return fromSerialized(raw);
    } catch {
      const backup = `${this.filePath}.corrupt-${Date.now()}`;
      try {
        fs.renameSync(this.filePath, backup);
      } catch {
        /* ignore */
      }
      // eslint-disable-next-line no-console
      console.warn(`[FileStore] state file was corrupt; moved to ${backup} and starting empty.`);
      return emptyState();
    }
  }

  private persist(): void {
    const tmp = `${this.filePath}.tmp-${process.pid}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2)}`;
    fs.writeFileSync(tmp, JSON.stringify(toSerializable(this.state), null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  async upsertUserByEmail(email: string): Promise<User> {
    const existing = this.state.users.find((u) => u.email === email);
    if (existing) return existing;
    const user: User = { id: randomUUID(), email, createdAt: new Date() };
    this.state.users.push(user);
    this.persist();
    return user;
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.state.users.find((u) => u.id === id);
  }

  async createDevice(userId: string, name: string): Promise<Device> {
    const device: Device = { id: randomUUID(), userId, name, createdAt: new Date() };
    this.state.devices.push(device);
    this.persist();
    return device;
  }

  async getDevice(id: string): Promise<Device | undefined> {
    return this.state.devices.find((d) => d.id === id);
  }

  async recordUsage(userId: string, seconds: number, provider: string): Promise<UsageEvent> {
    const event: UsageEvent = {
      id: randomUUID(),
      userId,
      seconds,
      provider,
      createdAt: new Date(),
    };
    this.state.usage.push(event);
    this.persist();
    return event;
  }

  async sumUsageSecondsSince(userId: string, since: Date): Promise<number> {
    let total = 0;
    const cutoff = since.getTime();
    for (const e of this.state.usage) {
      if (e.userId === userId && e.createdAt.getTime() >= cutoff) total += e.seconds;
    }
    return total;
  }

  async getSubscription(userId: string): Promise<Subscription | undefined> {
    return this.state.subscriptions.find((s) => s.userId === userId);
  }

  async setSubscription(sub: Subscription): Promise<void> {
    const idx = this.state.subscriptions.findIndex((s) => s.userId === sub.userId);
    if (idx === -1) this.state.subscriptions.push(sub);
    else this.state.subscriptions[idx] = sub;
    this.persist();
  }

  async getSubscriptionByRazorpayId(razorpaySubscriptionId: string): Promise<Subscription | undefined> {
    return this.state.subscriptions.find((s) => s.razorpaySubscriptionId === razorpaySubscriptionId);
  }

  async recordPayment(payment: Payment): Promise<Payment> {
    const idx = this.state.payments.findIndex((p) => p.id === payment.id);
    if (idx === -1) this.state.payments.push(payment);
    else this.state.payments[idx] = payment;
    this.persist();
    return payment;
  }

  async getPayment(paymentId: string): Promise<Payment | undefined> {
    return this.state.payments.find((p) => p.id === paymentId);
  }

  async listPayments(userId: string): Promise<Payment[]> {
    return this.state.payments.filter((p) => p.userId === userId);
  }

  async listDevices(userId: string): Promise<Device[]> {
    return this.state.devices.filter((d) => d.userId === userId);
  }

  async revokeDevice(deviceId: string): Promise<void> {
    if (!this.state.revokedDevices.includes(deviceId)) {
      this.state.revokedDevices.push(deviceId);
      this.persist();
    }
  }

  async isDeviceRevoked(deviceId: string): Promise<boolean> {
    return this.state.revokedDevices.includes(deviceId);
  }

  async hasProcessedEvent(eventId: string): Promise<boolean> {
    return this.state.processedEvents.includes(eventId);
  }

  async markEventProcessed(eventId: string): Promise<void> {
    if (!this.state.processedEvents.includes(eventId)) {
      this.state.processedEvents.push(eventId);
      this.persist();
    }
  }
}
