/** Structured JSON-line logger. Silent in test environments. */
export function logEvent(event: string, fields: Record<string, unknown> = {}): void {
  if (process.env.NODE_ENV === 'test') return;
  try {
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ ts: new Date().toISOString(), event, ...fields }));
  } catch {
    /* ignore logging failures */
  }
}
