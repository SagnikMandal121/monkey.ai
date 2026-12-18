export interface MetricsSnapshot {
  requests: number;
  errors: number;
  unauthorized: number;
  quotaExceeded: number;
  rateLimited: number;
  providerFailures: number;
  providerDegraded: number;
  latencyMs: { count: number; p50: number | null; p95: number | null };
}

function percentile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return Number(sorted[idx].toFixed(1));
}

/** In-process counters + latency percentiles (no external dependency). */
export class Metrics {
  private requests = 0;
  private errors = 0;
  private unauthorized = 0;
  private quotaExceeded = 0;
  private rateLimited = 0;
  private providerFailures = 0;
  private providerDegraded = 0;
  private latencies: number[] = [];

  recordRequest(status: number, latencyMs: number): void {
    this.requests++;
    if (status >= 500) this.errors++;
    if (status === 401) this.unauthorized++;
    if (status === 402) this.quotaExceeded++;
    if (status === 429) this.rateLimited++;
    this.latencies.push(latencyMs);
    if (this.latencies.length > 1000) this.latencies.shift();
  }

  recordProviderFailure(): void {
    this.providerFailures++;
  }

  recordProviderDegraded(): void {
    this.providerDegraded++;
  }

  reset(): void {
    this.requests = 0;
    this.errors = 0;
    this.unauthorized = 0;
    this.quotaExceeded = 0;
    this.rateLimited = 0;
    this.providerFailures = 0;
    this.providerDegraded = 0;
    this.latencies = [];
  }

  snapshot(): MetricsSnapshot {
    const sorted = [...this.latencies].sort((a, b) => a - b);
    return {
      requests: this.requests,
      errors: this.errors,
      unauthorized: this.unauthorized,
      quotaExceeded: this.quotaExceeded,
      rateLimited: this.rateLimited,
      providerFailures: this.providerFailures,
      providerDegraded: this.providerDegraded,
      latencyMs: {
        count: sorted.length,
        p50: percentile(sorted, 0.5),
        p95: percentile(sorted, 0.95),
      },
    };
  }
}
