import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FileStore } from './file';
import { buildApp } from '../app';
import type { ApiConfig } from '../config';
import type { Transcriber } from '../transcriber';

let dir: string;
let file: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkey-filestore-'));
  file = path.join(dir, 'state.json');
});

afterEach(() => {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
});

describe('FileStore', () => {
  it('persists users, devices, usage and subscriptions across instances', async () => {
    const s1 = new FileStore(file);
    const user = await s1.upsertUserByEmail('a@b.com');
    const device = await s1.createDevice(user.id, 'desktop');
    await s1.recordUsage(user.id, 12.5, 'mock');
    await s1.setSubscription({
      userId: user.id,
      plan: 'pro',
      status: 'active',
      minutesIncluded: 1000,
      currentPeriodStart: new Date('2026-01-01T00:00:00Z'),
      currentPeriodEnd: new Date('2026-02-01T00:00:00Z'),
    });

    const s2 = new FileStore(file);
    expect((await s2.getUser(user.id))?.email).toBe('a@b.com');
    expect((await s2.getDevice(device.id))?.name).toBe('desktop');
    expect(await s2.sumUsageSecondsSince(user.id, new Date(0))).toBe(12.5);
    const sub = await s2.getSubscription(user.id);
    expect(sub?.plan).toBe('pro');
    expect(sub?.currentPeriodStart).toBeInstanceOf(Date);
    expect(sub?.currentPeriodStart.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('upsertUserByEmail is idempotent by email', async () => {
    const s = new FileStore(file);
    const a = await s.upsertUserByEmail('x@y.com');
    const b = await s.upsertUserByEmail('x@y.com');
    expect(a.id).toBe(b.id);
  });

  it('writes atomically (no temp files left behind)', async () => {
    const s = new FileStore(file);
    await s.upsertUserByEmail('a@b.com');
    const files = fs.readdirSync(dir);
    expect(files.filter((f) => f.includes('.tmp-'))).toHaveLength(0);
    expect(files).toContain('state.json');
  });

  it('recovers from a corrupt state file without throwing', async () => {
    fs.writeFileSync(file, '{ not valid json', 'utf8');
    const s = new FileStore(file);
    expect(await s.getUser('missing')).toBeUndefined();
    const backups = fs.readdirSync(dir).filter((f) => f.startsWith('state.json.corrupt-'));
    expect(backups.length).toBe(1);
  });

  it('keeps an existing device token valid across an app restart', async () => {
    const config: ApiConfig = {
      port: 0,
      host: '127.0.0.1',
      jwtSecret: 'test-secret',
      freeMinutes: 60,
      maxAudioBytes: 10_000_000,
      rateLimitWindowMs: 60_000,
      rateLimitMax: 1000,
      tokenTtlSeconds: 3600,
      dataPath: file,
    };
    const fakeTranscriber: Transcriber = async () => ({
      raw: 'r',
      cleaned: 'c',
      usage: { audio_duration_s: 1, provider: 'mock' },
    });

    const app1 = await buildApp({ store: new FileStore(file), transcriber: fakeTranscriber, config });
    const auth = await app1.inject({
      method: 'POST',
      url: '/v1/auth/device',
      payload: { email: 'restart@test.com' },
    });
    const token = auth.json().token;
    await app1.close();

    const app2 = await buildApp({ store: new FileStore(file), transcriber: fakeTranscriber, config });
    const me = await app2.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().user.email).toBe('restart@test.com');
    await app2.close();
  });
});
