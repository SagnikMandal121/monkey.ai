export type CleanupMode = 'english' | 'roman' | 'devanagari';
export type CleanupStyle = 'default' | 'email' | 'message' | 'notes';

export interface TranscribeOptions {
  /** When false, skip cleanup and return the raw transcript. */
  clean?: boolean;
  mode?: CleanupMode;
  style?: CleanupStyle;
  /** Comma-separated custom vocabulary (names, brands, jargon). */
  dictionary?: string;
  /** Extra instruction, e.g. "reply to this client". */
  instruction?: string;
  /** BCP-47-ish Sarvam language code, e.g. "hi-IN" or "auto". */
  languageCode?: string;
}

/** Raw result from a plain ASR provider (no cleanup). */
export interface AsrResult {
  text: string;
  raw: unknown;
}

export interface Usage {
  audio_duration_s?: number;
  provider?: string;
  [key: string]: unknown;
}

/** Result from the Sarvam Dictate provider: transcript is raw, text is finished. */
export interface DictateResult extends AsrResult {
  transcript: string;
  usage?: Usage;
}

export interface PipelineResult {
  raw: string;
  cleaned: string;
  usage?: Usage;
}
