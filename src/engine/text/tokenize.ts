// Tokenizador do texto-fonte.
//
// Marcações aceitas no texto:
//   @Leipzig, @Frau_Weber   nome próprio (_ vira espaço na exibição)
//   {auf|aufstehen}          força o lema de uma palavra
//   [[g:perfekt_sein]]       marca itens gramaticais na oração (não aparece)
//   7, 12:30, 3,50           números (não contam na cobertura)

export type RawToken =
  | { type: 'word'; s: string; forced?: string; ws: boolean }
  | { type: 'name'; s: string; ws: boolean }
  | { type: 'num'; s: string; ws: boolean }
  | { type: 'punct'; s: string; ws: boolean }
  | { type: 'gmark'; ids: string[] };

const TOKEN_RE =
  /\{([^|{}]+)\|([^{}]+)\}|\[\[g:([^\]]+)\]\]|@([\p{L}\p{N}_-]+)|(\d+(?:[.,:]\d+)*)|(\p{L}+(?:['’-]\p{L}+)*)|(\s+)|(.)/gu;

export function tokenize(text: string): RawToken[] {
  const out: RawToken[] = [];
  let lastVisible: Exclude<RawToken, { type: 'gmark' }> | null = null;

  for (const m of text.matchAll(TOKEN_RE)) {
    const [, forcedSurface, forcedLemma, gmark, name, num, word, space, other] = m;
    let tok: RawToken | null = null;

    if (forcedSurface !== undefined && forcedLemma !== undefined) {
      tok = { type: 'word', s: forcedSurface.trim(), forced: forcedLemma.trim(), ws: false };
    } else if (gmark !== undefined) {
      out.push({ type: 'gmark', ids: gmark.split(',').map((x) => x.trim()).filter(Boolean) });
      continue;
    } else if (name !== undefined) {
      tok = { type: 'name', s: name.replace(/_/g, ' '), ws: false };
    } else if (num !== undefined) {
      tok = { type: 'num', s: num, ws: false };
    } else if (word !== undefined) {
      tok = { type: 'word', s: word, ws: false };
    } else if (space !== undefined) {
      if (lastVisible) lastVisible.ws = true;
      continue;
    } else if (other !== undefined) {
      tok = { type: 'punct', s: other, ws: false };
    }

    if (tok) {
      out.push(tok);
      lastVisible = tok as Exclude<RawToken, { type: 'gmark' }>;
    }
  }
  return out;
}

const TERMINATORS = new Set(['.', '!', '?', '…']);
const CLOSERS = new Set(['"', '“', '”', '»', '«', '’', "'", ')', '.', '!', '?', '…']);

/** Divide tokens em orações. Aspas e parênteses de fechamento ficam com a oração anterior. */
export function splitSentences(tokens: RawToken[]): RawToken[][] {
  const sentences: RawToken[][] = [];
  let cur: RawToken[] = [];
  let ending = false;

  for (const tok of tokens) {
    if (ending) {
      if (tok.type === 'punct' && CLOSERS.has(tok.s)) {
        cur.push(tok);
        continue;
      }
      if (tok.type === 'gmark') {
        cur.push(tok);
        continue;
      }
      sentences.push(cur);
      cur = [];
      ending = false;
    }
    cur.push(tok);
    if (tok.type === 'punct' && TERMINATORS.has(tok.s)) ending = true;
  }
  if (cur.some((t) => t.type !== 'gmark')) sentences.push(cur);
  else if (cur.length && sentences.length) sentences[sentences.length - 1]!.push(...cur);
  return sentences;
}

/** Pontuação que fecha uma oração (para achar a partícula de verbos separáveis). */
export const CLAUSE_BOUNDARY = new Set([',', ';', ':', '.', '!', '?', '…', '–', '—', '(', ')', '"', '“', '”', '»', '«']);
