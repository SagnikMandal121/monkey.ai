import type { FastifyInstance } from 'fastify';
import type { Deps } from './deps';

export async function registerHealth(app: FastifyInstance, deps: Deps): Promise<void> {
  app.get('/v1/health', async () => ({
    ok: true,
    service: 'monkey-api',
    version: '0.1.0',
    env: process.env.NODE_ENV || 'development',
    storage: deps.store.kind ?? 'unknown',
    provider: process.env.ASR_PROVIDER || 'sarvam-dictate',
    billingConfigured: deps.billing.isConfigured(),
  }));
}
