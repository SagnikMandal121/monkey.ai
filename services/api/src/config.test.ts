import { describe, it, expect } from 'vitest';
import { assertProductionEnv, getApiConfig, getBillingEnv } from './config';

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
        DATABASE_URL: 'postgresql://example/db',
        RAZORPAY_KEY_ID: 'rzp_live',
        RAZORPAY_KEY_SECRET: 'secret',
        RAZORPAY_PLAN_ID: 'plan_live',
        RAZORPAY_WEBHOOK_SECRET: 'whsec',
        GSTIN: '29ABCDE1234F1Z5',
        SELLER_STATE_CODE: '29',
      } as any)
    ).not.toThrow();
  });

  it('requires Razorpay keys in production when billing is enabled', () => {
    expect(() =>
      assertProductionEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'x',
        SARVAM_API_KEY: 'k',
        DATABASE_URL: 'postgresql://example/db',
      } as any)
    ).toThrow(/RAZORPAY_KEY_ID/);
    expect(() =>
      assertProductionEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'x',
        SARVAM_API_KEY: 'k',
        DATABASE_URL: 'postgresql://example/db',
        BILLING_ENABLED: 'false',
        GST_REGISTERED: 'false',
      } as any)
    ).not.toThrow();
  });

  it('requires GSTIN and seller state code in production only when GST is registered', () => {
    const base = {
      NODE_ENV: 'production',
      JWT_SECRET: 'x',
      SARVAM_API_KEY: 'k',
      DATABASE_URL: 'postgresql://example/db',
      RAZORPAY_KEY_ID: 'rzp_live',
      RAZORPAY_KEY_SECRET: 'secret',
      RAZORPAY_PLAN_ID: 'plan_live',
      RAZORPAY_WEBHOOK_SECRET: 'whsec',
    };
    expect(() => assertProductionEnv(base as any)).toThrow(/GSTIN/);
    expect(() =>
      assertProductionEnv({ ...base, GSTIN: '29ABCDE1234F1Z5' } as any)
    ).toThrow(/SELLER_STATE_CODE/);
    expect(() =>
      assertProductionEnv({ ...base, GST_REGISTERED: 'false' } as any)
    ).not.toThrow();
    expect(() =>
      assertProductionEnv({
        ...base,
        GSTIN: '29ABCDE1234F1Z5',
        SELLER_STATE_CODE: '29',
      } as any)
    ).not.toThrow();
  });

  it('requires DATABASE_URL in production unless STORE_BACKEND=file', () => {
    expect(() =>
      assertProductionEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'x',
        SARVAM_API_KEY: 'k',
        BILLING_ENABLED: 'false',
        GST_REGISTERED: 'false',
      } as any)
    ).toThrow(/DATABASE_URL/);
    expect(() =>
      assertProductionEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'x',
        SARVAM_API_KEY: 'k',
        BILLING_ENABLED: 'false',
        GST_REGISTERED: 'false',
        STORE_BACKEND: 'file',
      } as any)
    ).not.toThrow();
  });

  it('does nothing outside production', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'development' } as any)).not.toThrow();
  });
});

describe('store backend selection', () => {
  it('selects postgres when DATABASE_URL is set', () => {
    const prevDb = process.env.DATABASE_URL;
    const prevBackend = process.env.STORE_BACKEND;
    process.env.DATABASE_URL = 'postgresql://example/db';
    delete process.env.STORE_BACKEND;
    try {
      const config = getApiConfig();
      expect(config.storeBackend).toBe('postgres');
      expect(config.databaseUrl).toBe('postgresql://example/db');
    } finally {
      if (prevDb === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDb;
      if (prevBackend === undefined) delete process.env.STORE_BACKEND;
      else process.env.STORE_BACKEND = prevBackend;
    }
  });

  it('defaults to file when no DATABASE_URL is set', () => {
    const prevDb = process.env.DATABASE_URL;
    const prevBackend = process.env.STORE_BACKEND;
    delete process.env.DATABASE_URL;
    delete process.env.STORE_BACKEND;
    try {
      expect(getApiConfig().storeBackend).toBe('file');
    } finally {
      if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
      if (prevBackend !== undefined) process.env.STORE_BACKEND = prevBackend;
    }
  });

  it('respects an explicit STORE_BACKEND=file even when DATABASE_URL is set', () => {
    const prevDb = process.env.DATABASE_URL;
    const prevBackend = process.env.STORE_BACKEND;
    process.env.DATABASE_URL = 'postgresql://example/db';
    process.env.STORE_BACKEND = 'file';
    try {
      expect(getApiConfig().storeBackend).toBe('file');
    } finally {
      if (prevDb === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDb;
      if (prevBackend === undefined) delete process.env.STORE_BACKEND;
      else process.env.STORE_BACKEND = prevBackend;
    }
  });

  it('throws when STORE_BACKEND=postgres without DATABASE_URL', () => {
    const prevDb = process.env.DATABASE_URL;
    const prevBackend = process.env.STORE_BACKEND;
    delete process.env.DATABASE_URL;
    process.env.STORE_BACKEND = 'postgres';
    try {
      expect(() => getApiConfig()).toThrow(/DATABASE_URL/);
    } finally {
      if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
      if (prevBackend !== undefined) process.env.STORE_BACKEND = prevBackend;
      else delete process.env.STORE_BACKEND;
    }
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

describe('billing env', () => {
  it('reads Razorpay credentials and plan limits', () => {
    const billing = getBillingEnv({
      RAZORPAY_KEY_ID: 'rzp_k',
      RAZORPAY_KEY_SECRET: 'rzp_s',
      RAZORPAY_WEBHOOK_SECRET: 'whsec',
      RAZORPAY_PLAN_ID: 'plan_1',
      PLAN_PRICE_INR: '599',
      PLAN_MINUTES: '1200',
    } as any);
    expect(billing).toMatchObject({
      enabled: true,
      keyId: 'rzp_k',
      keySecret: 'rzp_s',
      webhookSecret: 'whsec',
      planId: 'plan_1',
      priceInr: 599,
      minutesIncluded: 1200,
    });
  });

  it('is disabled when BILLING_ENABLED=false', () => {
    expect(getBillingEnv({ BILLING_ENABLED: 'false' } as any).enabled).toBe(false);
    expect(getBillingEnv({ BILLING_ENABLED: '0' } as any).enabled).toBe(false);
  });
});
