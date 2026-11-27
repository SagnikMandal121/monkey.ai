import type { FastifyInstance } from 'fastify';
import { authenticate } from '../auth/middleware';
import { unauthorized } from '../errors';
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
}
