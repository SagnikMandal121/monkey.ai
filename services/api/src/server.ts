import fs from 'node:fs';
import path from 'node:path';
import { buildApp } from './app';
import { getApiConfig } from './config';
import { MemoryStore } from './store/memory';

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

// P2 uses the in-memory store by default. Production swaps in a Postgres-backed
// Store (see prisma/schema.prisma) by passing `store` into buildApp.
async function main(): Promise<void> {
  loadEnv();
  const config = getApiConfig();
  const app = await buildApp({ config, store: new MemoryStore() });
  await app.listen({ port: config.port, host: config.host });
  // eslint-disable-next-line no-console
  console.log(`monkey-api listening on http://${config.host}:${config.port}`);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
