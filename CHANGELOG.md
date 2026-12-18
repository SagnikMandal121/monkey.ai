# Changelog

All notable changes to monkey.ai are documented here. Format follows Keep a Changelog; versions use SemVer.

## [0.1.0] - 2026-11-29

### Added
- Hinglish / Indian-accent dictation engine: Sarvam Dictate hero provider (ASR + cleanup in one call), fallbacks for Sarvam STT / OpenAI / Deepgram, retries/timeouts, audio guards, WER + filler eval harness.
- Fastify API: device-token auth, `/v1/transcribe`, usage metering + fair-use cap, Razorpay billing + webhooks, device revocation (`/v1/devices`), metrics (`/v1/metrics`), static web portal (`/`, `/billing`, `/download`).
- Electron desktop app (Windows + macOS): global hotkey with fallbacks, recording overlay, 16 kHz mono WAV capture, cross-platform auto-paste, `monkeyai://` deep links, auto-update via GitHub Releases.
- Persistent JSON `FileStore` (`DATA_PATH`, atomic writes), structured JSON request logs + request IDs, dependency-free CORS allowlist, production env fail-fast validation.
- Deploy templates (`Dockerfile`, `fly.toml`, `render.yaml`, `.env.production.example`) and legal drafts (`TERMS.md`, `PRIVACY.md`, `SECURITY.md`).
- Desktop UX: onboarding checklist, usage/quota display, copy button, microphone selector, WebAudio cues, "Sign out all".
- Billing edges: pending/payment-failed/cancelled handling, entitlement reconciliation endpoint, webhook idempotency + replay window.
- Engine tests/fixtures: `sounds_like` dictionary parsing, prompt edge tests, synthetic eval fixtures.
