import { getConfig, requireKey } from './config';
import { readJson } from './http';
import { fetchWithRetry } from './retry';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  provider?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

export async function chat(messages: ChatMessage[], opts: ChatOptions = {}): Promise<string> {
  const cfg = getConfig();
  const provider = opts.provider || cfg.llmProvider;

  if (provider === 'sarvam') return sarvamChat(messages, opts);
  if (provider === 'openai') return openaiChat(messages, opts);
  throw new Error(`Unknown LLM_PROVIDER '${provider}'. Use openai or sarvam.`);
}

async function openaiChat(messages: ChatMessage[], opts: ChatOptions): Promise<string> {
  const cfg = getConfig();
  const key = requireKey(cfg.openaiKey, 'OPENAI_API_KEY');
  const res = await fetchWithRetry('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: opts.model || cfg.llmModel,
      messages,
      temperature: opts.temperature ?? 0.2,
      max_tokens: opts.maxTokens ?? 800,
    }),
  });
  return extractContent(await readJson(res));
}

async function sarvamChat(messages: ChatMessage[], opts: ChatOptions): Promise<string> {
  const cfg = getConfig();
  const key = requireKey(cfg.sarvamKey, 'SARVAM_API_KEY');
  const res = await fetchWithRetry('https://api.sarvam.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: opts.model || 'sarvam-m',
      messages,
      temperature: opts.temperature ?? 0.2,
      max_tokens: opts.maxTokens ?? 800,
    }),
  });
  return extractContent(await readJson(res));
}

function extractContent(data: any): string {
  const msg = data?.choices?.[0]?.message;
  if (!msg) throw new Error('LLM returned no message content.');
  return typeof msg.content === 'string' ? msg.content : '';
}
