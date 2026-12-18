import { describe, it, expect, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';
import { MemoryStore } from './store/memory';
import { RazorpayBilling } from './billing/razorpay';
import type { ApiConfig } from './config';
import type { Transcriber } from './transcriber';

const config: ApiConfig = {
  port: 0,
  host: '127.0.0.1',
  jwtSecret: 'test-secret',
  freeMinutes: 60,
  maxAudioBytes: 10_000_000,
  rateLimitWindowMs: 60_000,
  rateLimitMax: 1000,
  tokenTtlSeconds: 3600,
  dataPath: 'test-data/state.json',
};

const fakeTranscriber: Transcriber = async () => ({ raw: 'r', cleaned: 'c', usage: { seconds: 1 } });

const billingEnv = {
  keyId: 'rzp_test',
  keySecret: 'secret',
  webhookSecret: 'whsec',
  planId: 'plan_x',
  priceInr: 499,
  minutesIncluded: 1000,
};

let app: FastifyInstance;
afterEach(async () => {
  if (app) await app.close();
});

describe('web portal', () => {
  it('serves the landing page with product, pricing and links', async () => {
    app = await buildApp({
      store: new MemoryStore(),
      transcriber: fakeTranscriber,
      config,
      billing: new RazorpayBilling(billingEnv),
    });
    const res = await app.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('monkey.ai');
    expect(res.body).toContain('499');
    expect(res.body).toContain('1000');
    expect(res.body).toContain('/billing');
    expect(res.body).toContain('/download');
    expect(res.body).toContain('monkeyai://');
  });

  it('redirects /download to the releases URL', async () => {
    const prev = process.env.RELEASES_URL;
    process.env.RELEASES_URL = 'https://example.com/releases';
    try {
      app = await buildApp({
        store: new MemoryStore(),
        transcriber: fakeTranscriber,
        config,
        billing: new RazorpayBilling(billingEnv),
      });
      const res = await app.inject({ method: 'GET', url: '/download' });
      expect(res.statusCode).toBe(302);
      expect(res.headers.location).toBe('https://example.com/releases');
    } finally {
      if (prev === undefined) delete process.env.RELEASES_URL;
      else process.env.RELEASES_URL = prev;
    }
  });
});
