import type { FastifyInstance } from 'fastify';
import type { ApiConfig } from './config';

/**
 * Minimal CORS allowlist middleware (no dependency).
 * Allowed origins come from CORS_ORIGINS (comma-separated) or "*" for any.
 */
export function registerCors(app: FastifyInstance, config: ApiConfig): void {
  const allowed = config.corsOrigins ?? [];

  app.addHook('onRequest', async (req, reply) => {
    const origin = req.headers.origin;
    if (!origin) return;
    const isAllowed = allowed.includes('*') || allowed.includes(origin);
    if (!isAllowed) return;

    reply.header('access-control-allow-origin', origin);
    reply.header('vary', 'Origin');
    reply.header('access-control-allow-headers', 'authorization, content-type, x-request-id');
    reply.header('access-control-allow-methods', 'GET, POST, DELETE, OPTIONS');

    if (req.method === 'OPTIONS') {
      reply.code(204).send();
    }
  });
}
