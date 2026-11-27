import { getConfig } from './config';
import type { AsrResult } from './types';
import * as openai from './providers/openai';
import * as sarvam from './providers/sarvam';
import * as deepgram from './providers/deepgram';
import * as localWhisper from './providers/local-whisper';

type Provider = { transcribe(filePath: string): Promise<AsrResult> };

const providers: Record<string, Provider> = {
  openai,
  sarvam,
  deepgram,
  'local-whisper': localWhisper,
};

export async function transcribe(filePath: string): Promise<AsrResult> {
  const cfg = getConfig();
  const provider = providers[cfg.asrProvider];
  if (!provider) {
    throw new Error(
      `Unknown ASR_PROVIDER '${cfg.asrProvider}'. Use one of: ${Object.keys(providers).join(', ')} (or 'sarvam-dictate').`
    );
  }
  return provider.transcribe(filePath);
}
