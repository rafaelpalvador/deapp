import type { Sentence, Token } from '../types';
import { CLAUSE_BOUNDARY, splitSentences, tokenize, type RawToken } from '../text/tokenize';
import { formGrammar, type Lexicon } from './lexicon';

export interface AnnotateIssue {
  kind: 'unknown' | 'ambiguous' | 'forced_missing';
  surface: string;
  sentence: number;
  lemmas?: string[];
}

export interface Annotated {
  sentences: Sentence[];
  issues: AnnotateIssue[];
}

/** Grammar id adicionado automaticamente quando um verbo separável aparece separado. */
export const SEPARATED_VERB_GRAMMAR = 'trennbare_verben';

interface Work {
  tok: Token;
  forced?: string;
  locked?: boolean;
  candidates?: string[];
}

function lookup(lex: Lexicon, surface: string): string[] {
  return lex.exact.get(surface) ?? lex.lower.get(surface.toLowerCase()) ?? [];
}

function toWork(raw: Exclude<RawToken, { type: 'gmark' }>): Work {
  switch (raw.type) {
    case 'word':
      return { tok: { s: raw.s, k: 'w', l: null, ws: raw.ws }, forced: raw.forced };
    case 'name':
      return { tok: { s: raw.s, k: 'n', ws: raw.ws } };
    case 'num':
      return { tok: { s: raw.s, k: '#', ws: raw.ws } };
    case 'punct':
      return { tok: { s: raw.s, k: 'p', ws: raw.ws } };
  }
}

