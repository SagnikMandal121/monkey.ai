# monkey.ai — P3 (finish) + P4 Report

Generated: 2026-11-27
Scope: completed remaining P3 polish, built P4 (Razorpay billing + entitlements + billing page), and verified everything.

---

## TL;DR

- **All code builds and all tests pass:** `typecheck` exit 0, **51/51 tests across 16 files**, full `npm run build` (core + api + desktop) exit 0.
- **P4 billing works at runtime:** plan endpoint returns `{priceInr:499, minutesIncluded:1000, configured:true}`, `/billing` page serves 200, `/v1/health` ok.
- **Blocked only on you:** live Razorpay keys/plan + outbound webhook URL, and real Windows/macOS GUI verification (Electron binary + mic/paste). No code blockers left.

---

## Phase status

| Phase | Status | Notes |
|---|---|---|
| P0 Foundations | ✅ Done | monorepo, TS core, CI |
| P1 Engine hardening + eval | ✅ Done | retry/timeout/guards, eval harness |
| P2 Backend API | ✅ Done | Fastify, auth, transcribe, metering, rate limit |
| P3 Desktop shell | ✅ Built / ⚠️ GUI verify pending | own Electron app; logic unit-tested |
| P4 Billing + entitlements | ✅ Done (sandbox/test) | Razorpay module, webhook, billing page |
| P5 Signing/release | ⛔ Not started | needs Windows cert + Apple Developer |
| P6 Offline tier | ⛔ Not started | |
| P7 Hardening/ops | ⛔ Not started | needs hosting/domain |
| P8 Launch | ⛔ Not started | needs brand/pricing/legal |

---

## What was done this session

### P3 polish (finished the section-B gaps)
- **Clipboard restore:** `pasteText` reads the prior clipboard, pastes, then restores it after a short delay — the user's clipboard is no longer clobbered.
- **Copy-only fallback:** if the OS paste keystroke fails (e.g. PowerShell/osascript unavailable), the cleaned text is left on the clipboard and the app returns `pasted:false` (overlay flashes an error). No silent data loss.
- **Desktop app remains full-featured** from prior work: tray, settings window, always-on-top overlay, global hotkey (`Ctrl/Cmd+Shift+Space`, tap-to-toggle), mic→16 kHz mono WAV, API client, token stored via `safeStorage`, cross-platform paste (Win `SendKeys` / macOS `osascript` / Linux `xdotool`).

### P4 Billing + entitlements (new)
`services/api`:
- **`billing/razorpay.ts`** — `RazorpayBilling` service: create subscription (returns Razorpay hosted `short_url`), verify webhook signature (HMAC-SHA256, `timingSafeEqual`), apply events to entitlements.
- **Webhook handling with raw bodies** — the API now captures the raw JSON body so Razorpay signatures verify byte-for-byte.
- **Entitlements wired** — `subscription.activated|charged|authenticated` → `plan:pro, minutesIncluded:1000, status:active`; `cancelled|halted|completed` → `status:canceled`. `/v1/me` and the transcribe fair-use cap already read this subscription.
- **A minimal web billing page** at `GET /billing` (₹499 / up to 1,000 min, Razorpay checkout start via `POST /v1/billing/checkout`).

### API surface (P4 additions)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/v1/billing/plans` | — | price, included minutes, configured flag |
| POST | `/v1/billing/subscribe` | Bearer | start subscription for signed-in user |
| POST | `/v1/billing/checkout` | — | start hosted checkout for an email (web) |
| POST | `/v1/webhooks/razorpay` | signature | activate/cancel entitlements |
| GET | `/billing` | — | minimal billing page |

Environment variables: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PLAN_ID`, `PLAN_PRICE_INR` (default 499), `PLAN_MINUTES` (default 1000).

---

## Verification (evidence)

- `npm run typecheck` → **exit 0** (core + api + desktop main + desktop renderer).
- `npx vitest run` → **51 passed / 51** across 16 files. New this session: billing service (signature verify, create-subscription, applyEvent), billing integration (signed webhook → `/v1/me` shows `pro`, bad signature → 400, plans/billing page), paste restore + copy-only fallback.
- `npm run build` → **exit 0** (core tsc, api tsc, desktop main tsc, vite renderer bundle 147 kB).
- **Runtime smoke** of compiled API: `/v1/billing/plans` = `{priceInr:499,minutesIncluded:1000,configured:true}`, `/billing` = 200 (contains "monkey.ai Pro"), `/v1/health` ok.

---

## What needs YOUR input (code is not blocking; these are the real gates)

1. **Razorpay credentials + plan** — create a ₹499 monthly plan in the Razorpay dashboard; provide `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_PLAN_ID`, and a `RAZORPAY_WEBHOOK_SECRET`. Set the webhook URL to `https://<your-api-domain>/v1/webhooks/razorpay` (events: subscription.*). Until then billing runs in "not configured" state and tests use sandbox/dummy keys.
2. **Deploy the API + public webhook URL** — needed for Razorpay to call back (P5/P7).
3. **Real GUI verification on Windows + macOS** — launch `npm run dev:desktop`, confirm hotkey, mic permission (macOS needs `NSMicrophoneUsageDescription` + Accessibility for paste), and paste into Notepad/Chrome/Slack. The sandbox couldn't run Electron (binary download incomplete).
4. **Code-signing** — Windows EV cert + Apple Developer account for P5 (avoid SmartScreen/notarization issues).
5. **Brand assets** — final app icon (`.ico`/`.icns`/PNG) for tray/installer; currently a placeholder/empty tray icon.
6. **Optional product decision** — keep tap-to-toggle or add hold-to-talk (needs a native `uiohook` dependency).

---

## How to run locally

```bash
# API (billing configured when env set; Sarvam key for real transcription)
$env:SARVAM_API_KEY="..."; $env:JWT_SECRET="dev"
$env:RAZORPAY_KEY_ID="..."; $env:RAZORPAY_KEY_SECRET="..."; $env:RAZORPAY_PLAN_ID="..."; $env:RAZORPAY_WEBHOOK_SECRET="..."
npm run dev:api

# Desktop app
npm run dev:desktop

# Tests / checks
npm test
npm run typecheck
```

Open `http://127.0.0.1:8080/billing` for the checkout page.

---

## File map (added/changed this session)

```
services/api/src/billing/razorpay.ts        # Razorpay client + webhook verify + entitlement apply
services/api/src/billing/razorpay.test.ts
services/api/src/routes/billing.ts          # plans, subscribe, checkout, webhook, /billing page
services/api/src/billing.integration.test.ts
services/api/src/app.ts                      # raw-body parser, billing wiring
services/api/src/routes/deps.ts              # + billing
apps/desktop/src/main/paste.ts              # clipboard restore + copy-only fallback
apps/desktop/src/main/paste.test.ts
apps/desktop/src/main/main.ts               # paste runtime restore, fallback handling
apps/desktop/src/shared/ipc.ts              # TranscribeResponse.pasted
```

---

## Honest caveats

- Razorpay flows are validated against **mocked/dummy** credentials; no real charge has been run (needs your keys + a linked account).
- P4 web dashboard is a **minimal page served by the API**, not the full Next.js dashboard from the plan — that's a deliberate scope call to keep it tested and shippable now; a richer dashboard can come in P5/P8.
- Desktop GUI (hotkey/mic/paste) is **unit-tested at the logic layer and typechecked**, but not launched on a real desktop in this environment.
