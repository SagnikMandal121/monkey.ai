import { PrismaClient } from '@prisma/client';
import type { Device, Payment, Store, Subscription, UsageEvent, User } from './types';

type SubscriptionRow = {
  userId: string;
  plan: string;
  status: string;
  minutesIncluded: number;
  razorpaySubscriptionId?: string | null;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
};

function toSubscription(row: SubscriptionRow): Subscription {
  const sub: Subscription = {
    userId: row.userId,
    plan: row.plan === 'pro' ? 'pro' : 'free',
    status:
      row.status === 'past_due' || row.status === 'canceled' ? row.status : 'active',
    minutesIncluded: row.minutesIncluded,
    currentPeriodStart: row.currentPeriodStart,
    currentPeriodEnd: row.currentPeriodEnd,
  };
  if (row.razorpaySubscriptionId) sub.razorpaySubscriptionId = row.razorpaySubscriptionId;
  return sub;
}

/** Production Postgres-backed store (Prisma). Mirrors FileStore/MemoryStore semantics. */
export class PrismaStore implements Store {
  readonly kind = 'postgres';
  private readonly prisma: PrismaClient;
  private readonly ownsClient: boolean;

  constructor(prisma?: PrismaClient) {
    this.prisma = prisma ?? new PrismaClient();
    this.ownsClient = !prisma;
  }

  async close(): Promise<void> {
    if (this.ownsClient) await this.prisma.$disconnect();
  }

  async upsertUserByEmail(email: string): Promise<User> {
    return this.prisma.user.upsert({
      where: { email },
      update: {},
      create: { email },
    });
  }

  async getUser(id: string): Promise<User | undefined> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row ?? undefined;
  }

  async createDevice(userId: string, name: string): Promise<Device> {
    return this.prisma.device.create({ data: { userId, name } });
  }

  async getDevice(id: string): Promise<Device | undefined> {
    const row = await this.prisma.device.findUnique({ where: { id } });
    return row ?? undefined;
  }

  async recordUsage(userId: string, seconds: number, provider: string): Promise<UsageEvent> {
    return this.prisma.usageEvent.create({ data: { userId, seconds, provider } });
  }

  async sumUsageSecondsSince(userId: string, since: Date): Promise<number> {
    const agg = await this.prisma.usageEvent.aggregate({
      where: { userId, createdAt: { gte: since } },
      _sum: { seconds: true },
    });
    return agg._sum.seconds ?? 0;
  }

  async getSubscription(userId: string): Promise<Subscription | undefined> {
    const row = await this.prisma.subscription.findUnique({ where: { userId } });
    return row ? toSubscription(row) : undefined;
  }

  async setSubscription(sub: Subscription): Promise<void> {
    const fields = {
      plan: sub.plan,
      status: sub.status,
      minutesIncluded: sub.minutesIncluded,
      razorpaySubscriptionId: sub.razorpaySubscriptionId ?? null,
      currentPeriodStart: sub.currentPeriodStart,
      currentPeriodEnd: sub.currentPeriodEnd,
    };
    await this.prisma.subscription.upsert({
      where: { userId: sub.userId },
      update: fields,
      create: { userId: sub.userId, ...fields },
    });
  }

  async getSubscriptionByRazorpayId(razorpaySubscriptionId: string): Promise<Subscription | undefined> {
    const row = await this.prisma.subscription.findUnique({ where: { razorpaySubscriptionId } });
    return row ? toSubscription(row) : undefined;
  }

  async recordPayment(payment: Payment): Promise<Payment> {
    const fields = {
      userId: payment.userId,
      amountPaise: payment.amountPaise,
      currency: payment.currency,
      status: payment.status,
      createdAt: payment.createdAt,
    };
    return this.prisma.payment.upsert({
      where: { id: payment.id },
      update: fields,
      create: { id: payment.id, ...fields },
    });
  }

  async getPayment(paymentId: string): Promise<Payment | undefined> {
    const row = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    return row ?? undefined;
  }

  async listPayments(userId: string): Promise<Payment[]> {
    return this.prisma.payment.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
  }

  async listDevices(userId: string): Promise<Device[]> {
    return this.prisma.device.findMany({ where: { userId } });
  }

  async revokeDevice(deviceId: string): Promise<void> {
    await this.prisma.revokedDevice.upsert({
      where: { deviceId },
      update: {},
      create: { deviceId },
    });
  }

  async isDeviceRevoked(deviceId: string): Promise<boolean> {
    const row = await this.prisma.revokedDevice.findUnique({ where: { deviceId } });
    return row !== null;
  }

  async hasProcessedEvent(eventId: string): Promise<boolean> {
    const row = await this.prisma.processedEvent.findUnique({ where: { eventId } });
    return row !== null;
  }

  async markEventProcessed(eventId: string): Promise<void> {
    await this.prisma.processedEvent.upsert({
      where: { eventId },
      update: {},
      create: { eventId },
    });
  }
}
