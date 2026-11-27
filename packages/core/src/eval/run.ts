import fs from 'node:fs';
import path from 'node:path';
import { dictate } from '../providers/sarvam-dictate';
import * as openai from '../providers/openai';
import * as sarvam from '../providers/sarvam';
import * as deepgram from '../providers/deepgram';
import { cleanup } from '../cleanup';
import { wordErrorRate } from './text';
import { fillerRatio } from './score';
import type { CleanupMode } from '../types';

function loadEnv(): void {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!(k in process.env)) process.env[k] = v;
  }
}

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i !== -1 ? process.argv[i + 1] : def;
}

interface Entry {
  audio: string;
  reference_raw?: string;
  reference_cleaned?: string;
}

const RAW_TRANSCRIBERS: Record<string, (f: string) => Promise<{ text: string }>> = {
  openai: openai.transcribe,
  sarvam: sarvam.transcribe,
  deepgram: deepgram.transcribe,
};

async function runOne(
  provider: string,
  file: string,
  mode: CleanupMode
): Promise<{ raw: string; cleaned: string }> {
  if (provider === 'sarvam-dictate') {
    const r = await dictate(file, { mode });
    return { raw: r.transcript, cleaned: r.text };
  }
  const fn = RAW_TRANSCRIBERS[provider];
  if (!fn) throw new Error(`Unknown provider '${provider}'.`);
  const { text } = await fn(file);
  const cleaned = await cleanup(text, { mode });
  return { raw: text, cleaned };
}

interface Row {
  provider: string;
  audio: string;
  wer_raw?: number;
  wer_cleaned?: number;
  filler_ratio?: number;
  error?: string;
}

async function main(): Promise<void> {
  loadEnv();
  const manifestPath = arg('--manifest', 'tests/eval/manifest.json') as string;
  const providers = (arg('--providers', 'sarvam-dictate') as string)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const mode = (arg('--mode', 'english') as CleanupMode) || 'english';
  const outPath = arg('--out', 'tests/eval/report.md') as string;

  if (!fs.existsSync(manifestPath)) {
    console.log(
      `No manifest at ${manifestPath}.\n` +
        `Copy tests/eval/manifest.example.json, record clips, fill references, then rerun:\n` +
        `  npm run eval -- --manifest tests/eval/manifest.json --providers sarvam-dictate,openai`
    );
    return;
  }

  const entries: Entry[] = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const rows: Row[] = [];

  for (const e of entries) {
    for (const p of providers) {
      try {
        const { raw, cleaned } = await runOne(p, e.audio, mode);
        rows.push({
          provider: p,
          audio: e.audio,
          wer_raw: e.reference_raw ? wordErrorRate(e.reference_raw, raw) : undefined,
          wer_cleaned: e.reference_cleaned
            ? wordErrorRate(e.reference_cleaned, cleaned)
            : e.reference_raw
              ? wordErrorRate(e.reference_raw, cleaned)
              : undefined,
          filler_ratio: fillerRatio(cleaned),
        });
      } catch (err) {
        rows.push({ provider: p, audio: e.audio, error: (err as Error).message });
      }
    }
  }

  // Per-provider averages.
  const byProvider = new Map<string, Row[]>();
  for (const r of rows) {
    if (r.error) continue;
    const list = byProvider.get(r.provider) ?? [];
    list.push(r);
    byProvider.set(r.provider, list);
  }
  const avg = (xs: number[]): string =>
    xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(3) : '—';

  const lines: string[] = [];
  lines.push(`# monkey.ai — Hinglish eval (mode: ${mode})`, '');
  lines.push('| Provider | Clips | Avg WER (raw) | Avg WER (cleaned) | Avg filler ratio |');
  lines.push('|---|---|---|---|---|');
  for (const [provider, list] of byProvider) {
    lines.push(
      `| ${provider} | ${list.length} | ${avg(
        list.map((r) => r.wer_raw).filter((x): x is number => x != null)
      )} | ${avg(list.map((r) => r.wer_cleaned).filter((x): x is number => x != null))} | ${avg(
        list.map((r) => r.filler_ratio).filter((x): x is number => x != null)
      )} |`
    );
  }
  const errors = rows.filter((r) => r.error);
  if (errors.length) {
    lines.push('', '**Errors:**', ...errors.map((r) => `- ${r.provider} / ${r.audio}: ${r.error}`));
  }

  const report = lines.join('\n');
  console.log(report);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, report + '\n', 'utf8');
  console.log(`\nWrote ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
