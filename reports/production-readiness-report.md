# monkey.ai — Production Readiness Progress Report

**Date:** 2026-11-28  
**Repository:** `monkey-ai` (Monorepo: `packages/core`, `services/api`, `apps/desktop`)  
**Product Core:** India-native Hinglish & Indian-accent English voice dictation engine + desktop auto-paste client + metered billing API.  

---

## 1. Executive Summary & Production Readiness Scorecard

The application currently has its core technical differentiator (**Hinglish ASR + LLM cleanup engine**) and desktop client execution loop (**global hotkey → mic capture → API transcribe → OS auto-paste**) fully built, typed, and unit-tested (51/51 tests passing). Packaging and release automation pipelines are also active.

However, the application is **not yet production-ready for general commercial rollout**. The primary gaps are **persistence** (API runs on an ephemeral in-memory store), **customer onboarding/web checkout** (`apps/web` is unbuilt), **code-signing certificates** (installers will trigger Microsoft SmartScreen / macOS Gatekeeper warnings), and **legal/privacy compliance** (DPDP / audio retention policies).

### Global Readiness Score: **55% (5.5 / 10)**
Completing the next phase will advance global readiness to **86% (8.6 / 10)** (**+31% / +3.1 pts**).

```
┌───────────────────────────────────────┬──────────────┬──────────────┬──────────────┐
│ Dynamic / Aspect                      │ Current (/10)│ Next Phase   │ Increase (+Δ)│
├───────────────────────────────────────┼──────────────┼──────────────┼──────────────┤
│ 1. Core Speech & Cleanup Engine       │   8.5 / 10   │   9.5 / 10   │ +1.0 (+10%)  │
│ 2. Backend API & Microservices        │   7.0 / 10   │   8.8 / 10   │ +1.8 (+18%)  │
│ 3. Database & State Persistence       │   3.0 / 10   │   8.5 / 10   │ +5.5 (+55%)  │
│ 4. Authentication & Security          │   6.0 / 10   │   8.5 / 10   │ +2.5 (+25%)  │
│ 5. Billing, Entitlements & Metering   │   6.5 / 10   │   8.8 / 10   │ +2.3 (+23%)  │
│ 6. Desktop Client & User Experience   │   7.5 / 10   │   9.0 / 10   │ +1.5 (+15%)  │
│ 7. Web Application & Customer Portal  │   1.0 / 10   │   7.5 / 10   │ +6.5 (+65%)  │
│ 8. Packaging, Distribution & Updates  │   6.5 / 10   │   9.2 / 10   │ +2.7 (+27%)  │
│ 9. Ops, Observability & Compliance    │   4.0 / 10   │   8.0 / 10   │ +4.0 (+40%)  │
├───────────────────────────────────────┼──────────────┼──────────────┼──────────────┤
│ OVERALL WEIGHTED READINESS            │   5.5 / 10   │   8.6 / 10   │ +3.1 (+31%)  │
└───────────────────────────────────────┴──────────────┴──────────────┴──────────────┘
```

> **Zero-dependency path (see §5):** using **only** steps that require no external accounts, certificates, keys, hosting or services, overall readiness rises **55% → 75% (7.5/10, +20 pts)**. The remaining gap to the 86%+ target is gated by external items (certs, live Razorpay, Postgres/hosting, macOS runner, real eval corpus, APM DSN, legal review).
>
> Scoring basis: overall = simple mean of the 9 dynamic scores (1 dynamic point ≈ +0.11 overall ≈ +1.1 pts on the 100-scale).

---

## 2. Dynamic-by-Dynamic Audit

### Dynamic 1: Core Speech & NLP Engine
*Hinglish speech recognition, LLM polish, prompt engineering, resilience.*

- **Current Rating:** `8.5 / 10` (85%)
- **Projected Next Phase Rating:** `9.5 / 10` (95%)
- **Quoted Increase:** **+1.0 points (+10%)**

