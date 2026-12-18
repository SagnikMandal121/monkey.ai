import { describe, it, expect, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';
import { MemoryStore } from './store/memory';
import { Metrics } from './observability/metrics';
import type { ApiConfig } from './config';
import type { Transcriber } from './transcriber';

const baseConfig: ApiConfig = {
  port: 0,
  host: '127.0.0.1',
  jwtSecret: 'test-secret',
  freeMinutes: 60,
  maxAudioBytes: 10_000_000,
  rateLimitWindowMs: 60_000,
  rateLimitMax: 1000,
  tokenTtlSeconds: 3600,
  dataPath: 'test-data/state.json',
  corsOrigins: ['https://allowed.example'],
};

const okTranscriber: Transcriber = async () => ({
  raw: 'r',
  cleaned: 'c',
  usage: { audio_duration_s: 1, provider: 'mock' },
});

let app: FastifyInstance;
afterEach(async () => {
  if (app) await app.close();
});

function wav(size = 44): Buffer {
  const b = Buffer.alloc(size);
  b.write('RIFF', 0, 'ascii');
  b.write('WAVE', 8, 'ascii');
  return b;
}

function multipart(buf: Buffer, fields: Record<string, string> = {}) {
  const boundary = '----monkeyboundary123';
  const chunks: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`)
    );
  }
  chunks.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.wav"\r\nContent-Type: audio/wav\r\n\r\n`
    )
  );
  chunks.push(buf);
  chunks.push(Buffer.from('\r\n'));
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    payload: Buffer.concat(chunks),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
}

describe('observability', () => {
  it('exposes detailed health and a request id header', async () => {
    app = await buildApp({ store: new MemoryStore(), transcriber: okTranscriber, config: baseConfig });
    const res = await app.inject({ method: 'GET', url: '/v1/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.service).toBe('monkey-api');
    expect(body.storage).toBe('memory');
    expect(body.provider).toBeTruthy();
    expect(typeof body.billingConfigured).toBe('boolean');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('echoes x-request-id and puts it in error payloads', async () => {
    app = await buildApp({ store: new MemoryStore(), transcriber: okTranscriber, config: baseConfig });
    const h = await app.inject({
      method: 'GET',
      url: '/v1/health',
      headers: { 'x-request-id': 'req-abc' },
    });
    expect(h.headers['x-request-id']).toBe('req-abc');

    const e = await app.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { 'x-request-id': 'req-xyz' },
    });
    expect(e.statusCode).toBe(401);
    expect(e.json().error.requestId).toBe('req-xyz');
  });

  it('records request counts and serves /v1/metrics', async () => {
    const metrics = new Metrics();
    app = await buildApp({
      store: new MemoryStore(),
      transcriber: okTranscriber,
      config: baseConfig,
      metrics,
    });
    await app.inject({ method: 'GET', url: '/v1/health' });
    await app.inject({ method: 'GET', url: '/v1/me' }); // 401
    const res = await app.inject({ method: 'GET', url: '/v1/metrics' });
    expect(res.statusCode).toBe(200);
    const m = res.json();
    expect(m.requests).toBeGreaterThanOrEqual(2);
    expect(m.unauthorized).toBe(1);
    expect(m.latencyMs.count).toBeGreaterThanOrEqual(2);
    expect(m.latencyMs.p50).not.toBeNull();
  });

  it('counts provider failures and errors', async () => {
    const metrics = new Metrics();
    const failing: Transcriber = async () => {
      throw new Error('provider down');
    };
    app = await buildApp({
      store: new MemoryStore(),
      transcriber: failing,
      config: baseConfig,
      metrics,
    });
    const auth = await app.inject({
      method: 'POST',
      url: '/v1/auth/device',
      payload: { email: 'a@b.com' },
    });
    const token = auth.json().token;
    const mp = multipart(wav(), { mode: 'english' });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/transcribe',
      payload: mp.payload,
      headers: { ...mp.headers, authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(500);

    const m = (await app.inject({ method: 'GET', url: '/v1/metrics' })).json();
    expect(m.providerFailures).toBe(1);
    expect(m.errors).toBeGreaterThanOrEqual(1);
  });

  it('honours the CORS allowlist', async () => {
    app = await buildApp({ store: new MemoryStore(), transcriber: okTranscriber, config: baseConfig });
    const allowed = await app.inject({
      method: 'GET',
      url: '/v1/health',
      headers: { origin: 'https://allowed.example' },
    });
    expect(allowed.headers['access-control-allow-origin']).toBe('https://allowed.example');

    const denied = await app.inject({
      method: 'GET',
      url: '/v1/health',
      headers: { origin: 'https://evil.example' },
    });
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();

    const preflight = await app.inject({
      method: 'OPTIONS',
      url: '/v1/health',
      headers: { origin: 'https://allowed.example' },
    });
    expect(preflight.statusCode).toBe(204);
  });
});
