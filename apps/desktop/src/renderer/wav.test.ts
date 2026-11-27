import { describe, it, expect } from 'vitest';
import { downsample, encodeWav } from './wav';

describe('downsample', () => {
  it('reduces sample count proportionally', () => {
    const input = new Float32Array(48000).fill(0.5);
    const out = downsample(input, 48000, 16000);
    expect(out.length).toBe(16000);
  });

  it('returns the same buffer when rates match', () => {
    const input = new Float32Array(100);
    expect(downsample(input, 16000, 16000)).toBe(input);
  });
});

describe('encodeWav', () => {
  it('writes a valid 44-byte RIFF/WAVE header', () => {
    const buf = encodeWav(new Float32Array(1600), 16000);
    const view = new DataView(buf);
    const str = (o: number, n: number) =>
      String.fromCharCode(...new Uint8Array(buf, o, n));
    expect(str(0, 4)).toBe('RIFF');
    expect(str(8, 4)).toBe('WAVE');
    expect(str(36, 4)).toBe('data');
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(16000); // sample rate
    expect(view.getUint32(40, true)).toBe(1600 * 2); // data size
    expect(buf.byteLength).toBe(44 + 1600 * 2);
  });
});