#### Stage 1: Already Done
- **Sarvam Dictate hero provider:** Native ₹0.50/min integration doing ASR and formatting in one call (`POST /v2/dictate`).
- **Provider failover architecture:** Adapters for raw Sarvam Saarika, OpenAI Whisper/gpt-4o-transcribe, and Deepgram Nova-3.
- **Prompt matrix:** 3 output modes (`english`, `roman`, `devanagari`) and 4 styles (`default`, `message`, `email`, `notes`).
- **Resilience:** Exponential backoff retry loop with jitter, request timeouts, and audio byte guards.
- **Normalization:** Custom dictionary injection and number/currency formatters.
- **Verification:** 16 unit tests passing; real live test clip verified with high accuracy on Hinglish phrasing.

#### Stage 2: Yet to be Done
- **Large-scale eval suite:** Automated scoring against a 40–80 audio clip corpus representing regional Indian accents, fast speech, and heavy code-switching.
- **Streaming preparation:** Chunked audio pipeline to decrease time-to-first-word on longer dictations (>15s).

#### Stage 3: Blockers
- **None.** The engine is functional and ready for production API traffic.

---

### Dynamic 2: Backend API & Microservices
*Fastify service, endpoint routing, request validation, rate limiting.*

- **Current Rating:** `7.0 / 10` (70%)
- **Projected Next Phase Rating:** `8.8 / 10` (88%)
- **Quoted Increase:** **+1.8 points (+18%)**

#### Stage 1: Already Done
- **Endpoints operational:** `/v1/health`, `/v1/auth/device`, `/v1/transcribe` (multipart audio), `/v1/me`, `/v1/webhooks/razorpay`.
- **Validation:** Zod schemas for all inbound payloads and query parameters.
- **Rate limiting:** In-memory sliding window limiter (120 req/min per IP/token) with 429 backoff headers.
- **Consistent error contract:** Standardized error JSON serialization across all failure modes.
- **Fastify tests:** 6 integration tests passing in `app.test.ts`.

#### Stage 2: Yet to be Done
- **Containerization:** Production Dockerfile and multi-stage build optimization.
- **Cloud deployment config:** Deployment manifest for Fly.io, Render, or AWS ECS with zero-downtime rolling deploys.
- **CORS configuration:** Restrict origins specifically for the production web app domain.
- **Graceful shutdown:** SIGTERM handling closing active HTTP connections and flushing telemetry.

#### Stage 3: Blockers
- **Cloud hosting environment:** Production target host not yet provisioned.

---

### Dynamic 3: Database, Persistence & User State
*Data schemas, persistent storage, migrations, and relationship integrity.*

- **Current Rating:** `3.0 / 10` (30%) — *Critical architectural vulnerability*
- **Projected Next Phase Rating:** `8.5 / 10` (85%)
- **Quoted Increase:** **+5.5 points (+55%)**

#### Stage 1: Already Done
- **Repository interface:** `Store` abstraction defined in `services/api/src/store/types.ts` decoupling database operations from route handlers.
- **Entity models designed:** User, Device, UsageEvent, Subscription schemas mapped out.

#### Stage 2: Yet to be Done
- **PostgreSQL implementation:** Replace `MemoryStore` with Prisma or Drizzle ORM connecting to PostgreSQL (Neon / Supabase / AWS RDS).
- **Migration pipeline:** Database schema migrations (`prisma migrate deploy`) configured in CI/CD.
- **Connection pooling:** Setup PgBouncer or Prisma Accelerate for serverless connection spikes.
- **Data retention automated jobs:** Purge ephemeral usage details and maintain aggregate billing stats.

#### Stage 3: Blockers
- **No live PostgreSQL instance:** The API currently uses in-memory Maps (`services/api/src/store/memory.ts`). **Any server reboot wipes all users, device tokens, and billing subscriptions.**

---

### Dynamic 4: Authentication, Authorization & Security
*Identity, token lifecycles, encryption at rest, least privilege access.*

