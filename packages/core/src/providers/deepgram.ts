import fs from 'node:fs';
import { getConfig, requireKey } from '../config';
import { readJson } from '../http';
import type { AsrResult } from '../types';
import { fetchWithRetry } from '../retry';

export async function transcribe(filePath: string): Promise<AsrResult> {
  const cfg = getConfig();
  const key = requireKey(cfg.deepgramKey, 'DEEPGRAM_API_KEY');
  const buf = fs.readFileSync(filePath);

  const lang = String(cfg.asrLanguage || '').split('-')[0] || 'multi';

  const qs = new URLSearchParams({
    model: cfg.deepgramModel,
    smart_format: 'true',
    punctuate: 'true',
    language: lang,
  });

  const res = await fetchWithRetry(`https://api.deepgram.com/v1/listen?${qs.toString()}`, {
    method: 'POST',
    headers: {
      Authorization: `Token ${key}`,
      'Content-Type': 'audio/wav',
    },
    body: buf,
  });

  const data = await readJson(res);
  const alt =
    data?.results?.channels?.[0]?.alternatives?.[0];

  return { text: (alt?.transcript || '').trim(), raw: data };
}
