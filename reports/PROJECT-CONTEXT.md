# monkey.ai — Project & Session Context (handoff)

> Read this first to continue work in a new chat. Last updated: 2026-11-29.

## 1. What this is
**monkey.ai** is a desktop dictation app: "Wispr Flow for Hinglish and Indian-accent English." Press a hotkey, speak Hinglish/Indian-accent English, and clean text (English / roman Hinglish / Devanagari) is pasted at the cursor. Monetised as a B2C subscription (₹499/mo, 1,000 min fair-use cap) via Razorpay.

The moat is **Hinglish/Indian-accent ASR + cleanup quality**, chiefly via **Sarvam Dictate**.

## 2. Repo & remote
- Local path: `X:\monkey.ai`
- Remote: `https://github.com/SagnikMandal121/monkey.ai` (branch `main`)
- Git identity: Sagnik Mandal <180635053+SagnikMandal121@users.noreply.github.com>
- All work is committed and pushed on `main`. No secrets in git (`.env` ignored).

## 3. Stack & architecture
- **Monorepo** (npm workspaces): `packages/*`, `services/*`, `apps/*`. TypeScript. Node 20+.
- **packages/core** — provider-agnostic engine: ASR + Hinglish cleanup. Sarvam Dictate is the hero provider; OpenAI/Deepgram/Sarvam-STT fallbacks; local-whisper stub.
- **services/api** — Fastify backend: device-token auth, `/v1/transcribe` proxy, usage metering, fair-use cap, rate limiting, Razorpay billing + webhooks, minimal `/billing` page. JSON-file `FileStore` at `DATA_PATH` (atomic writes; survives restarts); in-memory `MemoryStore` for tests; Postgres Prisma schema written, not wired.
- **apps/desktop** — Electron + React + Vite. Global hotkey, mic→16kHz WAV, cross-platform paste, settings UI, auto-update (electron-updater), optional Sentry.
- **Security model:** provider keys live only on the server; client holds a scoped device token (stored with Electron safeStorage). Server proxies Sarvam.

## 4. Phase status (from `~/.commandcode/plans/monkey-ai-full-plan.md`)
| Phase | Status | Commit |
|---|---|---|
| P0 Foundations | ✅ | `0cc4f86` |
| P1 Engine hardening + eval harness | ✅ (broad eval corpus pending) | `65174bc` |
| P2 Backend API | ✅ | `1766044` |
| P3 Desktop shell | ✅ (macOS untested) | `699ee2c` |
| P4 Billing + entitlements | ✅ (sandbox/mock; live Razorpay pending) | `1766044` |
| P5 Packaging, auto-update, release CI | ✅ unsigned (signing pending certs) | `030c03f` |
| **P6 Offline/local (whisper.cpp) tier** | ⛔ not started | — |
| **P7 Production hardening & deploy** | ⛔ not started | — |
| **P8 GTM & launch** | ⛔ not started | — |

## 5. Important implementation details
- **Sarvam Dictate** (`POST /v2/dictate`, ₹0.50/min, ≤30s clip) does ASR **and** cleanup: filler removal, punctuation, digits, style rules (English/bullets/₹), custom `vocabulary`, optional `model` pin. Response `text` (finished) + `transcript` (raw). Modes map: english→`translit`+translate rule; roman→`translit`; devanagari→`transcribe`+hi-IN.
- **Retry/guards:** `fetchWithRetry` (timeout, 408/429/5xx backoff, Retry-After). WAV duration parsing + 30s/10MB guards.
- **Eval harness:** `npm run eval -- --manifest ... --providers sarvam-dictate,openai,...` computes WER + filler ratio, writes `tests/eval/report.md`. Mock-tested; real corpus (40–80 clips) still needed to pick defaults.
- **API:** device auth via HS256 JWT (no dep), raw-body capture for webhook signature verify (HMAC-SHA256, timingSafeEqual), fair-use 402 cap, file-backed `FileStore` (`DATA_PATH`).
- **Billing:** `RazorpayBilling` — create subscription (hosted `short_url`), verify webhook, apply entitlements (pro/1000 min). Env: `RAZORPAY_KEY_ID/KEY_SECRET/PLAN_ID/WEBHOOK_SECRET`, `PLAN_PRICE_INR=499`, `PLAN_MINUTES=1000`.
- **Desktop hotkey:** tries a fallback list (`Ctrl+Shift+Space`, `Ctrl+Shift+D`, `Ctrl+Alt+Space`, `Alt+Shift+M`, `F9`), saves the first that registers; Settings shows the active one; `hotkey.log` in userData. On this machine `Ctrl+Shift+Space` works.
- **Paste:** PowerShell SendKeys (Win) / osascript (mac) / xdotool (Linux); clipboard restored after paste; copy-only fallback if keystroke fails.
- **Auto-update:** electron-updater via GitHub Releases; `publish` in electron-builder.yml; `app-update.yml` + `latest.yml` generated. Check on launch + tray.
- **Release CI:** `.github/workflows/release.yml` — on tag `v*`, builds Win+Mac, publishes to GitHub Releases; auto-signs if `CSC_*`/`APPLE_*` secrets present.

