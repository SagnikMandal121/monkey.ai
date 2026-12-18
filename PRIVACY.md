# Privacy Policy — monkey.ai

> **DRAFT TEMPLATE — not legal advice.** Review with counsel and complete placeholders (`[LEGAL ENTITY]`, `[CONTACT EMAIL]`, `[EFFECTIVE DATE]`) before launch. Intended to align with India's Digital Personal Data Protection Act, 2023 (DPDP Act); confirm applicability with counsel.

**Last updated:** [EFFECTIVE DATE]

## 1. Overview
monkey.ai converts speech to text using AI models. We collect the minimum data needed to run your account, meter usage, bill you, and keep the Service secure. **We do not store your audio recordings.** Audio is processed transiently and deleted immediately after transcription.

## 2. Data we collect
- **Account data:** email address.
- **Device data:** device name, device id, creation and last-seen timestamps.
- **Usage data:** seconds of audio transcribed, provider used, monthly usage totals, subscription status (plan, status, period dates).
- **Diagnostic data (optional):** crash reports / error telemetry only if you opt in via the app setting.
- **Server logs:** request metadata (method, path, status, latency, request id) for security and reliability. Logs do not include audio content.

## 3. Audio handling
- Audio is sent from the desktop app to our API over TLS, then forwarded to the configured transcription provider.
- The API writes the audio to a temporary file for the duration of the request only and deletes it in a `finally` block. Stale temporary files are swept on startup.
- We do not retain, listen to, or build a library of your recordings.

## 4. Third-party processors / subprocessors
Depending on configuration, audio and/or text may be processed by:
- **Sarvam AI** (India) — default transcription + cleanup (Dictate).
- **OpenAI** — optional transcription / cleanup provider.
- **Deepgram** — optional transcription provider.
- **Razorpay** — payment processing (we do not receive or store full card details).
- **Sentry** — optional crash reporting, only with your consent.

Each provider processes data under its own terms. We configure the Service so provider API keys remain on our servers and never reach the desktop client.

## 5. Purpose and legal basis
We use personal data to: provide the Service; meter fair-use and entitlements; process payments; prevent abuse and secure the Service; provide support; and comply with legal obligations. Under the DPDP Act, processing is based on your consent and/or legitimate uses permitted by law.

## 6. Retention
- Account, device, usage, and subscription records: retained while your account is active and for a reasonable period afterwards to meet legal, tax, and accounting obligations.
- Audio: deleted immediately after the transcription request completes.
- Logs: retained for a limited operational period.

## 7. Security
- Provider keys live only on our servers.
- Device tokens are signed (HMAC-SHA256) and stored encrypted on the desktop via the OS keystore (Electron `safeStorage`).
- Transport uses HTTPS/TLS.
- No method of transmission or storage is fully secure; report suspected issues per `SECURITY.md`.

## 8. Your rights
Subject to applicable law (including the DPDP Act), you may request access to, correction of, or deletion of your personal data, withdraw consent, or raise a grievance by contacting [CONTACT EMAIL]. You can sign out/remove devices in the app. Account deletion removes your account record; limited records may be retained where required by law.

## 9. Children
The Service is not intended for children under 18. We do not knowingly collect data from children.

## 10. International transfers
Some processing providers may operate outside India. Where data is transferred internationally, we take steps required by applicable law; provider selection is documented above.

## 11. Changes
We will post updates here and notify material changes by email or in-product. Continued use after the effective date means acceptance.

## 12. Contact / Grievance Officer
[LEGAL ENTITY]
[ADDRESS]
[CONTACT EMAIL]
