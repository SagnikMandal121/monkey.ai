import Fastify, { type FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import { getApiConfig, type ApiConfig } from './config';
import { registerErrorHandler } from './errors';
import { FileStore } from './store/file';
import type { Store } from './store/types';
import { coreTranscriber, type Transcriber } from './transcriber';
import { RazorpayBilling, getBillingEnv, type BillingService } from './billing/razorpay';
import { registerHealth } from './routes/health';
import { registerAuth } from './routes/auth';
import { registerAccount } from './routes/account';
import { registerTranscribe } from './routes/transcribe';
import { registerBilling } from './routes/billing';
import { registerPortal } from './routes/portal';

export interface AppOptions {
  store?: Store;
  transcriber?: Transcriber;
  config?: ApiConfig;
  billing?: BillingService;
}

export async function buildApp(opts: AppOptions = {}): Promise<FastifyInstance> {
  const config = opts.config ?? getApiConfig();
  const store = opts.store ?? new FileStore(config.dataPath);
  const transcriber = opts.transcriber ?? coreTranscriber;
  const billing = opts.billing ?? new RazorpayBilling(getBillingEnv());

  const app = Fastify({ logger: false });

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

  await app.register(multipart, { limits: { fileSize: config.maxAudioBytes, files: 1 } });
  registerErrorHandler(app);

  const deps = { store, transcriber, config, billing };
  await registerHealth(app);
  await registerAuth(app, deps);
  await registerAccount(app, deps);
  await registerTranscribe(app, deps);
  await registerBilling(app, deps);
  await registerPortal(app, deps);

  return app;
}
