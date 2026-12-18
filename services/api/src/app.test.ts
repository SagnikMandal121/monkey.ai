import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';
import { MemoryStore } from './store/memory';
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
};

const fakeTranscriber: Transcriber = async () => ({
  raw: 'um raw transcript',
  cleaned: 'Cleaned transcript.',
  usage: { audio_duration_s: 2, provider: 'mock' },
});

function wav(size = 44): Buffer {
  const b = Buffer.alloc(size);
  b.write('RIFF', 0, 'ascii');
  b.write('WAVE', 8, 'ascii');
  return b;
}

function multipart(
  filename: string | null,
  fileBuf: Buffer,
  fields: Record<string, string> = {}
): { payload: Buffer; headers: Record<string, string> } {
  const boundary = '----monkeyboundary123';
  const chunks: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  if (filename) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: audio/wav\r\n\r\n`
      )
    );
    chunks.push(fileBuf);
    chunks.push(Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    payload: Buffer.concat(chunks),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
}

async function authToken(app: FastifyInstance): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/v1/auth/device',
    payload: { email: 'a@b.com', name: 'test' },
  });
  expect(res.statusCode).toBe(200);
  return res.json().token;
}

let app: FastifyInstance;

afterEach(async () => {
  if (app) await app.close();
});

describe('api', () => {
  beforeEach(async () => {
    app = await buildApp({
      store: new MemoryStore(),
      transcriber: fakeTranscriber,
      config: baseConfig,
    });
  });

  it('health', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(true);
  });

  it('issues a device token and returns /v1/me', async () => {
    const token = await authToken(app);
    const res = await app.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.user.email).toBe('a@b.com');
    expect(body.entitlement.plan).toBe('free');
  });

  it('rejects transcribe without a token', async () => {
    const { payload, headers } = multipart('a.wav', Buffer.from('data'));
    const res = await app.inject({
      method: 'POST',
      url: '/v1/transcribe',
      payload,
      headers,
    });
    expect(res.statusCode).toBe(401);
  });

  it('transcribes and meters usage', async () => {
    const token = await authToken(app);
    const { payload, headers } = multipart('a.wav', wav(), { mode: 'english' });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/transcribe',
      payload,
      headers: { ...headers, authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.cleaned).toBe('Cleaned transcript.');
    expect(body.usage.seconds).toBe(2);

    const usage = await app.inject({
      method: 'GET',
      url: '/v1/usage',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(usage.json().secondsUsed).toBe(2);
  });

  it('returns 400 when the file part is missing', async () => {
    const token = await authToken(app);
    const { payload, headers } = multipart(null, Buffer.alloc(0), { mode: 'english' });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/transcribe',
      payload,
      headers: { ...headers, authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('missing_audio');
  });
});

describe('fair-use cap', () => {
  it('blocks once the included minutes are exhausted', async () => {
    const app2 = await buildApp({
      store: new MemoryStore(),
      transcriber: fakeTranscriber,
      config: { ...baseConfig, freeMinutes: 2 / 60 }, // 2 seconds
    });
    const token = await authToken(app2);
    const mk = () => multipart('a.wav', wav());

    const first = await app2.inject({
      method: 'POST',
      url: '/v1/transcribe',
      ...(() => {
        const m = mk();
        return { payload: m.payload, headers: { ...m.headers, authorization: `Bearer ${token}` } };
      })(),
    });
    expect(first.statusCode).toBe(200);

    const m2 = mk();
    const second = await app2.inject({
      method: 'POST',
      url: '/v1/transcribe',
      payload: m2.payload,
      headers: { ...m2.headers, authorization: `Bearer ${token}` },
    });
    expect(second.statusCode).toBe(402);
    expect(second.json().error.code).toBe('quota_exceeded');
    await app2.close();
  });
});
