import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dictate } from './sarvam-dictate';

let tmp: string;

beforeEach(() => {
  process.env.SARVAM_API_KEY = 'test-key';
  tmp = path.join(os.tmpdir(), `monkey-test-${Date.now()}-${Math.random()}.wav`);
  fs.writeFileSync(tmp, Buffer.from('RIFF....WAVE'));
});

afterEach(() => {
  try {
    fs.unlinkSync(tmp);
  } catch {
    /* ignore */
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('sarvam dictate provider', () => {
  it('maps english mode to translit + translate rule and parses the response', async () => {
    let captured: any;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: any) => {
        captured = init;
        return new Response(
          JSON.stringify({
            text: 'Let us meet on Wednesday.',
            transcript: 'um let us meet on wednesday',
            usage: { audio_duration_s: 2.5 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      })
    );

    const r = await dictate(tmp, { mode: 'english', style: 'message', dictionary: 'Razorpay, UPI' });

    expect(r.text).toBe('Let us meet on Wednesday.');
    expect(r.transcript).toBe('um let us meet on wednesday');
    expect(r.usage?.audio_duration_s).toBe(2.5);

    const form = captured.body as FormData;
    expect(form.get('mode')).toBe('translit');
    expect(form.get('language_code')).toBe('auto');
    const style = JSON.parse(String(form.get('style')));
    expect(style.preset).toBe('clean');
    expect(style.rules).toContain('Translate');
    expect(style.rules).toContain('chat message');
    expect(JSON.parse(String(form.get('vocabulary')))).toEqual([
      { word: 'Razorpay' },
      { word: 'UPI' },
    ]);
  });

  it('maps devanagari mode to hi-IN + transcribe', async () => {
    let captured: any;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: any) => {
        captured = init;
        return new Response(JSON.stringify({ text: 'ठीक है', transcript: 'theek hai' }), { status: 200 });
      })
    );

    await dictate(tmp, { mode: 'devanagari' });

    const form = captured.body as FormData;
    expect(form.get('mode')).toBe('transcribe');
    expect(form.get('language_code')).toBe('hi-IN');
  });
});
