import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';
import { MemoryStore } from './store/memory';
import { FileStore } from './store/file';
import type { ApiConfig } from './config';
import type { Transcriber } from './transcriber';
import type { BillingService } from './billing/razorpay';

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
};

const okTranscriber: Transcriber = async () => ({
  raw: 'r',
  cleaned: 'c',
  usage: { audio_duration_s: 1, provider: 'mock' },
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

let app: FastifyInstance;
afterEach(async () => {
  if (app) await app.close();
});

async function login(a: FastifyInstance, email: string): Promise<string> {
  const res = await a.inject({
    method: 'POST',
    url: '/v1/auth/device',
    payload: { email },
  });
  return res.json().token;
}

async function transcribe(
  a: FastifyInstance,
  token: string,
  buf: Buffer,
  fields: Record<string, string> = {}
) {
  const mp = multipart(buf, fields);
  return a.inject({
    method: 'POST',
    url: '/v1/transcribe',
    payload: mp.payload,
    headers: { ...mp.headers, authorization: `Bearer ${token}` },
  });
}

function makeBilling() {
  const state = { calls: 0 };
  const billing: BillingService = {
    priceInr: 499,
    minutesIncluded: 1000,
    isConfigured: () => true,
    createSubscription: async () => ({ subscriptionId: 'sub_x', shortUrl: 'https://rzp.io/x' }),
    verifyWebhook: () => true,
    applyEvent: async () => {
      state.calls++;
    },
  };
  return { billing, state };
}

describe('input validation', () => {
  it('rejects an invalid mode', async () => {
    app = await buildApp({ store: new MemoryStore(), transcriber: okTranscriber, config: baseConfig });
    const token = await login(app, 'v@test.com');
    const res = await transcribe(app, token, wav(), { mode: 'klingon' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('validation_error');
  });

  it('rejects non-WAV audio', async () => {
    app = await buildApp({ store: new MemoryStore(), transcriber: okTranscriber, config: baseConfig });
    const token = await login(app, 'w@test.com');
    const res = await transcribe(app, token, Buffer.from('not a wav file at all'));
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('invalid_audio');
  });

  it('rejects audio over the size limit with 413', async () => {
    app = await buildApp({
      store: new MemoryStore(),
      transcriber: okTranscriber,
      config: { ...baseConfig, maxAudioBytes: 8 },
    });
    const token = await login(app, 'big@test.com');
    const res = await transcribe(app, token, wav(64));
    expect(res.statusCode).toBe(413);
  });
});

describe('device revocation', () => {
  it('lists devices and blocks a revoked token', async () => {
    app = await buildApp({ store: new MemoryStore(), transcriber: okTranscriber, config: baseConfig });
    const tokenA = await login(app, 'rev@test.com');
    const tokenB = await login(app, 'rev@test.com');

    const list = await app.inject({
      method: 'GET',
      url: '/v1/devices',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(list.statusCode).toBe(200);
    const devices = list.json().devices as any[];
    expect(devices.length).toBe(2);
    const other = devices.find((d) => !d.current);
    expect(other).toBeTruthy();

    const del = await app.inject({
      method: 'DELETE',
      url: `/v1/devices/${other.id}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(del.statusCode).toBe(200);

    const blocked = await app.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(blocked.statusCode).toBe(401);
    expect(blocked.json().error.code).toBe('token_revoked');

    const still = await app.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(still.statusCode).toBe(200);
  });

  it('cannot revoke another user device', async () => {
    app = await buildApp({ store: new MemoryStore(), transcriber: okTranscriber, config: baseConfig });
    const tokenA = await login(app, 'one@test.com');
    const tokenB = await login(app, 'two@test.com');
    const listB = await app.inject({
      method: 'GET',
      url: '/v1/devices',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    const idB = listB.json().devices[0].id;
    const res = await app.inject({
      method: 'DELETE',
      url: `/v1/devices/${idB}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(res.statusCode).toBe(404);
  });
});

describe('webhook protections', () => {
  it('applies the same event only once (idempotent)', async () => {
    const { billing, state } = makeBilling();
    app = await buildApp({
      store: new MemoryStore(),
      transcriber: okTranscriber,
      config: baseConfig,
      billing,
    });
    const event = {
      id: 'evt_1',
      created_at: Math.floor(Date.now() / 1000),
      event: 'subscription.activated',
      payload: {},
    };
    const raw = JSON.stringify(event);
    const headers = { 'content-type': 'application/json', 'x-razorpay-signature': 'sig' };

    const first = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/razorpay',
      headers,
      payload: raw,
    });
    expect(first.statusCode).toBe(200);

    const second = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/razorpay',
      headers,
      payload: raw,
    });
    expect(second.statusCode).toBe(200);
    expect(second.json().duplicate).toBe(true);
    expect(state.calls).toBe(1);
  });

  it('rejects stale events outside the replay window', async () => {
    const { billing } = makeBilling();
    app = await buildApp({
      store: new MemoryStore(),
      transcriber: okTranscriber,
      config: baseConfig,
      billing,
    });
    const event = {
      id: 'evt_old',
      created_at: Math.floor(Date.now() / 1000) - 9999,
      event: 'subscription.activated',
      payload: {},
    };
    const res = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/razorpay',
      headers: { 'content-type': 'application/json', 'x-razorpay-signature': 'sig' },
      payload: JSON.stringify(event),
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('stale_webhook');
  });
});

describe('FileStore security state', () => {
  it('persists device revocation and processed events', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkey-sec-'));
    const file = path.join(dir, 'state.json');
    try {
      const s1 = new FileStore(file);
      const u = await s1.upsertUserByEmail('x@y.com');
      const d = await s1.createDevice(u.id, 'd');
      await s1.revokeDevice(d.id);
      await s1.markEventProcessed('evt_1');
      const s2 = new FileStore(file);
      expect(await s2.isDeviceRevoked(d.id)).toBe(true);
      expect(await s2.hasProcessedEvent('evt_1')).toBe(true);
      expect((await s2.listDevices(u.id)).length).toBe(1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
