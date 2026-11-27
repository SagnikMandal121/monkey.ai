import { describe, it, expect } from 'vitest';
import { readJson } from './http';

describe('readJson', () => {
  it('parses a successful response', async () => {
    const d = await readJson(new Response(JSON.stringify({ a: 1 }), { status: 200 }));
    expect(d).toEqual({ a: 1 });
  });

  it('throws a helpful message on non-ok responses', async () => {
    await expect(
      readJson(new Response(JSON.stringify({ error: { message: 'bad thing' } }), { status: 400 }))
    ).rejects.toThrow('HTTP 400: bad thing');
  });
});
