export interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  timeoutMs?: number;
  onRetry?: (attempt: number, err: unknown) => void;
}

const RETRY_STATUS = new Set([408, 429, 500, 502, 503, 504]);

function envInt(name: string, def: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v >= 0 ? v : def;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function backoff(base: number, max: number, attempt: number): number {
  const exp = Math.min(max, base * 2 ** attempt);
  return Math.floor(exp / 2 + Math.random() * (exp / 2));
}

function retryAfterMs(res: Response): number | null {
  const h = (res.headers as any)?.get?.('retry-after');
  if (!h) return null;
  const s = Number(h);
  if (Number.isFinite(s)) return s * 1000;
  const d = Date.parse(h);
  return Number.isNaN(d) ? null : Math.max(0, d - Date.now());
}

function isRetryable(err: unknown): boolean {
  const e = err as any;
  if (e?.name === 'AbortError') return true; // timeout
  if (err instanceof TypeError) return true; // network/DNS error
  return false;
}

/**
 * fetch with per-request timeout, retries on 408/429/5xx + network errors,
 * exponential backoff with jitter, and Retry-After support.
 * Defaults can be overridden via env: MAX_RETRIES, REQUEST_TIMEOUT_MS.
 */
export async function fetchWithRetry(
  input: string,
  init: RequestInit = {},
  opts: RetryOptions = {}
): Promise<Response> {
  const retries = opts.retries ?? envInt('MAX_RETRIES', 2);
  const base = opts.baseDelayMs ?? 300;
  const maxDelay = opts.maxDelayMs ?? 4000;
  const timeoutMs = opts.timeoutMs ?? envInt('REQUEST_TIMEOUT_MS', 30000);

  let attempt = 0;
  for (;;) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(input, { ...init, signal: controller.signal });
      clearTimeout(timer);
      if (RETRY_STATUS.has(res.status) && attempt < retries) {
        const wait = retryAfterMs(res) ?? backoff(base, maxDelay, attempt);
        attempt++;
        opts.onRetry?.(attempt, new Error(`HTTP ${res.status}`));
        await sleep(Math.min(wait, maxDelay));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      if (attempt < retries && isRetryable(err)) {
        const wait = backoff(base, maxDelay, attempt);
        attempt++;
        opts.onRetry?.(attempt, err);
        await sleep(wait);
        continue;
      }
      throw err;
    }
  }
}
