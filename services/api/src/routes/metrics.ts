import type { FastifyInstance } from 'fastify';
import type { Deps } from './deps';

export async function registerMetrics(app: FastifyInstance, deps: Deps): Promise<void> {
  app.get('/v1/metrics', async () => ({
    ...deps.metrics.snapshot(),
    uptimeSeconds: Math.round(process.uptime()),
  }));
}
