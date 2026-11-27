import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchWithRetry } from './retry';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('fetchWithRetry', () => {
  it('retries on 503 then succeeds', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls++;
        return calls < 3
          ? new Response('busy', { status: 503 })
          : new Response('ok', { status: 200 });
      })
    );

    const res = await fetchWithRetry('http://x', {}, { retries: 3, baseDelayMs: 1, maxDelayMs: 2 });
    expect(res.status).toBe(200);
    expect(calls).toBe(3);
  });

  it('does not retry on 400', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls++;
        return new Response('bad', { status: 400 });
      })
    );

    const res = await fetchWithRetry('http://x', {}, { retries: 3, baseDelayMs: 1, maxDelayMs: 2 });
    expect(res.status).toBe(400);
    expect(calls).toBe(1);
  });

  it('retries on network errors', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls++;
        if (calls < 2) throw new TypeError('network down');
        return new Response('ok', { status: 200 });
      })
    );

    const res = await fetchWithRetry('http://x', {}, { retries: 2, baseDelayMs: 1, maxDelayMs: 2 });
    expect(res.status).toBe(200);
    expect(calls).toBe(2);
  });
});
