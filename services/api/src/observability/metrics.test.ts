import { describe, it, expect } from 'vitest';
import { Metrics } from './metrics';

describe('Metrics', () => {
  it('counts statuses and computes latency percentiles', () => {
    const m = new Metrics();
    m.recordRequest(200, 10);
    m.recordRequest(401, 20);
    m.recordRequest(402, 30);
    m.recordRequest(429, 40);
    m.recordRequest(500, 50);

    const s = m.snapshot();
    expect(s.requests).toBe(5);
    expect(s.errors).toBe(1);
    expect(s.unauthorized).toBe(1);
    expect(s.quotaExceeded).toBe(1);
    expect(s.rateLimited).toBe(1);
    expect(s.latencyMs.count).toBe(5);
    expect(s.latencyMs.p50).toBe(30);
    expect(s.latencyMs.p95).toBe(50);
  });

  it('tracks provider failure/degraded counters and resets', () => {
    const m = new Metrics();
    m.recordProviderFailure();
    m.recordProviderDegraded();
    expect(m.snapshot().providerFailures).toBe(1);
    expect(m.snapshot().providerDegraded).toBe(1);
    m.reset();
    expect(m.snapshot().requests).toBe(0);
    expect(m.snapshot().latencyMs.p50).toBeNull();
  });
});
