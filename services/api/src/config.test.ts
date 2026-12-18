import { describe, it, expect } from 'vitest';
import { assertProductionEnv, getApiConfig } from './config';

describe('production env validation', () => {
  it('throws when required vars are missing in production', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'production' } as any)).toThrow(/JWT_SECRET/);
    expect(() =>
      assertProductionEnv({ NODE_ENV: 'production', JWT_SECRET: 'x' } as any)
    ).toThrow(/SARVAM_API_KEY/);
  });

  it('requires the provider-specific key', () => {
    expect(() =>
      assertProductionEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'x',
        ASR_PROVIDER: 'openai',
      } as any)
    ).toThrow(/OPENAI_API_KEY/);
  });

  it('passes when required vars are present', () => {
    expect(() =>
      assertProductionEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'x',
        SARVAM_API_KEY: 'k',
      } as any)
    ).not.toThrow();
  });

  it('does nothing outside production', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'development' } as any)).not.toThrow();
  });
});

describe('CORS config', () => {
  it('parses comma-separated CORS_ORIGINS', () => {
    const prev = process.env.CORS_ORIGINS;
    process.env.CORS_ORIGINS = 'https://a.example, https://b.example';
    try {
      expect(getApiConfig().corsOrigins).toEqual(['https://a.example', 'https://b.example']);
    } finally {
      if (prev === undefined) delete process.env.CORS_ORIGINS;
      else process.env.CORS_ORIGINS = prev;
    }
  });

  it('defaults to an empty allowlist', () => {
    const prev = process.env.CORS_ORIGINS;
    delete process.env.CORS_ORIGINS;
    try {
      expect(getApiConfig().corsOrigins).toEqual([]);
    } finally {
      if (prev !== undefined) process.env.CORS_ORIGINS = prev;
    }
  });
});
