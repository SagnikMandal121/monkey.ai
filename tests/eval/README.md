# Hinglish eval set

The eval harness scores ASR + cleanup quality across providers so we can pick a default with evidence, and catch regressions when swapping models.

## 1. Record clips

Record **40–80 short clips** (5–20s each) covering the real distribution:

- Pure English with an Indian accent
- Pure Hindi
- Hinglish code-switching (the main case)
- Names, brands, rupee amounts, dates, phone numbers
- Background noise, fast speech, long dictation

Save as 16 kHz mono WAV under `tests/eval/clips/`.

## 2. Write the manifest

Copy `manifest.example.json` → `manifest.json` and fill one row per clip:

```json
{ "audio": "tests/eval/clips/01.wav", "reference_raw": "um kal main...", "reference_cleaned": "I'll go..." }
```

- `reference_raw` — what was literally said (for ASR WER).
- `reference_cleaned` — the ideal finished text (for cleanup quality). Optional but valuable.

## 3. Run

Set `SARVAM_API_KEY` (and `OPENAI_API_KEY` / `DEEPGRAM_API_KEY` if comparing) in `.env`, then:

```bash
npm run eval -- --manifest tests/eval/manifest.json --providers sarvam-dictate,openai,sarvam,deepgram
npm run eval -- --mode roman
```

Output: a markdown table (avg WER raw/cleaned, filler ratio) printed and written to `tests/eval/report.md`. Lower WER and lower filler ratio are better.

The harness is resilient: per-clip/per-provider errors are collected and reported, so missing keys don't abort the whole run.
