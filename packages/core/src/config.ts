import type { CleanupMode, CleanupStyle } from './types';

function env(name: string, fallback?: string): string | undefined {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
}

export interface Config {
  asrProvider: string;
  llmProvider: string;

  openaiKey?: string;
  sarvamKey?: string;
  deepgramKey?: string;

  openaiAsrModel: string;
  sarvamAsrModel: string;
  deepgramModel: string;
  sarvamDictateModel?: string;

  asrLanguage: string;
  asrPrompt?: string;

  llmModel: string;

  defaultMode: CleanupMode;
  defaultStyle: CleanupStyle;
  dictionary: string;
}

export function getConfig(): Config {
  return {
    asrProvider: env('ASR_PROVIDER', 'sarvam-dictate') as string,
    llmProvider: env('LLM_PROVIDER', 'openai') as string,

    openaiKey: env('OPENAI_API_KEY'),
    sarvamKey: env('SARVAM_API_KEY'),
    deepgramKey: env('DEEPGRAM_API_KEY'),

    openaiAsrModel: env('OPENAI_ASR_MODEL', 'gpt-4o-transcribe') as string,
    sarvamAsrModel: env('SARVAM_ASR_MODEL', 'saarika:v2.5') as string,
    deepgramModel: env('DEEPGRAM_MODEL', 'nova-3') as string,
    sarvamDictateModel: env('SARVAM_DICTATE_MODEL'),

    asrLanguage: env('ASR_LANGUAGE', 'auto') as string,
    asrPrompt: env('ASR_PROMPT'),

    llmModel: env('LLM_MODEL', 'gpt-4o-mini') as string,

    defaultMode: (env('CLEANUP_MODE', 'english') as CleanupMode) || 'english',
    defaultStyle: (env('CLEANUP_STYLE', 'default') as CleanupStyle) || 'default',
    dictionary: env('CUSTOM_DICTIONARY', '') as string,
  };
}

export function requireKey(value: string | undefined, which: string): string {
  if (!value) {
    throw new Error(`Missing ${which}. Add it to your .env file (see .env.example).`);
  }
  return value;
}