- **Current Rating:** `6.0 / 10` (60%)
- **Projected Next Phase Rating:** `8.5 / 10` (85%)
- **Quoted Increase:** **+2.5 points (+25%)**

#### Stage 1: Already Done
- **Zero client-side secrets:** Sarvam and OpenAI API keys never touch the client; all calls go through the authenticated API proxy.
- **Device tokens:** Cryptographically signed HMAC-SHA256 JWTs with 30-day TTLs.
- **Electron credential vault:** Desktop app encrypts and stores tokens via Chromium `safeStorage` (Windows DPAPI / macOS Keychain).
- **Hardened Electron window:** `contextIsolation: true`, `nodeIntegration: false`, strict IPC whitelist.

#### Stage 2: Yet to be Done
- **Passwordless / OAuth login:** Email magic link (via Resend/Postmark) or Google OAuth instead of raw email submission.
- **Token revocation list (TRL):** Invalidate compromised device tokens immediately.
- **Content Security Policy (CSP):** Strict HTTP CSP headers in Electron renderer and web.

#### Stage 3: Blockers
- **Transactional email provider credentials:** Magic link login requires SMTP/API credentials (e.g. Resend, Postmark).

---

### Dynamic 5: Billing, Entitlements & Unit Economics
*Subscription tiers, payment gateways, webhook sync, fair-use caps.*

- **Current Rating:** `6.5 / 10` (65%)
- **Projected Next Phase Rating:** `8.8 / 10` (88%)
- **Quoted Increase:** **+2.3 points (+23%)**

#### Stage 1: Already Done
- **Tier logic:** Free tier (60 minutes) and Pro tier (1,000 minutes @ ₹499/mo).
- **Webhook processor:** `POST /v1/webhooks/razorpay` verifies HMAC-SHA256 signatures and provisions Pro entitlements.
- **Usage metering:** High-precision per-second audio metering calculated from audio headers.
- **Fair-use enforcement:** Automatic rejection (`402 Payment Required`) when quota is exceeded.

#### Stage 2: Yet to be Done
- **Checkout initiation endpoint:** Backend endpoint creating Razorpay subscription orders and returning checkout IDs.
- **Dunning & cancellation:** Handlers for `subscription.cancelled`, `subscription.pending`, and payment failures.
- **Invoicing & GST compliance:** Generating compliant GST invoices for Indian subscribers.

#### Stage 3: Blockers
- **Razorpay production credentials:** Live API keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) and public HTTPS webhook callback.

---

### Dynamic 6: Desktop Client & User Experience
*Recording pipeline, system overlay, global hotkeys, OS text insertion.*

- **Current Rating:** `7.5 / 10` (75%)
- **Projected Next Phase Rating:** `9.0 / 10` (90%)
- **Quoted Increase:** **+1.5 points (+15%)**

#### Stage 1: Already Done
- **Global hotkey resilience:** Fallback chain starting at `CommandOrControl+Shift+Space` with automatic conflict recovery.
- **Visual status overlay:** Transparent, click-through pill with animated pulsing dots for Listening, Transcribing, and Error states.
- **Cross-platform auto-paste:** Windows PowerShell `SendKeys`, macOS `osascript`, Linux `xdotool` with clipboard restoration.
- **Audio capture:** Clean 16kHz mono 16-bit PCM WAV generation from Web Audio API.
- **Tray & settings:** System tray menu, persistent settings window, telemetry toggle, auto-update UI.

#### Stage 2: Yet to be Done
- **Hold-to-talk:** Push-to-talk keyup detection using `uiohook-napi` (currently tap-to-toggle only).
- **Microphone input selector:** UI dropdown allowing users to select their preferred mic rather than relying on OS default.
- **Auditory cues:** Subtle, professional chimes on record-start and transcribe-complete.

#### Stage 3: Blockers
- **End-user machine QA:** Testing across non-English Windows locales and different active window permissions (admin cmd, protected fields).

