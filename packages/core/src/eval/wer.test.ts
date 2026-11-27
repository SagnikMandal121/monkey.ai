import { describe, it, expect } from 'vitest';
import { wordErrorRate, tokenize, normalizeText } from './text';
import { fillerRatio, hasTerminalPunctuation, digitCount } from './score';

describe('text metrics', () => {
  it('normalizes punctuation and case', () => {
    expect(normalizeText('Hello, World!')).toBe('hello world');
  });

  it('tokenizes into words', () => {
    expect(tokenize('a b  c')).toEqual(['a', 'b', 'c']);
  });

  it('WER is 0 for identical text', () => {
    expect(wordErrorRate('meet on Wednesday', 'Meet on Wednesday.')).toBe(0);
  });

  it('WER counts substitutions', () => {
    // 1 substitution out of 3 reference tokens
    expect(wordErrorRate('meet on Wednesday', 'meet on Thursday')).toBeCloseTo(1 / 3, 5);
  });
});

describe('cleanliness metrics', () => {
  it('computes filler ratio', () => {
    expect(fillerRatio('um so basically yes')).toBeCloseTo(3 / 4, 5);
    expect(fillerRatio('The meeting is at five')).toBe(0);
  });

  it('detects terminal punctuation', () => {
    expect(hasTerminalPunctuation('Done.')).toBe(true);
    expect(hasTerminalPunctuation('Done')).toBe(false);
  });

  it('counts digits', () => {
    expect(digitCount('₹50,000 by 5pm')).toBe(6);
  });
});
