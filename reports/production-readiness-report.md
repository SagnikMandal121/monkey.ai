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
