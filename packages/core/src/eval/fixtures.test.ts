import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { wordErrorRate } from './text';
import { fillerRatio } from './score';

interface Fixture {
  id: string;
  reference_raw: string;
  reference_cleaned: string;
}

const fixturePath = path.resolve(process.cwd(), 'tests/eval/fixtures.json');
const fixtures = JSON.parse(fs.readFileSync(fixturePath, 'utf8')) as Fixture[];

describe('eval fixtures (synthetic)', () => {
  it('has well-formed fixtures with distinct ids', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(4);
    expect(new Set(fixtures.map((f) => f.id)).size).toBe(fixtures.length);
    for (const f of fixtures) {
      expect(f.reference_raw.length).toBeGreaterThan(5);
      expect(f.reference_cleaned.length).toBeGreaterThan(5);
    }
  });

  it('scores identical text at WER 0 and cleaned text no worse than raw on fillers', () => {
    for (const f of fixtures) {
      expect(wordErrorRate(f.reference_cleaned, f.reference_cleaned)).toBe(0);
      expect(fillerRatio(f.reference_cleaned)).toBeLessThanOrEqual(fillerRatio(f.reference_raw));
    }
    expect(fillerRatio(fixtures[0].reference_raw)).toBeGreaterThan(0);
  });
});
