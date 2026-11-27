import { getConfig } from './config';
import { transcribe } from './asr';
import { cleanup } from './cleanup';
import { dictate } from './providers/sarvam-dictate';
import type { PipelineResult, TranscribeOptions } from './types';

export * from './types';
export { getConfig } from './config';
export { cleanup, buildSystemPrompt, MODES, STYLES } from './cleanup';
export { transcribe } from './asr';
export { dictate } from './providers/sarvam-dictate';
export { wavDurationSeconds, assertAudioWithinLimits } from './audio';

/**
 * Full pipeline: audio file -> raw transcript -> cleaned text.
 * - sarvam-dictate provider: ASR + cleanup in one call (text = finished, transcript = raw)
 * - other providers: transcribe, then LLM-cleanup
 */
export async function transcribeAndClean(
  filePath: string,
  opts: TranscribeOptions = {}
): Promise<PipelineResult> {
  const cfg = getConfig();

  if (cfg.asrProvider === 'sarvam-dictate') {
    const r = await dictate(filePath, opts);
    if (opts.clean === false) {
      return { raw: r.transcript, cleaned: r.transcript, usage: r.usage };
    }
    return { raw: r.transcript, cleaned: r.text, usage: r.usage };
  }

  const { text: raw } = await transcribe(filePath);
  const cleaned = opts.clean === false ? raw : await cleanup(raw, opts);
  return { raw, cleaned };
}
