import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ApiClient } from './api';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ApiClient', () => {
  it('logs in and returns a token', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ token: 'tok', user: { id: 'u', email: 'a@b.com' }, device: { id: 'd', name: 'desktop' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
    );
    const client = new ApiClient('http://api.test/');
    const res = await client.login('a@b.com');
    expect(res.token).toBe('tok');
    expect(res.user.email).toBe('a@b.com');
  });

  it('sends the bearer token and parses a transcribe response', async () => {
    let captured: any;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: any) => {
        captured = init;
        return new Response(JSON.stringify({ raw: 'raw', cleaned: 'clean', usage: { seconds: 1.5 } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      })
    );
    const tmp = path.join(os.tmpdir(), `monkey-api-${Date.now()}.wav`);
    fs.writeFileSync(tmp, Buffer.from('fake'));
    try {
      const client = new ApiClient('http://api.test', 'secret-token');
      const res = await client.transcribe(tmp, { mode: 'english' });
      expect(res.cleaned).toBe('clean');
      expect(captured.headers.Authorization).toBe('Bearer secret-token');
      expect(captured.body).toBeInstanceOf(FormData);
    } finally {
      fs.unlinkSync(tmp);
    }
  });

  it('throws a helpful error on failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ error: { message: 'quota exceeded' } }), { status: 402 })
      )
    );
    const client = new ApiClient('http://api.test', 'tok');
    await expect(client.me()).rejects.toThrow('quota exceeded');
  });
});
