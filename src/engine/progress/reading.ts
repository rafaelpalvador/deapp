import { countableWords } from '../lexicon/annotate';
import type { Paragraph, Scene } from '../types';
import type { HintLevel, MemoryEvent } from './memory';

/** Lemas distintos (palavras contáveis) de um parágrafo, na ordem em que aparecem. */
export function paragraphLemmas(p: Paragraph): string[] {
  const out: string[] = [];
  for (const s of p.sentences) {
    for (const t of countableWords(s)) if (t.l && !out.includes(t.l)) out.push(t.l);
  }
  return out;
}

export type TouchLookup = (paragraphId: string, lemma: string) => 0 | HintLevel;

/**
 * Eventos de memória ao sair de uma cena: um evento por lema e por parágrafo
 * (repetir a palavra no mesmo parágrafo não conta como exposição extra).
 * Sem toque → "pass"; com toque → "hint" no nível mais alto usado.
 */
export function sceneEvents(chapterId: string, scene: Scene, touched: TouchLookup): { lemma: string; event: MemoryEvent }[] {
  const out: { lemma: string; event: MemoryEvent }[] = [];
  for (const p of scene.paragraphs) {
    const ctx = `${chapterId}/${p.id}`;
    for (const lemma of paragraphLemmas(p)) {
      const level = touched(p.id, lemma);
      out.push({ lemma, event: level ? { type: 'hint', level, ctx } : { type: 'pass', ctx } });
    }
  }
  return out;
}
