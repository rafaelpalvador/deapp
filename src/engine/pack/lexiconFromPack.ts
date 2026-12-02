import { buildLexicon, type Lexicon } from '../lexicon/lexicon';
import type { CompiledPack } from '../types';

/** Reconstrói o índice do léxico a partir de um pacote compilado (uso no app). */
export function lexiconFromPack(pack: CompiledPack): Lexicon {
  return buildLexicon(Object.values(pack.lexicon)).lexicon;
}
