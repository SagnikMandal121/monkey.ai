# Security Policy — monkey.ai

## Reporting a vulnerability
If you believe you have found a security issue, please report it privately to **[CONTACT EMAIL]** with:

- a short description of the issue and its impact;
- steps to reproduce (proof-of-concept or request/response);
- affected component (API, desktop app, engine) and version/commit if known;
- your contact details for follow-up.

Please **do not** open a public issue, post details publicly, or access data that is not yours. We aim to acknowledge reports within a reasonable window and to keep you updated on remediation. We do not currently run a paid bounty programme.

## Scope
In scope:
- `services/api` — authentication, token handling, billing webhooks, transcription endpoint, portal.
- `apps/desktop` — Electron main/preload/IPC, token storage, deep links, update flow.
- `packages/core` — provider adapters and prompt handling.

Out of scope: third-party services (Sarvam, OpenAI, Deepgram, Razorpay, GitHub), social engineering, denial-of-service against shared infrastructure, and issues in unsupported/outdated builds.

## Security model (summary)
- Provider API keys are server-side only; the desktop client never holds them.
- Device auth uses signed HS256 tokens; tokens are stored with Electron `safeStorage`.
- Webhook payloads are verified with HMAC-SHA256 and a constant-time comparison.
- Electron renderer runs with `contextIsolation: true` and `nodeIntegration: false`.
- Audio is written to a temp file only for the request and deleted immediately after.
- Production boot validates required secrets and fails fast if missing.

## Hardening roadmap (tracked)
- Content-Security-Policy and navigation lockdown in the renderer (planned).
- Input validation and WAV magic-byte checks on the transcription endpoint (planned).
- Device revocation and webhook idempotency/replay protection (planned).

## Contact
[CONTACT EMAIL]
