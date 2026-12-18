import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildApp } from './app';
import { getApiConfig } from './config';

// Minimal .env loader (no dependency) so `npm run dev:api` picks up repo-root config.
function loadEnv(): void {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    const key = t.slice(0, eq).trim();
    let val = t.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

const STALE_TEMP_MS = 60 * 60 * 1000;

/** Remove leftover temp audio files (e.g. from a crash) older than an hour. */
function sweepStaleTempAudio(): void {
  const dir = os.tmpdir();
  let removed = 0;
  try {
    for (const name of fs.readdirSync(dir)) {
      if (!/^monkey-.*\.wav$/.test(name)) continue;
      const p = path.join(dir, name);
      try {
        const st = fs.statSync(p);
        if (Date.now() - st.mtimeMs > STALE_TEMP_MS) {
          fs.unlinkSync(p);
          removed++;
        }
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
  if (removed > 0) {
    // eslint-disable-next-line no-console
    console.log(`monkey-api: swept ${removed} stale temp audio file(s)`);
  }
}

async function main(): Promise<void> {
  loadEnv();
  sweepStaleTempAudio();
  const config = getApiConfig();
  // Store backend: PrismaStore (Postgres) when DATABASE_URL is set, else FileStore at config.dataPath.
  const app = await buildApp({ config });

  const shutdown = async (signal: string): Promise<void> => {
    // eslint-disable-next-line no-console
    console.log(`monkey-api: ${signal} received, shutting down`);
    try {
      await app.close();
      process.exit(0);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('shutdown error', err);
      process.exit(1);
    }
  };
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    // eslint-disable-next-line no-console
    console.error('unhandledRejection', reason);
  });
  process.on('uncaughtException', (err) => {
    // eslint-disable-next-line no-console
    console.error('uncaughtException', err);
  });

  await app.listen({ port: config.port, host: config.host });
  // eslint-disable-next-line no-console
  console.log(`monkey-api listening on http://${config.host}:${config.port}`);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
