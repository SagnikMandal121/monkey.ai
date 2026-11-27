# Live Test Results — engine + API + billing

Date: 2026-11-27
Clip: `C:\Users\User\Music\clip.wav` (7.66s, Hinglish)
Provider: Sarvam Dictate (real API, real key from `.env`)

## 1. Engine (CLI) — PASS

**Default (English)**
- RAW: `Hello, kya haal chaal mere bhaiyon? Badhiya chal raha hai na baaki sab kuch? Let's go boy, let's go.`
- CLEANED: `Hello, how are you doing, my brothers? Everything else is going well, right? Let's go boy, let's go.`

**Roman Hinglish** — kept Hinglish in Latin script:
- `Hello, kya haal chaal mere bhaiyon? Badhiya chal raha hai na baaki sab kuch? Let's go boy, let's go.`

**Devanagari** — Hindi script:
- `हेलो, क्या हाल चाल मेरे भाइयों? बढ़िया चल रहा है ना बाकी सब कुछ? लेट्स गो बॉय, लेट्स गो।`

Assessment: ASR captured Hinglish accurately; English translation natural; modes map correctly. (One clip only — broader eval set still recommended.)

## 2. API end-to-end — PASS
- `GET /v1/health` → `{"ok":true,"service":"monkey-api","version":"0.1.0"}`
- `POST /v1/auth/device` → token
- `POST /v1/transcribe` (multipart) →
  `{"raw":"Hello, kya haal chaal mere bhaiyon? ...","cleaned":"Hello, how are you doing, my brothers? ...","usage":{"seconds":7.66,"provider":"sarvam-dictate"}}`
- `GET /v1/me` → `plan=free, minutesUsed=0.13, minutesRemaining=59.87`

## 3. Billing entitlement (signed webhook) — PASS
- `POST /v1/webhooks/razorpay` (valid HMAC signature) → `{"received":true}`
- `GET /v1/me` → `plan=pro, minutesIncluded=1000, status=active`

## Still to test (your machine)
- Desktop GUI: `npm run dev:desktop` → hotkey → mic → paste into Notepad (Electron binary now fixed).
- Live Razorpay checkout (needs your sandbox keys + public webhook URL).
