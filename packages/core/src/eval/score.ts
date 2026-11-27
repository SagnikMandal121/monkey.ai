import { tokenize } from './text';

const FILLERS = new Set([
  'um',
  'uh',
  'hmm',
  'arre',
  'matlab',
  'yaar',
  'accha',
  'basically',
  'like',
  'so',
]);

/** Fraction of tokens that are filler/disfluency words (lower is cleaner). */
export function fillerRatio(text: string): number {
  const tokens = tokenize(text);
  if (tokens.length === 0) return 0;
  let hits = 0;
  for (const t of tokens) if (FILLERS.has(t)) hits++;
  return hits / tokens.length;
}

export function hasTerminalPunctuation(text: string): boolean {
  return /[.!?।]$/.test(text.trim());
}

/** Count of digit characters (numbers written as digits rather than words). */
export function digitCount(text: string): number {
  const m = text.match(/\d/g);
  return m ? m.length : 0;
}

export interface CleanlinessScore {
  fillerRatio: number;
  hasTerminalPunctuation: boolean;
  digitCount: number;
}

export function scoreCleanliness(text: string): CleanlinessScore {
  return {
    fillerRatio: fillerRatio(text),
    hasTerminalPunctuation: hasTerminalPunctuation(text),
    digitCount: digitCount(text),
  };
}
