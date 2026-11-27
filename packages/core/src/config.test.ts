import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getConfig } from './config';

const KEYS = ['ASR_PROVIDER', 'CLEANUP_MODE', 'ASR_LANGUAGE'];
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});

afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

describe('getConfig', () => {
  it('uses sarvam-dictate and english defaults', () => {
    const c = getConfig();
    expect(c.asrProvider).toBe('sarvam-dictate');
    expect(c.defaultMode).toBe('english');
    expect(c.asrLanguage).toBe('auto');
  });

  it('respects environment overrides', () => {
    process.env.ASR_PROVIDER = 'openai';
    process.env.CLEANUP_MODE = 'roman';
    const c = getConfig();
    expect(c.asrProvider).toBe('openai');
    expect(c.defaultMode).toBe('roman');
  });
});
