import { describe, it, expect } from 'vitest';
import { buildSystemPrompt, MODES, STYLES } from './cleanup';
import type { CleanupMode, CleanupStyle } from './types';

describe('prompt edges', () => {
  it('always includes the core Hinglish cleaning rules', () => {
    const p = buildSystemPrompt({ mode: 'english', style: 'default' });
    expect(p).toContain('Remove filler words');
    expect(p).toContain('rupee amounts');
    expect(p).toContain('Convert spoken numbers to digits');
    expect(p).toContain('Never mangle personal names');
  });

  it('produces a distinct prompt for every mode x style', () => {
    const seen = new Set<string>();
    for (const mode of Object.keys(MODES) as CleanupMode[]) {
      for (const style of Object.keys(STYLES) as CleanupStyle[]) {
        const p = buildSystemPrompt({ mode, style });
        expect(p).toContain(MODES[mode]);
        expect(p).toContain(STYLES[style]);
        seen.add(p);
      }
    }
    expect(seen.size).toBe(12);
  });

  it('injects custom vocabulary only when provided', () => {
    const withVocab = buildSystemPrompt({
      mode: 'english',
      style: 'default',
      dictionary: 'Sagnik, UPI',
    });
    expect(withVocab).toContain('Sagnik, UPI');
    expect(buildSystemPrompt({ mode: 'english', style: 'default' })).not.toContain(
      'custom vocabulary'
    );
  });
});
