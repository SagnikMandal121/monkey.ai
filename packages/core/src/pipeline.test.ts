import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { transcribeAndClean } from './index';

let tmp: string;
const saved = { ASR_PROVIDER: process.env.ASR_PROVIDER, SARVAM_API_KEY: process.env.SARVAM_API_KEY };

beforeEach(() => {
  process.env.ASR_PROVIDER = 'sarvam-dictate';
  process.env.SARVAM_API_KEY = 'k';
  tmp = path.join(os.tmpdir(), `monkey-pipe-${Date.now()}-${Math.random()}.wav`);
  fs.writeFileSync(tmp, Buffer.from('RIFF....WAVE'));
});

afterEach(() => {
  try {
    fs.unlinkSync(tmp);
  } catch {
    /* ignore */
  }
  if (saved.ASR_PROVIDER === undefined) delete process.env.ASR_PROVIDER;
  else process.env.ASR_PROVIDER = saved.ASR_PROVIDER;
  if (saved.SARVAM_API_KEY === undefined) delete process.env.SARVAM_API_KEY;
  else process.env.SARVAM_API_KEY = saved.SARVAM_API_KEY;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('transcribeAndClean (sarvam-dictate)', () => {
  it('returns transcript as raw and text as cleaned', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ text: 'Cleaned text.', transcript: 'raw um text' }), {
          status: 200,
        })
      )
    );

    const r = await transcribeAndClean(tmp);
    expect(r.raw).toBe('raw um text');
    expect(r.cleaned).toBe('Cleaned text.');
  });

  it('with clean:false returns the raw transcript for both', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ text: 'Cleaned text.', transcript: 'raw um text' }), {
          status: 200,
        })
      )
    );

    const r = await transcribeAndClean(tmp, { clean: false });
    expect(r.raw).toBe('raw um text');
    expect(r.cleaned).toBe('raw um text');
  });
});
