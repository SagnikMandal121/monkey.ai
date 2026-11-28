/**
 * Optional crash reporting. Only initialises when the user has opted in AND a
 * Sentry DSN is configured (env SENTRY_DSN). The @sentry/electron dependency is
 * loaded lazily so the app runs fine even if it isn't installed.
 */
export function initCrashReporting(consent: boolean): void {
  if (!consent) return;
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Sentry = require('@sentry/electron/main');
    Sentry.init({ dsn });
  } catch {
    /* sentry not installed — ignore */
  }
}
