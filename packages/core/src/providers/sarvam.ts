import fs from 'node:fs';
import { getConfig, requireKey } from '../config';
import { readJson, fileName } from '../http';
import type { AsrResult } from '../types';
import { fetchWithRetry } from '../retry';

/** Sarvam Speech-to-Text (Saarika). Raw transcript, no cleanup. */
export async function transcribe(filePath: string): Promise<AsrResult> {
  const cfg = getConfig();
  const key = requireKey(cfg.sarvamKey, 'SARVAM_API_KEY');
  const buf = fs.readFileSync(filePath);

  const form = new FormData();
  form.append('file', new Blob([buf], { type: 'audio/wav' }), fileName(filePath));
  form.append('model', cfg.sarvamAsrModel);
  if (cfg.asrLanguage && cfg.asrLanguage !== 'auto') {
    form.append('language_code', cfg.asrLanguage);
  }

  const res = await fetchWithRetry('https://api.sarvam.ai/speech-to-text', {
    method: 'POST',
    headers: { 'api-subscription-key': key },
    body: form,
  });

  const data = await readJson(res);
  return { text: (data.transcript || '').trim(), raw: data };
}
