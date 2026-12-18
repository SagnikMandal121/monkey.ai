import { describe, it, expect } from 'vitest';
import { parseVocabulary } from './sarvam-dictate';

describe('parseVocabulary', () => {
  it('parses plain comma-separated words', () => {
    expect(parseVocabulary('Razorpay, UPI')).toEqual([{ word: 'Razorpay' }, { word: 'UPI' }]);
  });

  it('parses sounds_like alternatives with | separators', () => {
    expect(parseVocabulary('Sagnik|saggy|sagnick, UPI')).toEqual([
      { word: 'Sagnik', sounds_like: ['saggy', 'sagnick'] },
      { word: 'UPI' },
    ]);
  });

  it('handles empty input', () => {
    expect(parseVocabulary('')).toEqual([]);
    expect(parseVocabulary(undefined)).toEqual([]);
  });
});
