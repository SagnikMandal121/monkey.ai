# monkey.ai

**Wispr Flow for Hinglish and Indian-accent English.** Press a hotkey, speak naturally — in Hinglish or English with an Indian accent — and clean, publish-ready text appears at your cursor.

This is a monorepo. The defensible part is the **engine** (Hinglish ASR + cleanup), so it's built and tested framework-free before the desktop shell wraps it.

```
packages/
  core/          # @monkey/core — ASR + cleanup engine (TypeScript)
    src/
      config.ts        env-driven configuration
      http.ts          fetch/json helpers
      asr.ts           ASR dispatcher
      providers/       sarvam-dictate (hero), sarvam, openai, deepgram, local-whisper (stub)
      cleanup.ts       Hinglish cleanup prompt + modes/styles (LLM fallback path)
      index.ts         transcribeAndClean() pipeline
      cli.ts           run the engine on any audio file
```

The desktop app (`apps/desktop`), API (`services/api`) and web dashboard (`apps/web`) land in later phases — see the build plan.

## Engine: the two paths

1. **`sarvam-dictate` (default, recommended).** Sarvam Dictate (`POST /v2/dictate`) does ASR **and** cleanup in one call at ₹0.50/min: strips fillers, punctuates, writes numbers as digits, applies style rules (English / bullets / ₹), honours custom vocabulary, and can emit structured output. `text` = finished, `transcript` = raw.
2. **Raw providers + LLM cleanup.** `sarvam` / `openai` / `deepgram` return a raw transcript, then our `cleanup()` LLM pass polishes it.

Both are exposed through `transcribeAndClean(filePath, opts)`.

## Setup

```bash
cp .env.example .env      # add SARVAM_API_KEY (or another provider key)
npm install
```

## Try the engine

```bash
npm run cli -- path/to/audio.wav                       # default: english, cleaned
npm run cli -- path/to/audio.wav --mode roman
npm run cli -- path/to/audio.wav --style email
npm run cli -- path/to/audio.wav --no-clean            # raw transcript only
```

## Develop

```bash
npm run typecheck
npm test
npm run build
```

## Output modes & styles

| Mode | Result |
|------|--------|
| `english` (default) | clean natural English; untranslatable Hindi kept romanised |
| `roman` | Hinglish in Latin script, no translation |
| `devanagari` | Hindi in Devanagari |

Styles: `default`, `email`, `message`, `notes`. Custom vocabulary via `CUSTOM_DICTIONARY` (comma-separated).

## Desktop app (`apps/desktop`)

Electron + React. Global hotkey → mic → API `/v1/transcribe` → pasted at your cursor. Windows + macOS.

```bash
npm install
npm run dev:desktop      # builds main + renderer, launches Electron
```

- Default hotkey: **Ctrl/Cmd+Shift+Space** (tap to toggle; a pulsing overlay shows state).
- Set the API URL in Settings and sign in with your email (device token stored via `safeStorage`).
- Paste is cross-platform: PowerShell `SendKeys` on Windows, `osascript` on macOS, `xdotool` on Linux. Use the Settings dropdown for output mode/style and a custom dictionary.

Note: `npm install` must be able to fetch the Electron binary. In CI/sandboxes set `ELECTRON_SKIP_BINARY_DOWNLOAD=1` (typecheck/build still work; the GUI itself needs the real binary locally).

## Roadmap

See `~/.commandcode/plans/monkey-ai-full-plan.md`. Phases: P0 foundations → P1 engine hardening + eval → P2 API → P3 desktop shell → P4 billing → P5 cross-platform/release → P6 offline tier → P7 hardening → P8 launch.