---

### Dynamic 7: Web Application & Customer Portal
*Public marketing, pricing, self-serve checkout, user dashboard.*

- **Current Rating:** `1.0 / 10` (10%) — *Major missing component*
- **Projected Next Phase Rating:** `7.5 / 10` (75%)
- **Quoted Increase:** **+6.5 points (+65%)**

#### Stage 1: Already Done
- **Product architecture & flow definition:** Web-to-desktop handoff sequence defined in system plan.

#### Stage 2: Yet to be Done
- **Create Next.js frontend (`apps/web`):**
  - High-converting landing page with audio before/after audio samples.
  - Pricing page with Razorpay Checkout modal integration.
  - User dashboard displaying current month minutes used, renewal date, and active devices.
  - Deep-link auth callback (`monkeyai://auth?token=...`) to log into the desktop app with one click.

#### Stage 3: Blockers
- **No codebase created:** `apps/web` has not yet been initialized in the workspace.

---

### Dynamic 8: Packaging, Distribution & Updates
*Binary packaging, installer generation, auto-updates, code signing.*

- **Current Rating:** `6.5 / 10` (65%)
- **Projected Next Phase Rating:** `9.2 / 10` (92%)
- **Quoted Increase:** **+2.7 points (+27%)**

#### Stage 1: Already Done
- **Installer verified:** Windows NSIS installer (`monkey.ai-0.1.0-win-x64.exe`, ~80MB) successfully built.
- **Auto-updater:** `electron-updater` configured to query GitHub Releases (`SagnikMandal121/monkey.ai`).
- **Release workflow:** `.github/workflows/release.yml` automated on git tag `v*` with multi-platform matrix.
- **macOS config:** Hardened runtime and plist entitlements in place.

#### Stage 2: Yet to be Done
- **Replace placeholder icon:** Substitute `build/icon.png` with official high-res brand artwork.
- **macOS real runner verification:** Verify notarization pipeline on GitHub macOS runners.

#### Stage 3: Blockers
- **Code Signing Certificates (CRITICAL FOR GTM):**
  - **Windows:** EV Code Signing Certificate required to prevent Windows Defender SmartScreen ("Unknown Publisher / Windows protected your PC") warning.
  - **macOS:** Apple Developer Account ID & App-Specific Password required for Apple Notarization (prevents Gatekeeper from blocking execution).

---

### Dynamic 9: Operations, Observability, Privacy & Compliance
*Crash reporting, telemetry, cloud logs, Indian data protection compliance.*

- **Current Rating:** `4.0 / 10` (40%)
- **Projected Next Phase Rating:** `8.0 / 10` (80%)
- **Quoted Increase:** **+4.0 points (+40%)**

#### Stage 1: Already Done
- **Crash reporting scaffold:** Sentry integration written in desktop app, disabled by default with user opt-in consent.
- **Zero audio persistence:** Audio buffers are received in memory or temporary files, transcribed, and immediately unlinked/destroyed.

#### Stage 2: Yet to be Done
- **Backend observability:** Structured JSON request logging, APM metrics (Datadog or OpenTelemetry), latency breakdown (ASR vs LLM vs Network).
- **Alerting:** Automated alerts on provider failure (Sarvam 5xx/402 credit exhaustion) and payment webhook drops.
- **Legal documentation:**
  - Terms of Service & Privacy Policy published.
  - DPDP (Digital Personal Data Protection Act - India) compliance declaration.
  - Explicit customer disclosure on voice processing providers.

#### Stage 3: Blockers
- **Sentry DSN:** Needed in `.env` for crash reporting.
- **Public legal URLs:** Required for payment gateway approval and app distribution.

---

## 3. Clear Autonomy Boundaries: Work Allocation

To maximize development velocity without unnecessary blockers, work is strictly bifurcated into what can be completed autonomously by the agent versus what requires your direct action.

