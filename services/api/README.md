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

Env: `PORT`, `HOST`, `JWT_SECRET` (required in production), `FREE_MINUTES`, `MAX_AUDIO_BYTES`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `TOKEN_TTL_SECONDS`, `DATA_PATH`, `DATABASE_URL`, `STORE_BACKEND`, `CORS_ORIGINS`, `RELEASES_URL`. In production, boot fails fast if `JWT_SECRET` or the provider key is missing, or if neither `DATABASE_URL` nor `STORE_BACKEND=file` is set.

Deploy templates live at repo root: `Dockerfile`, `.dockerignore`, `fly.toml`, `render.yaml`, `.env.production.example`.

## Tests

```bash
npm test        # from repo root — runs app.test.ts + token.test.ts via app.inject
```

## Storage

Two `Store` backends implement `services/api/src/store/types.ts`:

- **Postgres (`PrismaStore`)** — selected automatically when `DATABASE_URL` is set (or `STORE_BACKEND=postgres`). Schema and SQL migrations live in `services/api/prisma/`. Generate the client with `npm run prisma:generate -w @monkey/api` (also runs on root `npm install`); apply migrations with `npm run prisma:migrate -w @monkey/api` (or `npx prisma migrate deploy --schema services/api/prisma/schema.prisma`). The Docker runtime image runs `prisma migrate deploy` before starting when `DATABASE_URL` is set. `GET /v1/health` reports `storage: "postgres"`.
- **FileStore (`FileStore`)** — JSON state at `DATA_PATH` (default `./data/state.json`), written atomically (temp file + rename); a missing file starts empty and a corrupt file is moved to `.corrupt-<ts>` and replaced. Use `STORE_BACKEND=file` to force it in production. The in-memory `MemoryStore` remains for tests. `store/contract.test.ts` runs the same contract suite against `MemoryStore`, `FileStore`, and `PrismaStore` (the latter only when `TEST_DATABASE_URL` is set).
