import path from 'node:path';
import type { BillingEnv } from './billing/razorpay';
import { isGstRegistered } from './billing/invoice';

export type StoreBackend = 'file' | 'postgres';

export function getBillingEnv(env: NodeJS.ProcessEnv = process.env): BillingEnv {
  return {
    enabled: !(env.BILLING_ENABLED === 'false' || env.BILLING_ENABLED === '0'),
    keyId: env.RAZORPAY_KEY_ID || undefined,
    keySecret: env.RAZORPAY_KEY_SECRET || undefined,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || undefined,
    planId: env.RAZORPAY_PLAN_ID || undefined,
    priceInr: Number(env.PLAN_PRICE_INR) || 499,
    minutesIncluded: Number(env.PLAN_MINUTES) || 1000,
  };
}

export interface ApiConfig {
  port: number;
  host: string;
  jwtSecret: string;
  freeMinutes: number;
  maxAudioBytes: number;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  tokenTtlSeconds: number;
  dataPath: string;
  databaseUrl?: string;
  storeBackend?: StoreBackend;
  billing?: BillingEnv;
  corsOrigins?: string[];
}

function num(name: string, def: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v >= 0 ? v : def;
}

function storeBackend(env: NodeJS.ProcessEnv, databaseUrl?: string): StoreBackend {
  if (env.STORE_BACKEND === 'file' || env.STORE_BACKEND === 'postgres') {
    return env.STORE_BACKEND;
  }
  return databaseUrl ? 'postgres' : 'file';
}

/** Fail fast in production if a required secret/key is missing. */
export function assertProductionEnv(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV !== 'production') return;
  const missing: string[] = [];
  if (!env.JWT_SECRET) missing.push('JWT_SECRET');
  const provider = env.ASR_PROVIDER || 'sarvam-dictate';
  if ((provider === 'sarvam-dictate' || provider === 'sarvam') && !env.SARVAM_API_KEY) {
    missing.push('SARVAM_API_KEY');
  }
  if (provider === 'openai' && !env.OPENAI_API_KEY) missing.push('OPENAI_API_KEY');
  if (provider === 'deepgram' && !env.DEEPGRAM_API_KEY) missing.push('DEEPGRAM_API_KEY');
  if (env.STORE_BACKEND !== 'file' && !env.DATABASE_URL) missing.push('DATABASE_URL');
  if (env.BILLING_ENABLED !== 'false' && env.BILLING_ENABLED !== '0') {
    if (!env.RAZORPAY_KEY_ID) missing.push('RAZORPAY_KEY_ID');
    if (!env.RAZORPAY_KEY_SECRET) missing.push('RAZORPAY_KEY_SECRET');
    if (!env.RAZORPAY_PLAN_ID) missing.push('RAZORPAY_PLAN_ID');
    if (!env.RAZORPAY_WEBHOOK_SECRET) missing.push('RAZORPAY_WEBHOOK_SECRET');
  }
  if (isGstRegistered(env)) {
    if (!env.GSTIN) missing.push('GSTIN');
    if (!env.SELLER_STATE_CODE) missing.push('SELLER_STATE_CODE');
  }
  if (missing.length) {
    throw new Error(`Missing required production environment variables: ${missing.join(', ')}.`);
  }
}

export function getApiConfig(): ApiConfig {
  assertProductionEnv();
  const jwtSecret = process.env.JWT_SECRET || 'dev-secret-change-me';
  const databaseUrl = process.env.DATABASE_URL || undefined;
  const backend = storeBackend(process.env, databaseUrl);
  if (backend === 'postgres' && !databaseUrl) {
    throw new Error('STORE_BACKEND=postgres requires DATABASE_URL to be set.');
  }
  return {
    port: num('PORT', 8080),
    host: process.env.HOST || '0.0.0.0',
    jwtSecret,
    freeMinutes: num('FREE_MINUTES', 60),
    maxAudioBytes: num('MAX_AUDIO_BYTES', 10_000_000),
    rateLimitWindowMs: num('RATE_LIMIT_WINDOW_MS', 60_000),
    rateLimitMax: num('RATE_LIMIT_MAX', 120),
    tokenTtlSeconds: num('TOKEN_TTL_SECONDS', 60 * 60 * 24 * 30),
    dataPath: path.resolve(
      process.env.DATA_PATH || path.join(process.cwd(), 'data', 'state.json')
    ),
    databaseUrl,
    storeBackend: backend,
    billing: getBillingEnv(),
    corsOrigins: (process.env.CORS_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };
}