### A. What Can Be Done Autonomously (Next Phase)
1. **Database Layer:** Implement Prisma with Postgres adapter and migrate `services/api` from `MemoryStore` to `PostgresStore`.
2. **Web Application Foundation:** Scaffold `apps/web` with Next.js, Tailwind CSS, landing page, pricing table, and deep-link protocol handler.
3. **Desktop Audio Device Picker:** Add input device selection to the Electron settings panel.
4. **API Containerization & Deploy Prep:** Write production multi-stage Dockerfiles and deployment manifests.
5. **Eval Harness Expansion:** Build mock Hinglish audio evaluation scripts and report generator.

---

### B. What Requires Your Manual Input & Action

| Item | What is Needed | Why it is Needed |
|---|---|---|
| **PostgreSQL Database** | Database URL connection string (Neon, Supabase, or AWS) | Replaces the ephemeral in-memory store so user accounts and minutes survive restarts. |
| **Razorpay Live Credentials** | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Enables real monetary transactions and subscription upgrades. |
| **Windows Code Signing Cert** | EV Certificate (`CSC_LINK` base64 + `CSC_KEY_PASSWORD`) | Removes Microsoft SmartScreen malware warnings on downloaded installers. |
| **Apple Developer Account** | `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` | Codesigns and notarizes macOS DMG files for Gatekeeper approval. |
| **Official Brand Assets** | 512×512 PNG app icon | Replaces the generated green placeholder icon across window titlebars and installers. |
| **Sentry DSN** | Sentry Project DSN | Activates live error tracking for the desktop client and backend API. |

---

## 4. Next Phase Action Plan (Path to 86% Production Readiness)

The immediate next phase focuses on **Architecture Hardening, Persistence & Onboarding Shell**:

1. **Phase Objective:**
   - Eliminate data loss risk by connecting a production database.
   - Deliver customer acquisition & checkout surface via `apps/web`.
   - Complete audio input flexibility and UX polish in the desktop client.

2. **Milestones & Deliverables:**
   - **M1:** Prisma + PostgreSQL adapter replacing `MemoryStore` in `services/api`.
   - **M2:** Next.js web application (`apps/web`) with pricing, login, and deep-link launcher.
   - **M3:** Desktop microphone device selection and hold-to-talk prototype.
   - **M4:** Automated release build triggered with branded icons and notarization placeholders.

3. **Target Completion Rating:**
   - **Overall Readiness:** Increases from **55% → 86%** (+31%).

---

## 5. Immediate Zero-Dependency Steps & Rating Impact

**Definition:** steps implementable **now, in-repo**, with **no new external dependency** — no accounts, certificates, API keys, hosting, SMS/email providers, app-store/AEM accounts, hardware, or legal counsel. Only code/config/docs using existing tooling (Node, npm deps already installed, Fastify/Electron/React, plain HTML, GitHub Actions YAML).

### 5.1 Projected score after all zero-dependency steps

| Dynamic | Current | Zero-dep target | Δ (aspect) | ≈ Overall contribution |
|---|---:|---:|---:|---:|
| 1. Core Speech & Cleanup Engine | 8.5 | 9.0 | +0.5 | +0.06 |
| 2. Backend API & Microservices | 7.0 | 8.2 | +1.2 | +0.13 |
| 3. Database & State Persistence | 3.0 | 7.5 | +4.5 | +0.50 |
| 4. Authentication & Security | 6.0 | 8.0 | +2.0 | +0.22 |
| 5. Billing, Entitlements & Metering | 6.5 | 7.0 | +0.5 | +0.06 |
| 6. Desktop Client & UX | 7.5 | 8.8 | +1.3 | +0.14 |
| 7. Web Application & Portal | 1.0 | 5.0 | +4.0 | +0.44 |
| 8. Packaging, Distribution & Updates | 6.5 | 7.5 | +1.0 | +0.11 |
| 9. Ops, Observability & Compliance | 4.0 | 6.5 | +2.5 | +0.28 |
| **OVERALL (mean)** | **5.5 / 10 (55%)** | **7.5 / 10 (75%)** | **+2.0 avg** | **+1.94 / +20 pts** |

