// Configuração da IA. A chave fica só no aparelho (Dexie, chave 'ai') e
// nunca entra no backup (SPEC, princípio 5).

import { db } from '../storage/db';

export type ProviderId =
  | 'anthropic' | 'gemini' | 'openai' | 'openrouter' | 'groq' | 'mistral' | 'deepseek' | 'ollama' | 'custom';

export type ProviderKind = 'anthropic' | 'gemini' | 'openai';

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  kind: ProviderKind;
  /** Base da API (OpenAI-compatível). */
  base?: string;
  /** Modelo sugerido quando a lista não pode ser buscada. */
  defaultModel: string;
  /** Preferência na escolha automática (primeiro padrão que casar). */
  modelPrefer?: RegExp[];
  noKey?: boolean;
  editableBase?: boolean;
  note?: string;
}

export const PROVIDERS: ProviderInfo[] = [
  { id: 'anthropic', label: 'Anthropic (Claude)', kind: 'anthropic', defaultModel: 'claude-opus-5-5', modelPrefer: [/opus-5-5/, /opus/, /sonnet/] },
  { id: 'gemini', label: 'Google Gemini', kind: 'gemini', defaultModel: 'gemini-2.5-flash', modelPrefer: [/flash/, /pro/], note: 'Tem cota gratuita.' },
  { id: 'groq', label: 'Groq', kind: 'openai', base: 'https://api.groq.com/openai/v1', defaultModel: 'llama-3.3-70b-versatile', modelPrefer: [/llama/, /qwen/], note: 'Tem cota gratuita e é rápido.' },
  { id: 'openai', label: 'OpenAI', kind: 'openai', base: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini' },
  { id: 'openrouter', label: 'OpenRouter', kind: 'openai', base: 'https://openrouter.ai/api/v1', defaultModel: 'openrouter/auto' },
  { id: 'mistral', label: 'Mistral', kind: 'openai', base: 'https://api.mistral.ai/v1', defaultModel: 'mistral-small-latest' },
  { id: 'deepseek', label: 'DeepSeek', kind: 'openai', base: 'https://api.deepseek.com/v1', defaultModel: 'deepseek-chat' },
  { id: 'ollama', label: 'Ollama (local)', kind: 'openai', base: 'http://localhost:11434/v1', defaultModel: 'llama3.1', noKey: true, editableBase: true },
  { id: 'custom', label: 'Outro (OpenAI-compatível)', kind: 'openai', base: '', defaultModel: '', editableBase: true },
];

export const provider = (id: ProviderId): ProviderInfo => PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0]!;

export interface AIConfig {
  provider: ProviderId;
  apiKey: string;
  model: string;
  baseUrl: string;
  /** Mostra na missão as regenerações e os motivos do linter. */
  debug: boolean;
}

export const AI_SETTINGS_KEY = 'ai';

export const defaultAIConfig = (): AIConfig => ({ provider: 'gemini', apiKey: '', model: '', baseUrl: '', debug: false });

export async function loadAIConfig(): Promise<AIConfig> {
  const row = await db.settings.get(AI_SETTINGS_KEY);
  return { ...defaultAIConfig(), ...(row?.value as Partial<AIConfig> | undefined) };
}

export async function saveAIConfig(c: AIConfig): Promise<void> {
  await db.settings.put({ key: AI_SETTINGS_KEY, value: c });
}

/** A IA está pronta para uso? */
export function aiReady(c: AIConfig | null): c is AIConfig {
  if (!c) return false;
  const p = provider(c.provider);
  if (!p.noKey && !c.apiKey.trim()) return false;
  if (p.editableBase && !(c.baseUrl || p.base)) return false;
  return true;
}

export const modelOf = (c: AIConfig) => c.model.trim() || provider(c.provider).defaultModel;
export const baseOf = (c: AIConfig) => (c.baseUrl.trim() || provider(c.provider).base || '').replace(/\/+$/, '');
