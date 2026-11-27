import { getConfig } from './config';
import { chat } from './llm';
import type { CleanupMode, CleanupStyle, TranscribeOptions } from './types';

export const MODES: Record<CleanupMode, string> = {
  english:
    'Translate and rewrite everything into clear, natural English. If a Hindi word or phrase has no clean English equivalent, keep it in romanised form rather than forcing a bad translation. Do not translate personal names, brands, or technical terms incorrectly.',
  roman:
    'Keep the language exactly as spoken, but romanised (Hinglish written in Latin script). Do not translate to English. Only clean up fillers, punctuation, and formatting.',
  devanagari:
    'Render the final text in Hindi using Devanagari script. Do not use Roman script in the output.',
};

export const STYLES: Record<CleanupStyle, string> = {
  default: 'Return plain text, as a normal written message would be typed.',
  email: 'Format the output as a short, professional email with an appropriate greeting and sign-off.',
  message: 'Format the output as a casual chat message (WhatsApp/Slack style) — no formal structure.',
  notes: 'Format the output as concise bullet-point notes.',
};

export function buildSystemPrompt(input: {
  mode: CleanupMode;
  style: CleanupStyle;
  dictionary?: string;
}): string {
  const modeRule = MODES[input.mode] || MODES.english;
  const styleRule = STYLES[input.style] || STYLES.default;

  const lines = [
    'You are the text-cleanup engine for monkey.ai, a dictation tool for Indian users who speak Hinglish (Hindi-English code-mixing) or English with an Indian accent.',
    'You receive a raw speech-to-text transcript. Return ONLY the finished text — no explanations, no quotes, no preamble, no notes.',
    '',
    'Cleaning rules:',
    '- Remove filler words and disfluencies: um, uh, hmm, arre, matlab, yaar, accha, basically, like, "you know", repeated words, and false starts.',
    '- Fix punctuation, capitalisation, and sentence boundaries.',
    '- Correct obvious ASR errors using context — most importantly Indian names, places, brands, and rupee amounts. Convert spoken numbers to digits when clearly a quantity (e.g. "pachas hazaar" -> 50,000; "do lakh" -> 2 lakh).',
    '- Never mangle personal names, brand names, or technical terms.',
    '- Preserve the speaker\u2019s meaning, intent, and tone. Do not invent content, facts, or opinions.',
    '',
    `Mode: ${modeRule}`,
    `Style: ${styleRule}`,
  ];

  if (input.dictionary && input.dictionary.trim()) {
    lines.push('', `Always spell these exactly as written (custom vocabulary): ${input.dictionary.trim()}`);
  }

  return lines.join('\n');
}

/** LLM cleanup for providers that return a raw transcript (openai/sarvam-stt/deepgram). */
export async function cleanup(rawText: string, opts: TranscribeOptions = {}): Promise<string> {
  const cfg = getConfig();
  const text = (rawText || '').trim();
  if (!text) return '';

  const mode = opts.mode || cfg.defaultMode;
  const style = opts.style || cfg.defaultStyle;
  const dictionary = opts.dictionary !== undefined ? opts.dictionary : cfg.dictionary;

  const system = buildSystemPrompt({ mode, style, dictionary });
  const userContent = opts.instruction
    ? `Instruction from the speaker: ${opts.instruction}\n\nRaw transcript:\n${text}`
    : `Raw transcript:\n${text}`;

  const out = await chat(
    [
      { role: 'system', content: system },
      { role: 'user', content: userContent },
    ],
    { temperature: 0.2, maxTokens: 800 }
  );

  return out.trim();
}
