export interface TranscribeOpts {
  mode?: string;
  style?: string;
  dictionary?: string;
  instruction?: string;
  languageCode?: string;
}

export interface Transcript {
  raw: string;
  cleaned: string;
  usage: { audio_duration_s?: number; provider?: string; [k: string]: unknown };
}

export type Transcriber = (audioPath: string, opts: TranscribeOpts) => Promise<Transcript>;

/** Default: run the @monkey/core engine (Sarvam Dictate or fallback providers). */
export const coreTranscriber: Transcriber = async (audioPath, opts) => {
  const core = await import('@monkey/core');
  const r = await core.transcribeAndClean(audioPath, opts as any);
  return { raw: r.raw, cleaned: r.cleaned, usage: r.usage ?? {} };
};
