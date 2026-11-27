import { describe, it, expect } from 'vitest';
import { buildSystemPrompt, MODES, STYLES } from './cleanup';
import type { CleanupMode, CleanupStyle } from './types';

describe('prompt matrix (3 modes x 4 styles)', () => {
  const modes = Object.keys(MODES) as CleanupMode[];
  const styles = Object.keys(STYLES) as CleanupStyle[];

  it('produces a valid prompt for every combination', () => {
    for (const mode of modes) {
      for (const style of styles) {
        const p = buildSystemPrompt({ mode, style, dictionary: 'Zentrix, UPI' });
        expect(p).toContain(MODES[mode]);
        expect(p).toContain(STYLES[style]);
        expect(p).toContain('Zentrix, UPI');
        expect(p.length).toBeGreaterThan(200);
      }
    }
  });
});
