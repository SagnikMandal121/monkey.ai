import type { FastifyInstance } from 'fastify';
import { authenticate } from '../auth/middleware';
import { ApiError, unauthorized } from '../errors';
import type { Deps } from './deps';

function startOfMonth(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

export async function registerAccount(app: FastifyInstance, deps: Deps): Promise<void> {
  const { store, config } = deps;
  const preHandler = authenticate(store, config);

  app.get('/v1/me', { preHandler }, async (req) => {
    const auth = req.auth!;
    const user = await store.getUser(auth.userId);
    if (!user) throw unauthorized();
    const device = await store.getDevice(auth.deviceId);
    const sub = await store.getSubscription(auth.userId);
    const minutesIncluded = sub?.minutesIncluded ?? config.freeMinutes;
    const periodStart = sub?.currentPeriodStart ?? startOfMonth();
    const usedSeconds = await store.sumUsageSecondsSince(auth.userId, periodStart);
    const usedMinutes = usedSeconds / 60;
    return {
      user: { id: user.id, email: user.email },
      device: device ? { id: device.id, name: device.name } : null,
      entitlement: {
        plan: sub?.plan ?? 'free',
        status: sub?.status ?? 'active',
        minutesIncluded,
        minutesUsed: Number(usedMinutes.toFixed(2)),
        minutesRemaining: Number(Math.max(0, minutesIncluded - usedMinutes).toFixed(2)),
        periodStart,
      },
    };
  });

  app.get('/v1/usage', { preHandler }, async (req) => {
    const auth = req.auth!;
    const sub = await store.getSubscription(auth.userId);
    const minutesIncluded = sub?.minutesIncluded ?? config.freeMinutes;
    const periodStart = sub?.currentPeriodStart ?? startOfMonth();
    const usedSeconds = await store.sumUsageSecondsSince(auth.userId, periodStart);
    return {
      periodStart,
      minutesUsed: Number((usedSeconds / 60).toFixed(2)),
      minutesIncluded,
      secondsUsed: usedSeconds,
    };
  });

  app.get('/v1/devices', { preHandler }, async (req) => {
    const auth = req.auth!;
    const devices = await store.listDevices(auth.userId);
    const out = [];
    for (const d of devices) {
      out.push({
        id: d.id,
        name: d.name,
        createdAt: d.createdAt,
        current: d.id === auth.deviceId,
        revoked: await store.isDeviceRevoked(d.id),
      });
    }
    return { devices: out };
  });

  app.delete('/v1/devices/:id', { preHandler }, async (req) => {
    const auth = req.auth!;
    const id = (req.params as { id: string }).id;
    const device = await store.getDevice(id);
    if (!device || device.userId !== auth.userId) {
      throw new ApiError(404, 'device_not_found', 'Device not found.');
    }
    await store.revokeDevice(id);
    return { revoked: true, id };
  });
}
