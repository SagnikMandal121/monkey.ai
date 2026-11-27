# monkey.ai — Manual Testing Guide (do these now)

All commands are PowerShell, run from `X:\monkey.ai`.

## 0. One-time setup
```powershell
cd X:\monkey.ai
copy .env.example .env
notepad .env
```
In `.env`, set at least:
```
SARVAM_API_KEY=your_sarvam_key      # required for real transcription
JWT_SECRET=dev-secret               # any value locally
```

Have a short Hinglish audio clip ready (5–20s, ≤30s). WAV is safest. If you only have .m4a and have ffmpeg:
`ffmpeg -i in.m4a -ar 16000 -ac 1 clip.wav`

---

## 1. Engine test (fastest signal on Hinglish quality)
```powershell
npm run cli -- "C:\path\clip.wav"
npm run cli -- "C:\path\clip.wav" --mode roman
npm run cli -- "C:\path\clip.wav" --style email
npm run cli -- "C:\path\clip.wav" --no-clean
```
Expect: `--- RAW TRANSCRIPT ---` then `--- CLEANED ---`.
- `Missing SARVAM_API_KEY` → .env not saved / wrong folder.
- `clip limit is 30s` → shorten the clip.
**Report:** paste one raw vs cleaned pair; note wrong names/numbers/Hindi words.

---

## 2. API test (real HTTP, end-to-end)
Terminal A:
```powershell
npm run dev:api
```
Expect: `monkey-api listening on http://0.0.0.0:8080`.

Terminal B:
```powershell
# health
Invoke-RestMethod http://127.0.0.1:8080/v1/health

# device token
$auth = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8080/v1/auth/device -ContentType 'application/json' -Body '{"email":"test@example.com"}'
$token = $auth.token

# transcribe (curl.exe, not the PowerShell alias)
curl.exe -s -X POST http://127.0.0.1:8080/v1/transcribe -H "Authorization: Bearer $token" -F "file=@C:\path\clip.wav" -F "mode=english"

# account + usage
Invoke-RestMethod http://127.0.0.1:8080/v1/me    -Headers @{Authorization="Bearer $token"}
Invoke-RestMethod http://127.0.0.1:8080/v1/usage -Headers @{Authorization="Bearer $token"}
```
Expect: transcribe returns `{ raw, cleaned, usage:{seconds, provider} }`; `/v1/me` shows `plan=free, minutesIncluded=60`; `/v1/usage` seconds > 0.
Note: the in-memory store resets on API restart → the old token becomes invalid; re-run the auth step.

---

## 3. Billing test

### 3a. Without Razorpay keys (sanity only)
```powershell
Invoke-RestMethod http://127.0.0.1:8080/v1/billing/plans
```
Expect `configured: false`.
Open `http://127.0.0.1:8080/billing` in a browser → page renders the ₹499 plan.

### 3b. Entitlement test WITHOUT Razorpay account (recommended first)
Set a webhook secret and restart the API:
```powershell
# in .env add: RAZORPAY_WEBHOOK_SECRET=whsec
# restart API, then:
$env:RAZORPAY_WEBHOOK_SECRET="whsec"
node -e "const c=require('crypto');const body=JSON.stringify({event:'subscription.activated',payload:{subscription:{entity:{id:'sub_test',current_end:Math.floor(Date.now()/1000)+2592000,notes:{email:'test@example.com'}}}}});const sig=c.createHmac('sha256',process.env.RAZORPAY_WEBHOOK_SECRET).update(body).digest('hex');fetch('http://127.0.0.1:8080/v1/webhooks/razorpay',{method:'POST',headers:{'content-type':'application/json','x-razorpay-signature':sig},body}).then(r=>r.text()).then(t=>console.log(t))"
```
Then re-auth with the SAME email and check `/v1/me`:
```powershell
$auth = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8080/v1/auth/device -ContentType 'application/json' -Body '{"email":"test@example.com"}'
Invoke-RestMethod http://127.0.0.1:8080/v1/me -Headers @{Authorization="Bearer $($auth.token)"}
```
Expect `entitlement.plan = pro`, `minutesIncluded = 1000`.

### 3c. Full live Razorpay (later, needs account + public webhook)
- Razorpay dashboard (test mode): create a ₹499 monthly **plan** → copy plan id.
- `.env`: set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_PLAN_ID`, `RAZORPAY_WEBHOOK_SECRET`; restart API.
- Expose your API: `ngrok http 8080` → copy `https://…` URL.
- Razorpay → Webhooks → add `https://<ngrok>/v1/webhooks/razorpay`, secret = `RAZORPAY_WEBHOOK_SECRET`, events: `subscription.*`.
- Open `/billing`, subscribe, pay with a Razorpay **test card** (from their docs), confirm the subscription and that `/v1/me` flips to pro via the webhook.

---

## 4. Desktop app test (Windows)
Terminal A: API running (`npm run dev:api`).
Terminal B:
```powershell
npm run dev:desktop
```
The app window opens (Electron is fixed: v31.7.7).
1. Allow microphone: Windows **Settings → Privacy & security → Microphone → Let desktop apps access your microphone**.
2. Settings: Server `http://127.0.0.1:8080`; sign in with `test@example.com`.
3. Click into **Notepad**, press **Ctrl+Shift+Space**, say a Hinglish sentence (~5s), press **Ctrl+Shift+Space** again.
4. Expect: overlay pill ("Listening…" → "Transcribing…"), then the cleaned text pasted at the cursor in Notepad.
5. Try the output dropdowns (Clean English / Roman / Devanagari; Plain / Chat / Email / Notes) and the dictionary field.

Checks:
- Clipboard is restored to what it was before dictation.
- If paste keystroke fails, text stays on the clipboard (copy-only fallback).
Troubleshooting:
- "Not signed in" → sign in after the API is up.
- "Invalid or expired token" → API restarted (in-memory store); sign in again.
- Transcribe errors about Sarvam → set `SARVAM_API_KEY` in `.env`, restart API.
- Hotkey does nothing → another app may own Ctrl+Shift+Space; change it in Settings.
- Tray icon may look blank (placeholder) — expected.

---

## What to report back
1. Engine: one raw vs cleaned sample; accuracy problems (names, numbers, script).
2. API: do health/auth/transcribe/usage all return as expected?
3. Billing: does 3b flip the plan to pro? (3c optional, later.)
4. Desktop: did hotkey → mic → paste work in Notepad? Any errors/friction?
