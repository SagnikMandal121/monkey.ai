import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import { getApiConfig, getBillingEnv, type ApiConfig } from './config';
import { registerErrorHandler } from './errors';
import { FileStore } from './store/file';
import { PrismaStore } from './store/postgres';
import type { Store } from './store/types';
import { coreTranscriber, type Transcriber } from './transcriber';
import { RazorpayBilling, type BillingService } from './billing/razorpay';
import { Metrics } from './observability/metrics';
import { logEvent } from './observability/logger';
import { registerCors } from './cors';
import { registerHealth } from './routes/health';
import { registerAuth } from './routes/auth';
import { registerAccount } from './routes/account';
import { registerTranscribe } from './routes/transcribe';
import { registerBilling } from './routes/billing';
import { registerPortal } from './routes/portal';
import { registerMetrics } from './routes/metrics';

export interface AppOptions {
  store?: Store;
  transcriber?: Transcriber;
  config?: ApiConfig;
  billing?: BillingService;
  metrics?: Metrics;
}

function createStore(config: ApiConfig): Store {
  const backend = config.storeBackend ?? (config.databaseUrl ? 'postgres' : 'file');
  if (backend === 'postgres') {
    if (!config.databaseUrl) {
      throw new Error('storeBackend=postgres requires DATABASE_URL.');
    }
    return new PrismaStore();
  }
  return new FileStore(config.dataPath);
}

export async function buildApp(opts: AppOptions = {}): Promise<FastifyInstance> {
  const config = opts.config ?? getApiConfig();
  const store = opts.store ?? createStore(config);
  const transcriber = opts.transcriber ?? coreTranscriber;
  const billing = opts.billing ?? new RazorpayBilling(config.billing ?? getBillingEnv());
  const metrics = opts.metrics ?? new Metrics();

  const app = Fastify({ logger: false, bodyLimit: 1_000_000 });
  app.addHook('onClose', async () => {
    await store.close?.();
  });

  // Request id + latency capture.
  app.addHook('onRequest', async (req, reply) => {
    const incoming = req.headers['x-request-id'];
    const id =
      typeof incoming === 'string' && incoming.trim()
        ? incoming.trim().slice(0, 120)
        : randomUUID();
    (req as any).requestId = id;
    (req as any).startedAtNs = process.hrtime.bigint();
    reply.header('x-request-id', id);
  });

  app.addHook('onResponse', async (req, reply) => {
    const started = (req as any).startedAtNs as bigint | undefined;
    const latencyMs = started ? Number(process.hrtime.bigint() - started) / 1e6 : 0;
    metrics.recordRequest(reply.statusCode, latencyMs);
    logEvent('request', {
      requestId: (req as any).requestId,
      method: req.method,
      url: req.url,
      status: reply.statusCode,
      latencyMs: Number(latencyMs.toFixed(1)),
    });
  });

  registerCors(app, config);

  // Capture the raw JSON body so webhook signatures can be verified byte-for-byte.
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    (req as any).rawBody = body;
    if (!body || (body as string).trim() === '') {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(body as string));
    } catch (err) {
      done(err as Error, undefined);
    }
  });

  await app.register(multipart, {
    limits: {
      fileSize: config.maxAudioBytes,
      files: 1,
      fields: 10,
      fieldSize: 8192,
      parts: 20,
    },
  });
  registerErrorHandler(app);

  const deps = { store, transcriber, config, billing, metrics };
  await registerHealth(app, deps);
  await registerAuth(app, deps);
  await registerAccount(app, deps);
  await registerTranscribe(app, deps);
  await registerBilling(app, deps);
  await registerPortal(app, deps);
  await registerMetrics(app, deps);

  return app;
}
