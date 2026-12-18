# @monkey/api

Fastify service that proxies transcription (Sarvam Dictate via `@monkey/core`), meters usage, and enforces a fair-use cap. The desktop app talks only to this API — provider keys never leave the server.

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/` | — | static landing page (pricing, install, open-app deep link) |
| GET | `/download` | — | redirect to latest release (`RELEASES_URL` or GitHub Releases) |
| GET | `/v1/health` | — | liveness + storage/provider/billing detail |
| GET | `/v1/metrics` | — | in-process request, error, provider and latency metrics |
| POST | `/v1/auth/device` | — | issue a device token for an email (P2; magic-link in P4) |
| GET | `/v1/me` | Bearer | profile + entitlement + usage |
| GET | `/v1/usage` | Bearer | current-period minutes used/included |
| POST | `/v1/transcribe` | Bearer | multipart audio → `{ raw, cleaned, usage }` |

`POST /v1/transcribe` accepts `multipart/form-data` with a `file` part plus optional fields: `mode`, `style`, `dictionary`, `instruction`, `language_code`.

Error contract: `{ "error": { "code", "message", "details?" } }`.

## Run

```bash
npm install                     # from repo root
npm run dev:api                 # tsx watch, file-backed store (DATA_PATH)
# or
npm run build && node services/api/dist/server.js
```

Env: `PORT`, `HOST`, `JWT_SECRET` (required in production), `FREE_MINUTES`, `MAX_AUDIO_BYTES`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `TOKEN_TTL_SECONDS`, `DATA_PATH`, `CORS_ORIGINS`, `RELEASES_URL`. In production, boot fails fast if `JWT_SECRET` or the provider key is missing.

Deploy templates live at repo root: `Dockerfile`, `.dockerignore`, `fly.toml`, `render.yaml`, `.env.production.example`.

## Tests

```bash
npm test        # from repo root — runs app.test.ts + token.test.ts via app.inject
```

## Storage

The API persists state to a JSON file through `FileStore` at `DATA_PATH` (default `./data/state.json`), written atomically (temp file + rename). Users, devices, usage events, and subscriptions survive restarts; a missing file starts empty and a corrupt file is moved to `.corrupt-<ts>` and replaced. The in-memory `MemoryStore` remains for tests. The production Postgres model is in `prisma/schema.prisma`; wiring a Prisma-backed `Store` is the later external-database step.
