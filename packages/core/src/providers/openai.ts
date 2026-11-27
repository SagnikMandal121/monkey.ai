import fs from 'node:fs';
import { getConfig, requireKey } from '../config';
import { readJson, fileName } from '../http';
import type { AsrResult } from '../types';
import { fetchWithRetry } from '../retry';

export async function transcribe(filePath: string): Promise<AsrResult> {
  const cfg = getConfig();
  const key = requireKey(cfg.openaiKey, 'OPENAI_API_KEY');
  const buf = fs.readFileSync(filePath);

  const form = new FormData();
  form.append('file', new Blob([buf], { type: 'audio/wav' }), fileName(filePath));
  form.append('model', cfg.openaiAsrModel);
  if (cfg.asrPrompt) form.append('prompt', cfg.asrPrompt);

  const res = await fetchWithRetry('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });

  const data = await readJson(res);
  return { text: (data.text || '').trim(), raw: data };
}
