import { countableWords } from '../lexicon/annotate';
import type { Chapter, CompiledPack, Profile, Sentence } from '../types';

export function cognateSet(pack: CompiledPack): Set<string> {
  return new Set(Object.values(pack.lexicon).filter((e) => e.cognate_en).map((e) => e.lemma));
}

export function chapterSentences(ch: Chapter): Sentence[] {
  return ch.scenes.flatMap((s) => [
    ...s.paragraphs.flatMap((p) => p.sentences),
    ...s.choices.flatMap((c) => c.text),
  ]);
}

/**
 * Lemas conhecidos antes do capítulo `index` em um perfil:
 * seed + new_lemmas dos capítulos anteriores + cognatos (todos no perfil en;
 * no perfil base, só os que já apareceram em capítulos anteriores).
 */
export function knownBefore(pack: CompiledPack, index: number, profile: Profile): Set<string> {
  const known = new Set(pack.seed);
  const cognates = cognateSet(pack);
  if (profile === 'en') cognates.forEach((c) => known.add(c));
  for (const ch of pack.chapters.slice(0, index)) {
    ch.new_lemmas.forEach((l) => known.add(l));
    if (profile === 'base') {
      for (const s of chapterSentences(ch)) {
        for (const t of countableWords(s)) if (t.l && cognates.has(t.l)) known.add(t.l);
      }
    }
  }
  return known;
}

/** Lemas conhecidos ao fim do capítulo `index` (inclusive). */
export function knownAfter(pack: CompiledPack, index: number, profile: Profile): Set<string> {
  return knownBefore(pack, index + 1, profile);
}

/** Itens gramaticais liberados antes do capítulo `index`. */
export function grammarBefore(pack: CompiledPack, index: number): Set<string> {
  const out = new Set<string>();
  for (const ch of pack.chapters.slice(0, index)) ch.new_grammar.forEach((g) => out.add(g));
  return out;
}
