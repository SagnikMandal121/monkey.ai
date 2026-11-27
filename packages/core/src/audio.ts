import fs from 'node:fs';

export interface AudioLimits {
  maxBytes?: number;
  maxSeconds?: number;
}

/** Parse duration (seconds) of a RIFF/WAVE buffer. Returns null if not a valid WAV. */
export function wavDurationSeconds(buf: Buffer): number | null {
  if (buf.length < 44) return null;
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }

  let offset = 12;
  let byteRate = 0;

  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;

    if (id === 'fmt ' && dataStart + 16 <= buf.length) {
      byteRate = buf.readUInt32LE(dataStart + 8);
    } else if (id === 'data') {
      if (!byteRate) return null;
      return size / byteRate;
    }

    offset = dataStart + size + (size % 2);
  }
  return null;
}

export function fileSizeBytes(filePath: string): number {
  return fs.statSync(filePath).size;
}

/**
 * Guard audio against size and (for WAV) duration limits.
 * Pass `buf` if you already read the file to avoid a second read.
 */
export function assertAudioWithinLimits(
  filePath: string,
  limits: AudioLimits = {},
  buf?: Buffer
): void {
  const maxBytes = limits.maxBytes ?? 10_000_000;
  const size = fileSizeBytes(filePath);
  if (size > maxBytes) {
    throw new Error(`Audio file too large: ${size} bytes (max ${maxBytes}).`);
  }
  if (limits.maxSeconds != null) {
    const b = buf ?? fs.readFileSync(filePath);
    const dur = wavDurationSeconds(b);
    if (dur != null && dur > limits.maxSeconds) {
      throw new Error(
        `Audio is ${dur.toFixed(1)}s; clip limit is ${limits.maxSeconds}s. Use the job route for longer recordings.`
      );
    }
  }
}
