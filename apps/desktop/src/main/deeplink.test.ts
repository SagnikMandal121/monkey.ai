import { describe, it, expect } from 'vitest';
import { isDeepLink, findDeepLink } from './deeplink';

describe('deep links', () => {
  it('detects monkeyai:// links (case-insensitive)', () => {
    expect(isDeepLink('monkeyai://open')).toBe(true);
    expect(isDeepLink('MONKEYAI://billing')).toBe(true);
    expect(isDeepLink('https://example.com')).toBe(false);
    expect(isDeepLink('not-a-link')).toBe(false);
  });

  it('finds the link in an argv array', () => {
    expect(findDeepLink(['electron.exe', '.', 'monkeyai://open', '--flag'])).toBe('monkeyai://open');
    expect(findDeepLink(['electron.exe', '.'])).toBeUndefined();
  });
});
