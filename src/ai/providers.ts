// Chamada de chat para cada tipo de provedor. Uma só interface: texto de
// sistema + mensagens → texto. Erros viram AIError com mensagem em português.

import { baseOf, modelOf, provider, type AIConfig } from './config';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatRequest {
  system: string;
  messages: ChatMessage[];
  /** Pede saída em JSON (quando o provedor suporta). */
  json?: boolean;
  /** Tokens de saída. */
  maxTokens?: number;
  signal?: AbortSignal;
}

export type AIErrorKind = 'auth' | 'model' | 'rate' | 'network' | 'refusal' | 'other';

export class AIError extends Error {
  constructor(public kind: AIErrorKind, message: string) {
    super(message);
  }
}

const MESSAGES: Record<AIErrorKind, string> = {
  auth: 'Chave de API recusada. Confira a chave nas Configurações.',
  model: 'Modelo não encontrado. Escolha outro nas Configurações.',
  rate: 'Limite de uso atingido. Espere um pouco e tente de novo.',
  network: 'Sem conexão com o provedor de IA.',
  refusal: 'O modelo se recusou a responder.',
  other: 'Erro do provedor de IA.',
};

function httpError(status: number, detail = ''): AIError {
  const kind: AIErrorKind = status === 401 || status === 403 ? 'auth' : status === 404 ? 'model' : status === 429 ? 'rate' : 'other';
  return new AIError(kind, `${MESSAGES[kind]}${kind === 'other' ? ` (HTTP ${status}) ${detail.slice(0, 160)}` : ''}`);
}

async function request(url: string, init: RequestInit): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new AIError('network', MESSAGES.network);
  }
  if (!res.ok) throw httpError(res.status, await res.text().catch(() => ''));
  return res.json();
}

// ---------------------------------------------------------------------------
// Anthropic (SDK oficial)

async function anthropicClient(c: AIConfig) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  return { Anthropic, client: new Anthropic({ apiKey: c.apiKey.trim(), dangerouslyAllowBrowser: true }) };
}

async function anthropicChat(c: AIConfig, r: ChatRequest): Promise<string> {
  const { Anthropic, client } = await anthropicClient(c);
  try {
    const msg = await client.beta.messages.create(
      {
        model: modelOf(c),
        max_tokens: r.maxTokens ?? 4000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        // falas curtas: pouco raciocínio, resposta rápida
        output_config: { effort: 'low' },
        system: r.system,
        messages: r.messages,
      },
      { signal: r.signal },
    );
    if (msg.stop_reason === 'refusal') throw new AIError('refusal', MESSAGES.refusal);
    return msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  } catch (e) {
    if (e instanceof AIError) throw e;
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new AIError('auth', MESSAGES.auth);
    if (e instanceof Anthropic.NotFoundError) throw new AIError('model', MESSAGES.model);
    if (e instanceof Anthropic.RateLimitError) throw new AIError('rate', MESSAGES.rate);
    if (e instanceof Anthropic.APIUserAbortError) throw Object.assign(new Error('abort'), { name: 'AbortError' });
    if (e instanceof Anthropic.APIConnectionError) throw new AIError('network', MESSAGES.network);
    if (e instanceof Anthropic.APIError) throw new AIError('other', `${MESSAGES.other} (${e.status ?? '?'}) ${e.message.slice(0, 160)}`);
    throw e;
  }
}

async function anthropicModels(c: AIConfig): Promise<string[]> {
  const { client } = await anthropicClient(c);
  const out: string[] = [];
  for await (const m of client.models.list()) out.push(m.id);
  return out;
}

// ---------------------------------------------------------------------------
// Gemini (REST)

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';

async function geminiChat(c: AIConfig, r: ChatRequest): Promise<string> {
  const data = await request(`${GEMINI}/models/${encodeURIComponent(modelOf(c))}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': c.apiKey.trim() },
    signal: r.signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: r.system }] },
      contents: r.messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      generationConfig: {
        maxOutputTokens: r.maxTokens ?? 4000,
        ...(r.json ? { responseMimeType: 'application/json' } : {}),
      },
    }),
  }) as { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[] };
  const cand = data.candidates?.[0];
  if (!cand) throw new AIError('refusal', MESSAGES.refusal);
  return (cand.content?.parts ?? []).map((p) => p.text ?? '').join('');
}

async function geminiModels(c: AIConfig): Promise<string[]> {
  const data = await request(`${GEMINI}/models?pageSize=200`, { headers: { 'x-goog-api-key': c.apiKey.trim() } }) as {
    models?: { name: string; supportedGenerationMethods?: string[] }[];
  };
  return (data.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''));
}

// ---------------------------------------------------------------------------
// OpenAI-compatível (OpenAI, Groq, OpenRouter, Mistral, DeepSeek, Ollama…)

function openaiHeaders(c: AIConfig): Record<string, string> {
  const h: Record<string, string> = { 'content-type': 'application/json' };
  if (c.apiKey.trim()) h.authorization = `Bearer ${c.apiKey.trim()}`;
  return h;
}

async function openaiChat(c: AIConfig, r: ChatRequest): Promise<string> {
  const data = await request(`${baseOf(c)}/chat/completions`, {
    method: 'POST',
    headers: openaiHeaders(c),
    signal: r.signal,
    body: JSON.stringify({
      model: modelOf(c),
      max_tokens: r.maxTokens ?? 4000,
      messages: [{ role: 'system', content: r.system }, ...r.messages],
      ...(r.json && c.provider !== 'ollama' && c.provider !== 'custom' ? { response_format: { type: 'json_object' } } : {}),
    }),
  }) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? '';
}

async function openaiModels(c: AIConfig): Promise<string[]> {
  const data = await request(`${baseOf(c)}/models`, { headers: openaiHeaders(c) }) as { data?: { id: string }[] };
  return (data.data ?? []).map((m) => m.id);
}

// ---------------------------------------------------------------------------

export function chat(c: AIConfig, r: ChatRequest): Promise<string> {
  switch (provider(c.provider).kind) {
    case 'anthropic': return anthropicChat(c, r);
    case 'gemini': return geminiChat(c, r);
    default: return openaiChat(c, r);
  }
}

export async function listModels(c: AIConfig): Promise<string[]> {
  const kind = provider(c.provider).kind;
  const list = kind === 'anthropic' ? await anthropicModels(c) : kind === 'gemini' ? await geminiModels(c) : await openaiModels(c);
  return [...new Set(list)].sort();
}

/** Escolhe um modelo da lista pela preferência do provedor. */
export function pickModel(c: AIConfig, models: string[]): string {
  const p = provider(c.provider);
  if (models.includes(p.defaultModel)) return p.defaultModel;
  for (const re of p.modelPrefer ?? []) {
    const m = models.find((x) => re.test(x));
    if (m) return m;
  }
  return models[0] ?? p.defaultModel;
}

/** Teste rápido da configuração. */
export async function testAI(c: AIConfig): Promise<string> {
  const out = await chat(c, {
    system: 'Responda apenas com a palavra "ok".',
    messages: [{ role: 'user', content: 'Teste.' }],
    maxTokens: 2000,
  });
  return out.trim();
}