### 5.2 Steps (all zero external dependency) with estimated rating increase

| ID | Step | Dynamic | Est. aspect Δ | Est. overall Δ |
|---|---|---|---:|---:|
| **A1** | **`FileStore`** behind the existing `Store` interface: JSON file in a data dir, atomic write (tmp+rename), loaded on boot; swap into `buildApp`. Fixes restart data loss (users/devices/usage/subs survive). | Persistence | +4.0 | **+0.44** |
| **A2** | Corruption-safe load (backup + recover), `DATA_PATH` env, startup sweep of stale `monkey-*.wav` temp files. | Persistence | +0.5 | +0.06 |
| **B1** | **Zero-dep static portal** served by the API (plain HTML/CSS/JS, no framework): landing, pricing, subscribe button calling existing `/v1/billing/checkout`, `/billing` upgrade, install/download CTA. | Web | +3.0 | **+0.33** |
| **B2** | **Deep-link auth**: desktop registers `monkeyai://`, `POST /v1/auth/deeplink` exchanges a one-time code → device token; portal "Open app" button. | Web | +1.0 | +0.11 |
| **C1** | **Electron hardening**: strict CSP meta in renderer; deny `setWindowOpenHandler`/`will-navigate`; disable devtools in packaged builds; `app.requestSingleInstanceLock()` (fixes duplicate hotkey conflicts). | Auth/Security | +0.7 | +0.08 |
| **C2** | **Input validation**: zod on transcribe form fields (mode/style/instruction/dictionary size), audio WAV magic-byte + size check, multipart field/piece caps. | Auth/Security | +0.6 | +0.07 |
| **C3** | **Token revocation**: store revoked device ids; `GET /v1/devices` + `DELETE /v1/devices/:id`; middleware rejects revoked; desktop "sign out all". | Auth/Security | +0.4 | +0.04 |
| **C4** | **Webhook idempotency + replay window**: store processed event ids; reject events older than a timestamp window. | Auth/Security | +0.3 | +0.03 |
| **D1** | **Structured logs + request IDs**: JSON lines with method/path/status/latency; per-request id echoed in errors; ASR vs cleanup timing split. | Ops/Obs | +0.9 | +0.10 |
| **D2** | **Metrics endpoint**: in-process counters + `GET /v1/metrics` (requests, errors, 402s, provider failures/degraded, p50/p95); log-threshold alerts documented. | Ops/Obs | +0.9 | +0.10 |
| **D3** | **Compliance drafts**: `TERMS.md`, `PRIVACY.md` (audio deleted after request; subprocessors Sarvam/OpenAI/Deepgram; opt-in telemetry; DPDP note), `SECURITY.md` contact. *(Templates; counsel review still external.)* | Ops/Obs | +0.7 | +0.08 |
| **E1** | **UX polish**: first-run onboarding (server → sign in → test hotkey), usage/quota display from `/v1/me`, copy button, actionable error mapping, disable Record when signed out. | Desktop/UX | +0.8 | +0.09 |
| **E2** | **Microphone selector**: `enumerateDevices()` dropdown + remembered `deviceId` (Web Audio, no new dep). | Desktop/UX | +0.3 | +0.03 |
| **E3** | **Audio cues**: start/stop/done tones generated via WebAudio oscillator (no assets/deps). | Desktop/UX | +0.2 | +0.02 |
| **F1** | **API resilience**: fail-fast env validation at boot (`SARVAM_API_KEY`, `JWT_SECRET` in prod), graceful SIGTERM/SIGINT close, `unhandledRejection`/`uncaughtException` handlers. | Backend API | +0.5 | +0.06 |
| **F2** | **API hardening**: CORS allowlist config, body/multipart limits, detailed `/v1/health` (storage mode, provider configured). | Backend API | +0.4 | +0.04 |
| **F3** | **Deploy prep files only**: `Dockerfile`, `.dockerignore`, `fly.toml`/`render.yaml` templates, `.env.production.example`. *(Hosting account is external.)* | Backend API | +0.3 | +0.03 |
| **G1** | **Prompt/edge tests**: number/₹/name/mixed-script cases, `dictionary.sounds_like` parsing, snapshot tests for all 3 modes × 4 styles. | Engine | +0.3 | +0.03 |
| **G2** | **Eval fixtures**: committed `manifest` + synthetic text fixtures + scorer unit tests (real-audio corpus still external). | Engine | +0.2 | +0.02 |
| **H1** | **Release polish**: CHANGELOG, version-bump helper, release-notes template, CI artifact verification, `workflow_dispatch` dry-run. | Packaging | +1.0 | +0.11 |
| **I1** | **Billing edges**: `subscription.pending` / `payment.failed` / `subscription.cancelled` handlers, entitlement reconciliation endpoint, idempotency (shared with C4). *(Checkout endpoints `/v1/billing/subscribe`, `/v1/billing/checkout`, and `/billing` already exist.)* | Billing | +0.5 | +0.06 |

