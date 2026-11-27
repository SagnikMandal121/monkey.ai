import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { signToken } from '../auth/token';
import type { Deps } from './deps';

const DeviceLogin = z.object({
  email: z.string().email(),
  name: z.string().max(64).optional(),
});

export async function registerAuth(app: FastifyInstance, deps: Deps): Promise<void> {
  const { store, config } = deps;

  // P2: simple device-token issuance for an email. Magic-link/Google lands in P4.
  app.post('/v1/auth/device', async (req) => {
    const body = DeviceLogin.parse(req.body);
    const user = await store.upsertUserByEmail(body.email);
    const device = await store.createDevice(user.id, body.name || 'device');
    const token = signToken({ sub: user.id, dev: device.id }, config.jwtSecret, config.tokenTtlSeconds);
    return {
      token,
      user: { id: user.id, email: user.email },
      device: { id: device.id, name: device.name },
    };
  });
}
