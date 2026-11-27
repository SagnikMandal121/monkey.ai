import { describe, it, expect } from 'vitest';
import { wavDurationSeconds } from './audio';

function makeWav(byteRate: number, dataSize: number): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // fmt chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(16000, 24); // sample rate
  header.writeUInt32LE(byteRate, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, Buffer.alloc(dataSize)]);
}

describe('wavDurationSeconds', () => {
  it('computes duration from data size and byte rate', () => {
    // byteRate 32000 (16000 Hz * 2 bytes) * 2s = 64000 bytes
    const buf = makeWav(32000, 64000);
    expect(wavDurationSeconds(buf)).toBeCloseTo(2, 3);
  });

  it('returns null for non-WAV data', () => {
    expect(wavDurationSeconds(Buffer.from('not a wav file at all.....padding'))).toBeNull();
  });
});