## 6. How to run (dev)
```powershell
cd X:\monkey.ai
npm install
# terminal 1 — API (auto-loads .env)
npm run dev:api
# terminal 2 — desktop
npm run dev:desktop
```
Tests / checks:
```powershell
npm test            # vitest, 56 tests
npm run typecheck   # core + api + desktop main + renderer
npm run build       # core + api + desktop
```

## 7. Env / config (`X:\monkey.ai\.env`, NOT committed)
Copy `.env.example` → `.env`. Key vars:
- `SARVAM_API_KEY` (required for real transcription), `ASR_PROVIDER=sarvam-dictate`, `ASR_LANGUAGE=auto`
- `JWT_SECRET`, `PORT=8080`, `FREE_MINUTES=60`, `DATA_PATH=./data/state.json`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_PLAN_ID`, `RAZORPAY_WEBHOOK_SECRET`, `PLAN_PRICE_INR=499`, `PLAN_MINUTES=1000`
- Optional: `OPENAI_API_KEY`, `DEEPGRAM_API_KEY`, `SENTRY_DSN`, `MAX_AUDIO_BYTES`, `MAX_CLIP_SECONDS`, `REQUEST_TIMEOUT_MS`, `MAX_RETRIES`

## 8. API surface (v1)
```
GET  /v1/health
POST /v1/auth/device           { email } -> device token
GET  /v1/me                    entitlement + usage
GET  /v1/usage
POST /v1/transcribe            multipart: file + mode/style/dictionary/instruction
GET  /v1/billing/plans
POST /v1/billing/subscribe     (auth) -> Razorpay short_url
POST /v1/billing/checkout      (public) { email } -> short_url
POST /v1/webhooks/razorpay     signature-verified entitlement updates
GET  /billing                  minimal HTML checkout page
```
Errors: `{ error: { code, message, details? } }`.

## 9. Known gotchas & fixes (IMPORTANT)
1. **Electron binary disappears after `npm install`.** Electron's postinstall partially extracts on this machine (only `locales/`). Fix:
   ```powershell
   Remove-Item -Recurse -Force node_modules/electron/dist -EA SilentlyContinue
   New-Item -ItemType Directory -Force node_modules/electron/dist | Out-Null
   Expand-Archive "$env:LOCALAPPDATA\electron\Cache\electron-v31.7.7-win32-x64.zip" node_modules/electron/dist -Force
   Set-Content node_modules/electron/path.txt 'electron.exe' -NoNewline
   ```
2. **electron-builder `winCodeSign` extraction fails** ("Cannot create symbolic link … required privilege") on a normal non-admin session. Locally build with `--config.win.signAndEditExecutable=false` (skips icon/metadata → default Electron icon). GitHub Windows runners have the privilege; CI builds correctly. Or enable Windows Developer Mode / run as Admin.
3. **electron-builder prunes node_modules** in a workspace via its "install production dependencies" step. Fixed with `npmRebuild: false` in `apps/desktop/electron-builder.yml`. Also `7zip-bin` is a required root devDependency (it isn't auto-installed).
4. **State persistence:** the API now uses `FileStore` (JSON at `DATA_PATH`, atomic write; corrupt file moved to `.corrupt-<ts>`). State survives restarts. The desktop still auto re-logins on auth errors (`withAutoRelogin` in `apps/desktop/src/main/main.ts`). Postgres/Prisma remains the later external-database step.
5. **Sarvam Dictate clip limit 30s** (client-enforced). Longer audio needs the Job route (not implemented).
6. **PowerShell:** `curl` is an alias — use `curl.exe`. Some `shell_command` invocations run via cmd; use the `powershell` tool for PowerShell syntax.
7. **Hotkey conflicts:** the app auto-falls back; check `%APPDATA%\@monkey\desktop\hotkey.log`.

## 10. Verification (current)
- `npm test` → **56/56 pass**, `typecheck` 0, `build` green (includes `FileStore` persistence + restart test).
- Live engine on a real clip: Hinglish → clean English/roman/Devanagari all good.
- Live API: `/v1/transcribe` returns `{raw,cleaned,usage}`; `/v1/me` meters usage.
- Billing: signed webhook flips entitlement to `plan=pro, 1000 min`.
- Windows NSIS installer built: `apps/desktop/release/monkey.ai-0.1.0-win-x64.exe` (~80 MB) + `latest.yml`; `electron-updater` packaged and `app-update.yml` correct.

## 11. Open items needing the user
1. **Razorpay live**: test keys + create ₹499 monthly plan + public webhook URL (deploy API). Enables real checkout.
2. **Code signing**: Windows EV cert + Apple Developer ($99/yr) → set repo secrets (`CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`). Then signed/notarized releases auto-build.
3. **Real app icon**: replace `apps/desktop/build/icon.png` (512×512).
4. **macOS run**: verify mic permission + Accessibility paste + notarization (needs a Mac; or rely on CI).
5. **Wider Hinglish eval set** (40–80 clips) to lock default provider/model.
6. Optional **SENTRY_DSN**.

## 12. Recommended next steps
- **Dependency-free phases** (`C:\Users\User\.commandcode\plans\dependency-free-phases.md`): **Phase 1 ✅ done** (persistent `FileStore`, A1–A2). **Next: Phase 2** (static web portal + open-app deep link, B1–B2), then Phases 3–5 to reach ~75% readiness.
- External-gated later: Postgres/hosting, live Razorpay, code-signing, macOS verify, eval corpus, Sentry DSN, legal review.
- Then **P6** (whisper.cpp offline tier) if desired, and **P8** launch once keys/certs exist.

## 13. Quick command reference
```powershell
npm run dev:api                         # API on :8080 (loads .env)
npm run dev:desktop                     # build + launch Electron
npm run cli -- "C:\path\clip.wav"       # engine test (add --mode roman|devanagari)
npm run eval -- --providers sarvam-dictate,openai
npm run dist:win -w @monkey/desktop     # build NSIS (workspace)
npm test ; npm run typecheck ; npm run build
git status ; git log --oneline
```

## 14. Files of interest
```
packages/core/src/providers/sarvam-dictate.ts   # Dictate integration (hero)
packages/core/src/cleanup.ts / retry.ts / audio.ts / eval/*
services/api/src/app.ts                          # Fastify wiring + raw-body parser
services/api/src/routes/{transcribe,billing}.ts
services/api/src/store/file.ts                   # FileStore (DATA_PATH, atomic)
services/api/src/billing/razorpay.ts
services/api/prisma/schema.prisma                # Postgres model (not wired yet)
apps/desktop/src/main/main.ts                    # window/tray/hotkey/IPC
apps/desktop/src/main/updater.ts / crash.ts / paste.ts
apps/desktop/electron-builder.yml
.github/workflows/{ci,release}.yml
reports/P3-P4-report.md, P5-report.md, PROJECT-CONTEXT.md
```

## 15. Plans
- Full build plan: `C:\Users\User\.commandcode\plans\monkey-ai-full-plan.md`
- Dependency-free phases: `C:\Users\User\.commandcode\plans\dependency-free-phases.md`
