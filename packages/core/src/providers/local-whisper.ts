import type { AsrResult } from '../types';

/**
 * Local whisper.cpp sidecar — planned for the offline/privacy tier (P6).
 * Not implemented yet; kept as a typed placeholder so the provider
 * interface is complete.
 */
export async function transcribe(_filePath: string): Promise<AsrResult> {
  throw new Error(
    'local-whisper provider is not implemented yet (planned in phase P6).'
  );
}
