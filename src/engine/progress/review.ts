// Flashcards de revisão (SPEC §10.1): fila pela curva do esquecimento e frases do próprio livro.
import { applyEvent, retention, type ItemMemory, type ReviewGrade } from './memory';
import type { CompiledPack, Sentence } from '../types';

/** Revisar quando a lembrança estimada cai abaixo disto. */
export const REVIEW_TARGET = 0.85;

export interface ReviewItem {
  id: string;
  retention: number;
  priority: number;
}

export interface ReviewOptions {
  target?: number;
  limit?: number;
  /** Só lemas destes (ex.: os do léxico; a memória também guarda itens gramaticais). */
  only?: (id: string) => boolean;
}

/**
 * Cartões para hoje: palavras já encontradas cuja lembrança caiu abaixo da meta,
 * ou que deram trabalho (fricção). Primeiro as mais esquecidas.
 */
export function reviewQueue(mems: Iterable<ItemMemory>, now: number, opts: ReviewOptions = {}): ReviewItem[] {
  const target = opts.target ?? REVIEW_TARGET;
  const out: ReviewItem[] = [];
  for (const m of mems) {
    if (m.stability <= 0 || (opts.only && !opts.only(m.id))) continue;
    const r = retention(m, now);
    if (r >= target && m.friction < 1.5) continue;
    out.push({ id: m.id, retention: r, priority: (1 - r) + 0.15 * m.friction });
  }
  out.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  return opts.limit ? out.slice(0, opts.limit) : out;
}

/** Em quantos dias a lembrança cai de novo para a meta, depois desta nota. */
export function nextReviewDays(m: ItemMemory, grade: ReviewGrade, now: number, target = REVIEW_TARGET): number {
  const after = applyEvent(m, { type: 'review', grade, ctx: 'preview' }, now);
  return -after.stability * Math.log(target);
}

/** Orações do livro (até o capítulo indicado) em que o lema aparece: o "verso" do cartão. */
export function lemmaExamples(pack: CompiledPack, lemma: string, upToIndex: number, max = 3): Sentence[] {
  const out: Sentence[] = [];
  for (const ch of pack.chapters) {
    if (ch.index > upToIndex) break;
    for (const sc of ch.scenes) {
      for (const p of sc.paragraphs) {
        for (const s of p.sentences) {
          if (s.tokens.some((t) => t.l === lemma)) {
            out.push(s);
            if (out.length >= max) return out;
            break; // uma oração por parágrafo: contextos variados
          }
        }
      }
    }
  }
  return out;
}
