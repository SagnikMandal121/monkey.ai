import type { FastifyRequest } from 'fastify';
import { ApiError } from './errors';
import type { ApiConfig } from './config';

interface Bucket {
  count: number;
  resetAt: number;
}

/** Simple fixed-window rate limiter keyed by device (or IP). */
export function rateLimit(config: ApiConfig) {
  const buckets = new Map<string, Bucket>();

  return async (req: FastifyRequest): Promise<void> => {
    const key = req.auth?.deviceId ?? req.ip;
    const now = Date.now();
    const bucket = buckets.get(key);

    if (!bucket || now >= bucket.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + config.rateLimitWindowMs });
      return;
    }
    bucket.count++;
    if (bucket.count > config.rateLimitMax) {
      throw new ApiError(429, 'rate_limited', 'Too many requests. Slow down.');
    }
  };
}
