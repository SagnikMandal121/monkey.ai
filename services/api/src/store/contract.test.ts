import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { MemoryStore } from './memory';
import { FileStore } from './file';
import { PrismaStore } from './postgres';
import type { Store } from './types';

interface Harness {
  store: Store;
  cleanup?: () => Promise<void>;
}

function storeContract(name: string, make: () => Promise<Harness>): void {
  describe(name, () => {
    let harness: Harness;

    beforeEach(async () => {
      harness = await make();
    });

    afterEach(async () => {
      await harness.cleanup?.();
    });

    it('upserts a user idempotently by email', async () => {
      const a = await harness.store.upsertUserByEmail('idem@contract.test');
      const b = await harness.store.upsertUserByEmail('idem@contract.test');
      expect(a.id).toBe(b.id);
      expect((await harness.store.getUser(a.id))?.email).toBe('idem@contract.test');
    });

    it('creates, gets and lists devices for a user', async () => {
      const user = await harness.store.upsertUserByEmail('devices@contract.test');
      const d1 = await harness.store.createDevice(user.id, 'workstation');
      const d2 = await harness.store.createDevice(user.id, 'laptop');
      expect((await harness.store.getDevice(d1.id))?.name).toBe('workstation');
      const list = await harness.store.listDevices(user.id);
      expect(list.map((d) => d.id).sort()).toEqual([d1.id, d2.id].sort());
    });

    it('records usage and sums seconds since a cutoff', async () => {
      const user = await harness.store.upsertUserByEmail('usage@contract.test');
      await harness.store.recordUsage(user.id, 12.5, 'mock');
      await harness.store.recordUsage(user.id, 7.5, 'mock');
      expect(await harness.store.sumUsageSecondsSince(user.id, new Date(0))).toBe(20);
      expect(await harness.store.sumUsageSecondsSince(user.id, new Date(Date.now() + 60_000))).toBe(0);
    });

    it('round-trips a subscription and looks it up by razorpay id', async () => {
      const user = await harness.store.upsertUserByEmail('sub@contract.test');
      const start = new Date('2026-01-01T00:00:00.000Z');
      const end = new Date('2026-02-01T00:00:00.000Z');
      await harness.store.setSubscription({
        userId: user.id,
        plan: 'pro',
        status: 'active',
        minutesIncluded: 1000,
        razorpaySubscriptionId: `sub_contract_${randomUUID()}`,
        currentPeriodStart: start,
        currentPeriodEnd: end,
      });
      const sub = await harness.store.getSubscription(user.id);
      expect(sub?.plan).toBe('pro');
      expect(sub?.minutesIncluded).toBe(1000);
      expect(sub?.currentPeriodStart).toBeInstanceOf(Date);
      expect(sub?.currentPeriodEnd.toISOString()).toBe(end.toISOString());
      expect(sub?.razorpaySubscriptionId).toMatch(/^sub_contract_/);
      const byRzp = await harness.store.getSubscriptionByRazorpayId(
        sub!.razorpaySubscriptionId!
      );
      expect(byRzp?.userId).toBe(user.id);

      await harness.store.setSubscription({
        userId: user.id,
        plan: 'pro',
        status: 'canceled',
        minutesIncluded: 1000,
        currentPeriodStart: start,
        currentPeriodEnd: end,
      });
      expect((await harness.store.getSubscription(user.id))?.status).toBe('canceled');
    });

    it('records and lists payments idempotently', async () => {
      const user = await harness.store.upsertUserByEmail('payment@contract.test');
      const paymentId = `pay_contract_${randomUUID()}`;
      const payment = {
        id: paymentId,
        userId: user.id,
        amountPaise: 49900,
        currency: 'INR',
        status: 'captured',
        createdAt: new Date('2026-05-01T00:00:00.000Z'),
      };
      await harness.store.recordPayment(payment);
      await harness.store.recordPayment({ ...payment, status: 'captured' });
      expect((await harness.store.getPayment(paymentId))?.amountPaise).toBe(49900);
      const list = await harness.store.listPayments(user.id);
      expect(list.filter((p) => p.id === paymentId)).toHaveLength(1);
      expect(list[0].createdAt).toBeInstanceOf(Date);
    });

    it('revokes a device idempotently', async () => {
      const deviceId = `contract-device-${randomUUID()}`;
      expect(await harness.store.isDeviceRevoked(deviceId)).toBe(false);
      await harness.store.revokeDevice(deviceId);
      await harness.store.revokeDevice(deviceId);
      expect(await harness.store.isDeviceRevoked(deviceId)).toBe(true);
    });

    it('tracks processed events idempotently', async () => {
      const eventId = `contract-event-${randomUUID()}`;
      expect(await harness.store.hasProcessedEvent(eventId)).toBe(false);
      await harness.store.markEventProcessed(eventId);
      await harness.store.markEventProcessed(eventId);
      expect(await harness.store.hasProcessedEvent(eventId)).toBe(true);
    });
  });
}

storeContract('MemoryStore', async () => ({ store: new MemoryStore() }));

storeContract('FileStore', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkey-store-contract-'));
  const store = new FileStore(path.join(dir, 'state.json'));
  return {
    store,
    cleanup: async () => {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
});

const testDbUrl = process.env.TEST_DATABASE_URL;
if (testDbUrl) {
  storeContract('PrismaStore (TEST_DATABASE_URL)', async () => {
    const { PrismaClient } = await import('@prisma/client');
    const client = new PrismaClient({ datasources: { db: { url: testDbUrl } } });
    const store = new PrismaStore(client);
    return {
      store,
      cleanup: async () => {
        await client.user.deleteMany({ where: { email: { endsWith: '@contract.test' } } });
        await client.revokedDevice.deleteMany({});
        await client.processedEvent.deleteMany({});
        await client.$disconnect();
      },
    };
  });
}
