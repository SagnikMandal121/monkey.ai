import type { FastifyRequest } from 'fastify';
import { verifyToken } from './token';
import { unauthorized } from '../errors';
import type { ApiConfig } from '../config';
import type { Store } from '../store/types';

/** Fastify preHandler that authenticates a device bearer token. */
export function authenticate(store: Store, config: ApiConfig) {
  return async (req: FastifyRequest): Promise<void> => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw unauthorized('missing_token', 'Provide a Bearer device token.');
    }
    const token = header.slice('Bearer '.length).trim();
    let payload;
    try {
      payload = verifyToken(token, config.jwtSecret);
    } catch (err) {
      throw unauthorized('invalid_token', `Invalid or expired token: ${(err as Error).message}`);
    }
    const device = payload.dev ? await store.getDevice(payload.dev) : undefined;
    if (!device || device.userId !== payload.sub) {
      throw unauthorized('invalid_token', 'Unknown device.');
    }
    if (await store.isDeviceRevoked(device.id)) {
      throw unauthorized('token_revoked', 'This device has been signed out.');
    }
    req.auth = { userId: payload.sub, deviceId: device.id };
  };
}
