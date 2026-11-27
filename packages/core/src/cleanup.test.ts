import { describe, it, expect } from 'vitest';
import { buildSystemPrompt } from './cleanup';

describe('buildSystemPrompt', () => {
  it('includes mode, style, and custom vocabulary', () => {
    const p = buildSystemPrompt({ mode: 'english', style: 'email', dictionary: 'Razorpay, UPI' });
    expect(p).toContain('natural English');
    expect(p).toContain('professional email');
    expect(p).toContain('Razorpay, UPI');
  });

  it('omits the vocabulary line when no dictionary', () => {
    const p = buildSystemPrompt({ mode: 'roman', style: 'default' });
    expect(p).not.toContain('custom vocabulary');
    expect(p).toContain('Hinglish written in Latin script');
  });
});
