import type { FastifyInstance } from 'fastify';

export async function registerHealth(app: FastifyInstance): Promise<void> {
  app.get('/v1/health', async () => ({ ok: true, service: 'monkey-api', version: '0.1.0' }));
}
