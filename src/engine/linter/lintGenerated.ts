import { annotate, countableWords } from '../lexicon/annotate';
import type { Lexicon } from '../lexicon/lexicon';
import type { Sentence } from '../types';

export interface GeneratedContext {
  /** Lemas que o jogador já conhece (whitelist). */
  known: Set<string>;
  /** Itens gramaticais liberados. */
  grammar: Set<string>;
  /** Palavras por fala (null = livre). */
  maxWords: number | null;
  /** Lemas fora da whitelist tolerados nesta fala. */
  newWordBudget: number;
  /** Nomes próprios permitidos (personagens, cidade), sem @. */
  names?: Set<string>;
}

export interface GeneratedLint {
  ok: boolean;
  sentences: Sentence[];
  wordCount: number;
  /** Formas que nem existem no léxico do pacote (reprovam sempre). */
  unknownForms: string[];
  /** Lemas do léxico que o jogador ainda não conhece (viram clicáveis). */
  newLemmas: string[];
  grammarViolations: string[];
  tooLong: boolean;
  /** Motivos em português, prontos para o prompt de regeneração. */
  reasons: string[];
}

/**
 * Valida um texto gerado pela IA (fala de NPC, microcena) contra o léxico do
 * pacote e o estado do jogador. É a garantia real do nível: o prompt só ajuda.
 */
export function lintGenerated(text: string, lexicon: Lexicon, ctx: GeneratedContext): GeneratedLint {
  const names = ctx.names ?? new Set<string>();
  const { sentences, issues } = annotate(text, lexicon);

  // palavras desconhecidas que são nomes permitidos viram tokens de nome
  const unknownForms = new Set<string>();
  for (const s of sentences) {
    for (const t of s.tokens) {
      if (t.k === 'w' && t.l === null && names.has(t.s)) {
        t.k = 'n';
        delete t.l;
      }
    }
  }
  for (const i of issues) {
    if (!names.has(i.surface)) unknownForms.add(i.surface);
  }

  const newLemmas = new Set<string>();
  const grammarViolations = new Set<string>();
  let wordCount = 0;
  for (const s of sentences) {
    for (const t of countableWords(s)) {
      wordCount++;
      if (t.l && !ctx.known.has(t.l)) newLemmas.add(t.l);
    }
    s.g.forEach((g) => { if (!ctx.grammar.has(g)) grammarViolations.add(g); });
  }

  const tooLong = ctx.maxWords !== null && wordCount > ctx.maxWords;
  const reasons: string[] = [];
  if (unknownForms.size) reasons.push(`Palavras fora do vocabulário do jogo: ${[...unknownForms].join(', ')}.`);
  if (newLemmas.size > ctx.newWordBudget) {
    reasons.push(`Palavras que o jogador ainda não conhece: ${[...newLemmas].join(', ')} (máximo ${ctx.newWordBudget}).`);
  }
  if (grammarViolations.size) reasons.push(`Gramática acima do nível: ${[...grammarViolations].join(', ')}.`);
  if (tooLong) reasons.push(`Fala com ${wordCount} palavras; o máximo é ${ctx.maxWords}.`);

  return {
    ok: reasons.length === 0,
    sentences,
    wordCount,
    unknownForms: [...unknownForms],
    newLemmas: [...newLemmas],
    grammarViolations: [...grammarViolations],
    tooLong,
    reasons,
  };
}
