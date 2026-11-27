import { describe, it, expect } from 'vitest';
import { signToken, verifyToken } from './token';

describe('device tokens', () => {
  it('signs and verifies a token', () => {
    const t = signToken({ sub: 'user-1', dev: 'dev-1' }, 'secret', 3600);
    const p = verifyToken(t, 'secret');
    expect(p.sub).toBe('user-1');
    expect(p.dev).toBe('dev-1');
  });

  it('rejects a bad signature', () => {
    const t = signToken({ sub: 'u', dev: 'd' }, 'secret', 3600);
    expect(() => verifyToken(t, 'other-secret')).toThrow();
  });

  it('rejects an expired token', () => {
    const now = Math.floor(Date.now() / 1000);
    const t = signToken({ sub: 'u', dev: 'd', iat: now - 10, exp: now - 5 }, 'secret', 3600);
    expect(() => verifyToken(t, 'secret')).toThrow(/expired/);
  });
});