### 5.3 Cumulative score progression (implementing in this order)

| Wave | Steps | Overall (/10) | On 100-scale | Gain |
|---|---|---:|---:|---:|
| Start | — | 5.6 | 56% | — |
| 1 | A1–A2 (file persistence) | 6.1 | 61% | **+6** |
| 2 | B1–B2 (static portal + deep-link) | 6.5 | 65% | +4 |
| 3 | D1–D3 (logs, metrics, legal drafts) | 6.8 | 68% | +3 |
| 4 | C1–C4 (security hardening + idempotency) | 7.0 | 70% | +2 |
| 5 | E1–E3 (UX polish, mic picker, tones) | 7.1 | 71% | +1 |
| 6 | F1–F3 (API resilience + deploy prep) | 7.3 | 73% | +2 |
| 7 | H1 (release polish) | 7.4 | 74% | +1 |
| 8 | G1–G2 (engine tests/fixtures) | 7.4 | 74% | +0.5 |
| 9 | I1 (billing edge handlers) | 7.5 | 75% | +0.5 |
| **Total** | | **7.5** | **75%** | **+20 pts** |

### 5.4 What remains above 75% (still blocked on external inputs)

| Item | External requirement | Dynamic | Est. uplift |
|---|---|---|---|
| Prisma + PostgreSQL | DB connection string / hosted Postgres | Persistence | +1.0 |
| Live Razorpay | Live keys + plan + public HTTPS webhook | Billing | +1.5–1.8 |
| Code-signing / notarization | Windows EV cert; Apple Developer + notarization | Packaging | +1.5–2.0 |
| macOS runner verify | A Mac / macOS CI run | Packaging / Desktop | +0.5–1.0 |
| Real Hinglish eval corpus | 40–80 recorded clips + references | Engine | +0.5–1.0 |
| Sentry DSN / APM | Monitoring account | Ops | +0.5–1.0 |
| Magic-link / OAuth | Email provider or OAuth app creds | Auth | +0.5–0.8 |
| Legal review | Counsel review of ToS/Privacy/DPDP | Compliance | +0.5–1.0 |
| Brand icon | Design asset | Packaging | minor |

### 5.5 Acceptance & no-regression gate for every step
- `npm run typecheck` → exit 0.
- `npm test` → all green (currently 51; new tests added for A1 file-store persistence, C2 validation, C4 idempotency, D2 metrics, E2/E3 pure helpers).
- `npm run build` → green; desktop `dist-electron` + renderer bundle OK.
- No new secrets in git; `.env` remains ignored.
- Local app still launches and the hotkey→mic→transcribe→paste loop works on Windows.
