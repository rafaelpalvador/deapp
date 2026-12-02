// Microcena de reciclagem gerada pela IA (SPEC §10): 80–150 palavras com os
// lemas da fila → lintGenerated → regenera até 2× → senão, a pré-escrita.

import {
  allowedForms, countableWords, lintGenerated,
  type CompiledPack, type GeneratedContext, type Lexicon, type Paragraph,
} from '../engine';
import type { AIConfig } from './config';
import { parseJsonObject } from './json';
import { retryMessage } from './prompt';
import { chat, type ChatMessage } from './providers';

export interface GeneratedMicro {
  paragraphs: Paragraph[];
  covered: string[];
  attempts: { raw: string; reasons: string[] }[];
}

const MAX_REGENERATIONS = 2;

export function microPrompt(pack: CompiledPack, ctx: GeneratedContext, lemmas: string[]): string {
  const forms = allowedForms(pack, ctx.known);
  const names = [...(ctx.names ?? [])].join(', ');
  return [
    'Você escreve microcenas para um jogo de leitura em alemão (nível A1). A protagonista é Ana, que mora em Leipzig.',
    'Escreva uma cena curta e simpática do dia a dia, de 80 a 120 palavras, em 3 a 5 parágrafos curtos, no presente.',
    `A cena precisa usar estas palavras (de preferência 2 vezes cada): ${lemmas.join(', ')}.`,
    `Use SOMENTE estas palavras (exatamente nestas formas), além de números e destes nomes: ${names}.`,
    forms.join(', '),
    'Frases curtas (no máximo 10 palavras). Diálogos entre aspas „…“ são bem-vindos. Nada de passado ou subordinadas.',
    'Responda APENAS com JSON: {"paragraphs": ["parágrafo 1", "parágrafo 2", "…"]}',
  ].join('\n');
}

export async function generateMicro(
  config: AIConfig,
  pack: CompiledPack,
  lexicon: Lexicon,
  ctx: GeneratedContext,
  lemmas: string[],
  signal?: AbortSignal,
): Promise<GeneratedMicro | null> {
  const system = microPrompt(pack, ctx, lemmas);
  const messages: ChatMessage[] = [{ role: 'user', content: '(Escreva a cena.)' }];
  const attempts: GeneratedMicro['attempts'] = [];
  const lintCtx = { ...ctx, maxWords: null, newWordBudget: 0 };
  const minCover = Math.min(3, lemmas.length);

  for (let i = 0; i <= MAX_REGENERATIONS; i++) {
    let raw: string;
    try {
      raw = await chat(config, { system, messages, json: true, signal });
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      return null;
    }
    const list = parseJsonObject(raw)?.paragraphs;
    const texts = Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string' && !!x.trim()) : [];
    const reasons: string[] = [];
    const paragraphs: Paragraph[] = [];
    const used = new Set<string>();
    let words = 0;
    if (!texts.length) reasons.push('A resposta não era um JSON com "paragraphs".');
    texts.forEach((t, pi) => {
      const r = lintGenerated(t, lexicon, lintCtx);
      if (!r.ok) reasons.push(`Parágrafo ${pi + 1}: ${r.reasons.join(' ')}`);
      words += r.wordCount;
      r.sentences.forEach((s) => countableWords(s).forEach((tok) => { if (tok.l) used.add(tok.l); }));
      paragraphs.push({ id: `gen.p${pi + 1}`, sentences: r.sentences });
    });
    const covered = lemmas.filter((l) => used.has(l));
    if (texts.length && covered.length < minCover) reasons.push(`Use mais destas palavras: ${lemmas.filter((l) => !used.has(l)).join(', ')}.`);
    if (texts.length && words < 40) reasons.push(`A cena tem só ${words} palavras; escreva de 80 a 120.`);
    attempts.push({ raw, reasons });
    if (!reasons.length) return { paragraphs, covered, attempts };
    messages.push({ role: 'assistant', content: raw }, { role: 'user', content: retryMessage(reasons) });
  }
  return null;
}