function applyChunks(lex: Lexicon, work: Work[]) {
  for (let i = 0; i < work.length; i++) {
    for (const chunk of lex.chunks) {
      const n = chunk.pattern.length;
      if (i + n > work.length) continue;
      let ok = true;
      for (let j = 0; j < n; j++) {
        const w = work[i + j]!;
        if (w.tok.k !== 'w' || w.forced || w.locked || w.tok.s.toLowerCase() !== chunk.pattern[j]) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const entry = lex.entries[chunk.lemma]!;
      for (let j = 0; j < n; j++) {
        const w = work[i + j]!;
        w.tok.l = chunk.lemma;
        w.locked = true;
        if (j === 0) w.tok.g = [...(entry.grammar ?? [])];
        else w.tok.tail = true;
      }
      i += n - 1;
      break;
    }
  }
}

function applySeparable(lex: Lexicon, work: Work[]) {
  for (let i = 0; i < work.length; i++) {
    const w = work[i]!;
    if (w.tok.k !== 'w' || w.locked || w.forced || !w.candidates || w.candidates.length !== 1) continue;
    const seps = lex.separableByBase.get(w.candidates[0]!);
    if (!seps) continue;

    // última palavra da oração (até a próxima pontuação de fronteira)
    let last = -1;
    for (let j = i + 1; j < work.length; j++) {
      const t = work[j]!.tok;
      if (t.k === 'p' && CLAUSE_BOUNDARY.has(t.s)) break;
      if (t.k === 'w') last = j;
    }
    if (last < 0) continue;
    const particle = work[last]!;
    if (particle.locked || particle.forced) continue;
    const sep = seps.find((e) => e.separable!.prefix.toLowerCase() === particle.tok.s.toLowerCase());
    if (!sep) continue;

    const baseEntry = lex.entries[w.candidates[0]!]!;
    w.tok.l = sep.lemma;
    w.tok.g = [...new Set([...formGrammar(baseEntry, w.tok.s), ...(sep.grammar ?? []), SEPARATED_VERB_GRAMMAR])];
    w.locked = true;
    particle.tok.l = sep.lemma;
    particle.tok.tail = true;
    particle.locked = true;
  }
}

/** Grammar ids das construções verbais detectadas pela posição (não pela forma). */
export const FUTUR_GRAMMAR = 'futur1';
export const PASSIV_GRAMMAR = 'passiv_praesens';
export const PASSIV_PRAETERITUM_GRAMMAR = 'passiv_praeteritum';
export const PLUSQUAMPERFEKT_GRAMMAR = 'plusquamperfekt';
export const KONJUNKTIV2_VERGANGENHEIT_GRAMMAR = 'konjunktiv2_vergangenheit';
const COORDINATORS = new Set(['und', 'oder', 'aber', 'denn', 'sondern']);
const PARTICIPLE_GRAMMAR = ['perfekt_haben', 'perfekt_sein'];
const WERDEN_PRAETERITUM = new Set(['wurde', 'wurdest', 'wurden', 'wurdet']);

/** Qual construção um auxiliar forma com o verbo que fecha a oração. */
function construction(aux: Token, verb: Token): string | null {
  const participle = verb.g?.some((g) => PARTICIPLE_GRAMMAR.includes(g)) ?? false;
  const infinitive = verb.s.toLowerCase() === verb.l!.toLowerCase();
  const ag = aux.g ?? [];
  if (aux.l === 'werden') {
    if (ag.includes('konjunktiv2')) return null; // würde + infinitivo já é Konjunktiv II
    if (WERDEN_PRAETERITUM.has(aux.s.toLowerCase())) return participle ? PASSIV_PRAETERITUM_GRAMMAR : null;
    if (participle) return PASSIV_GRAMMAR;
    return infinitive ? FUTUR_GRAMMAR : null;
  }
  if ((aux.l === 'haben' || aux.l === 'sein') && participle) {
    if (ag.includes('konjunktiv2')) return KONJUNKTIV2_VERGANGENHEIT_GRAMMAR;
    if (ag.includes('praeteritum_sein_haben')) return PLUSQUAMPERFEKT_GRAMMAR;
  }
  return null;
}

/**
 * Tempos compostos detectados pela posição: werden + infinitivo = futur1;
 * werden/wurde + particípio = passiva; hatte/war + particípio = Plusquamperfekt;
 * hätte/wäre + particípio = Konjunktiv II do passado. O verbo principal precisa
 * fechar a oração ("Ich werde morgen fahren." / "…, weil ich fahren werde."),
 * senão "Es wird dunkel, und wir gehen nach Hause" viraria futuro.
 */
function detectCompoundTenses(lex: Lexicon, work: Work[]) {
  const clauses: Work[][] = [[]];
  for (const w of work) {
    const t = w.tok;
    if (t.k === 'p' && CLAUSE_BOUNDARY.has(t.s)) clauses.push([]);
    else if (t.k === 'w' && !t.tail && COORDINATORS.has(t.s.toLowerCase()) && !t.g?.length) clauses.push([]);
    else if (t.k === 'w' && !t.tail) clauses[clauses.length - 1]!.push(w);
  }
  const isVerb = (w: Work | undefined) => !!w?.tok.l && lex.entries[w.tok.l]?.pos === 'verb';
  for (const words of clauses) {
    for (let i = words.length - 1; i >= 0; i--) {
      const aux = words[i]!;
      if (aux.tok.l !== 'werden' && aux.tok.l !== 'haben' && aux.tok.l !== 'sein') continue;
      // verbo que fecha a oração; se o próprio auxiliar fecha (subordinada), o anterior
      const last = words.length - 1;
      const v = aux === words[last] ? words[last - 1] : words[last];
      if (!v || v === aux || !isVerb(v)) continue;
      const id = construction(aux.tok, v.tok);
      if (!id) continue;
      aux.tok.g = [...new Set([...(aux.tok.g ?? []), id])];
      break;
    }
  }
}

/** Anota um texto: orações, tokens com lema e gramática, e problemas encontrados. */
export function annotate(text: string, lex: Lexicon): Annotated {
  const issues: AnnotateIssue[] = [];
  const sentences: Sentence[] = [];

  splitSentences(tokenize(text)).forEach((rawSentence, si) => {
    const marks: string[] = [];
    const work: Work[] = [];
    for (const raw of rawSentence) {
      if (raw.type === 'gmark') marks.push(...raw.ids);
      else work.push(toWork(raw));
    }

    // 1) lemas forçados e candidatos
    for (const w of work) {
      if (w.tok.k !== 'w') continue;
      if (w.forced) {
        const entry = lex.entries[w.forced];
        if (!entry) {
          issues.push({ kind: 'forced_missing', surface: w.tok.s, sentence: si, lemmas: [w.forced] });
        } else {
          w.tok.l = w.forced;
          w.tok.g = formGrammar(entry, w.tok.s);
        }
        w.locked = true;
        continue;
      }
      w.candidates = lookup(lex, w.tok.s);
    }

    // 2) chunks, 3) verbos separáveis
    applyChunks(lex, work);
    applySeparable(lex, work);

    // 4) resolve o resto
    for (const w of work) {
      if (w.tok.k !== 'w' || w.locked) continue;
      const c = w.candidates ?? [];
      if (c.length === 1) {
        w.tok.l = c[0]!;
        w.tok.g = formGrammar(lex.entries[c[0]!]!, w.tok.s);
      } else if (c.length === 0) {
        issues.push({ kind: 'unknown', surface: w.tok.s, sentence: si });
      } else {
        issues.push({ kind: 'ambiguous', surface: w.tok.s, sentence: si, lemmas: c });
      }
    }

    // 5) construções com werden (futuro, passiva)
    detectCompoundTenses(lex, work);

    const tokens = work.map((w) => {
      if (w.tok.g && w.tok.g.length === 0) delete w.tok.g;
      return w.tok;
    });
    const g = new Set<string>(marks);
    tokens.forEach((t) => t.g?.forEach((x) => g.add(x)));
    sentences.push({ tokens, g: [...g] });
  });

  return { sentences, issues };
}

/** Palavras "contáveis" de uma oração: palavras que não são cauda de chunk/separável. */
export function countableWords(sentence: Sentence): Token[] {
  return sentence.tokens.filter((t) => t.k === 'w' && !t.tail);
}

/** Reconstrói o texto de exibição a partir dos tokens. */
export function renderText(sentences: Sentence[]): string {
  return sentences
    .flatMap((s) => s.tokens)
    .map((t) => t.s + (t.ws ? ' ' : ''))
    .join('')
    .trim();
}
