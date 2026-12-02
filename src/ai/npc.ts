// Turno do NPC (SPEC §9.2): gera → valida no linter → regenera com o motivo
// (até 2×) → senão, fala pré-escrita de reserva.

import { lintGenerated, renderText, type GeneratedContext, type Lexicon, type Sentence } from '../engine';
import type { AIConfig } from './config';
import { parseJsonObject, str } from './json';
import { NOT_UNDERSTOOD, OPENING, retryMessage } from './prompt';
import { AIError, chat, type ChatMessage } from './providers';

export const MAX_REGENERATIONS = 2;

export interface NpcAttempt {
  raw: string;
  reasons: string[];
}

export interface NpcTurnResult {
  /** Fala validada (ou a de reserva). */
  sentences: Sentence[];
  text: string;
  /** Lemas novos para o jogador (aparecem sublinhados e clicáveis). */
  newLemmas: string[];
  recast: string | null;
  end: boolean;
  attempts: NpcAttempt[];
  usedFallback: boolean;
  /** Erro do provedor, se houve (a missão segue com a fala de reserva). */
  error: AIError | null;
  /** Mensagem a guardar no histórico como fala do assistente. */
  historyEntry: string;
}

export interface NpcTurnInput {
  config: AIConfig;
  system: string;
  /** Histórico (jogador = user, NPC = assistant). */
  history: ChatMessage[];
  /** Fala do jogador, ou 'opening' / 'not_understood'. */
  input: string | { kind: 'opening' | 'not_understood' };
  lexicon: Lexicon;
  ctx: GeneratedContext;
  fallback: Sentence[];
  signal?: AbortSignal;
}

export async function runNpcTurn(t: NpcTurnInput): Promise<NpcTurnResult> {
  const userText = typeof t.input === 'string' ? t.input : t.input.kind === 'opening' ? OPENING : NOT_UNDERSTOOD;
  const messages: ChatMessage[] = [...t.history, { role: 'user', content: userText }];
  const attempts: NpcAttempt[] = [];
  let error: AIError | null = null;

  for (let i = 0; i <= MAX_REGENERATIONS; i++) {
    let raw: string;
    try {
      raw = await chat(t.config, { system: t.system, messages, json: true, signal: t.signal });
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      error = e instanceof AIError ? e : new AIError('other', (e as Error).message);
      break;
    }
    const obj = parseJsonObject(raw);
    const reply = str(obj?.reply);
    if (!reply) {
      const reasons = ['A resposta não era um JSON com o campo "reply".'];
      attempts.push({ raw, reasons });
      messages.push({ role: 'assistant', content: raw }, { role: 'user', content: retryMessage(reasons) });
      continue;
    }
    const lint = lintGenerated(reply, t.lexicon, t.ctx);
    attempts.push({ raw, reasons: lint.reasons });
    if (lint.ok) {
      return {
        sentences: lint.sentences,
        text: renderText(lint.sentences),
        newLemmas: lint.newLemmas,
        recast: checkedRecast(str(obj?.recast), t),
        end: obj?.end === true,
        attempts,
        usedFallback: false,
        error: null,
        historyEntry: JSON.stringify({ reply, end: obj?.end === true }),
      };
    }
    messages.push({ role: 'assistant', content: raw }, { role: 'user', content: retryMessage(lint.reasons) });
  }

  const text = renderText(t.fallback);
  return {
    sentences: t.fallback,
    text,
    newLemmas: [],
    recast: null,
    end: false,
    attempts,
    usedFallback: true,
    error,
    historyEntry: JSON.stringify({ reply: text, end: false }),
  };
}

/** O recast também é texto da IA: só passa se o linter aprovar (pode ter palavras que o jogador usou). */
function checkedRecast(recast: string | null, t: NpcTurnInput): string | null {
  if (!recast) return null;
  return lintGenerated(recast, t.lexicon, { ...t.ctx, maxWords: null, newWordBudget: 3 }).ok ? recast : null;
}
