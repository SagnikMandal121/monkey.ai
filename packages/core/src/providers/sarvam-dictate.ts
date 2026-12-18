import fs from 'node:fs';
import { getConfig, requireKey } from '../config';
import { readJson, fileName } from '../http';
import type { CleanupMode, CleanupStyle, DictateResult, TranscribeOptions } from '../types';
import { fetchWithRetry } from '../retry';
import { assertAudioWithinLimits } from '../audio';

/**
 * Sarvam Dictate (POST /v2/dictate) — ASR + cleanup in one call.
 * Returns `text` (finished) and `transcript` (raw). ₹0.50/min.
 * Docs: https://docs.sarvam.ai/api-reference/dictate/clip
 */

interface DictateMapping {
  dictateMode: 'transcribe' | 'codemix' | 'translit' | 'verbatim';
  languageCode: string;
  rules: string;
}

function mapMode(mode: CleanupMode, requestedLanguage?: string): DictateMapping {
  if (mode === 'devanagari') {
    return {
      dictateMode: 'transcribe',
      languageCode: requestedLanguage && requestedLanguage !== 'auto' ? requestedLanguage : 'hi-IN',
      rules: 'Write the text in Hindi using Devanagari script.',
    };
  }
  if (mode === 'roman') {
    return {
      dictateMode: 'translit',
      languageCode: requestedLanguage || 'auto',
      rules: 'Keep the language as spoken, written in Latin letters (Hinglish). Do not translate to English.',
    };
  }
  // english
  return {
    dictateMode: 'translit',
    languageCode: requestedLanguage || 'auto',
    rules: 'Translate everything into clear, natural English. Keep Indian names, brands, and rupee amounts correct.',
  };
}

const STYLE_RULES: Record<CleanupStyle, string> = {
  default: '',
  email: 'Format the result as a short, professional email with a greeting and sign-off.',
  message: 'Format the result as a casual chat message.',
  notes: 'Write the result as concise bullet points.',
};

function composeRules(mapping: DictateMapping, style: CleanupStyle, instruction?: string): string {
  return [mapping.rules, STYLE_RULES[style], instruction].filter(Boolean).join(' ').trim();
}

function parseVocabulary(dictionary?: string): Array<{ word: string }> {
  if (!dictionary) return [];
  return dictionary
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 1000)
    .map((word) => ({ word }));
}

export async function dictate(
  filePath: string,
  opts: TranscribeOptions = {}
): Promise<DictateResult> {
  const cfg = getConfig();
  const key = requireKey(cfg.sarvamKey, 'SARVAM_API_KEY');
  const buf = fs.readFileSync(filePath);
  assertAudioWithinLimits(
    filePath,
    {
      maxBytes: Number(process.env.MAX_AUDIO_BYTES) || 10_000_000,
      maxSeconds: Number(process.env.MAX_CLIP_SECONDS) || 30,
    },
    buf
  );

  const mode = opts.mode || cfg.defaultMode;
  const style = opts.style || cfg.defaultStyle;
  const mapping = mapMode(mode, opts.languageCode || cfg.asrLanguage);
  const rules = composeRules(mapping, style, opts.instruction);

  const form = new FormData();
  form.append('file', new Blob([buf], { type: 'audio/wav' }), fileName(filePath));
  form.append('language_code', mapping.languageCode);
  form.append('mode', mapping.dictateMode);
  form.append('style', JSON.stringify({ preset: 'clean', rules }));

  const vocab = parseVocabulary(opts.dictionary !== undefined ? opts.dictionary : cfg.dictionary);
  if (vocab.length) form.append('vocabulary', JSON.stringify(vocab));
  if (cfg.sarvamDictateModel) form.append('model', cfg.sarvamDictateModel);

  const res = await fetchWithRetry('https://api.sarvam.ai/v2/dictate', {
    method: 'POST',
    headers: { 'api-subscription-key': key },
    body: form,
  });

  const data = await readJson(res);
  return {
    text: (data.text || '').trim(),
    transcript: (data.transcript || '').trim(),
    raw: data,
    usage: {
      ...(data.usage || {}),
      provider: 'sarvam-dictate',
      degraded: data.degraded === true,
    },
  };
}
