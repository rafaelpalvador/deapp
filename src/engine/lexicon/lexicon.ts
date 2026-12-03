import type { Diagnostic, LexEntry, LexEntrySource, LexForm } from '../types';

/** Léxico indexado: forma → lema(s), separáveis por verbo-base e chunks. */
export interface Lexicon {
  entries: Record<string, LexEntry>;
  /** forma exata → lemas */
  exact: Map<string, string[]>;
  /** forma em minúsculas → lemas */
  lower: Map<string, string[]>;
  /** lema do verbo-base → verbos separáveis construídos sobre ele */
  separableByBase: Map<string, LexEntry[]>;
  /** chunks com padrão em minúsculas, do mais longo para o mais curto */
  chunks: { lemma: string; pattern: string[] }[];
}

const ADJ_ENDINGS = ['e', 'en', 'er', 'es', 'em'];

function dativePlural(plural: string): string | null {
  return /[ns]$/.test(plural) ? null : `${plural}n`;
}

const INSEPARABLE = /^(be|ge|er|ver|zer|ent|emp|miss|hinter|über|unter|wider)(?=[a-zäöü])/;

function verbStem(inf: string): string {
  if (/[^e]n$/.test(inf) && /(el|er)n$/.test(inf)) return inf.slice(0, -1); // sammeln → sammel
  return inf.replace(/e?n$/, '');
}

/** Formas de um verbo fraco (regular); para separáveis, só as que levam o prefixo. */
export function weakVerbForms(lemma: string, sep?: { prefix: string; base: string }): string[] {
  const inf = sep ? sep.base : lemma;
  const stem = verbStem(inf);
  const elEr = /(el|er)n$/.test(inf);
  const ie = /ieren$/.test(inf);
  const needsE = /([td]|[^aeiouäöülrhmn][mn])$/.test(stem) && !elEr; // arbeit-e-t, rechn-e-t
  const t = needsE ? 'et' : 't';
  const sibilant = /(s|ß|z|x)$/.test(stem);
  const part = (ie || INSEPARABLE.test(inf) ? '' : 'ge') + stem + t;
  if (sep) {
    // formas juntas, usadas em oração subordinada ("…, dass er das Projekt vorstellt")
    const [ich, du, er, , pret, pretN] = weakVerbForms(inf);
    return [sep.prefix + part, `${sep.prefix}zu${inf}`, ...[ich, du, er, pret, pretN].map((f) => sep.prefix + f)];
  }
  const ich = /eln$/.test(inf) ? stem.replace(/el$/, 'l') + 'e' : stem + 'e'; // sammle, aber verbessere
  const pret = stem + (needsE ? 'ete' : 'te');
  return [
    ich, stem + (sibilant ? 't' : needsE ? 'est' : 'st'), stem + t,
    part, pret, pret + 'n', pret + 'st', stem + (needsE ? 'e' : ''),
  ];
}

/** Gera as formas de um lema: o próprio lema, formas automáticas e as listadas. */
export function expandForms(src: LexEntrySource): LexForm[] {
  const out = new Map<string, Set<string>>();
  const add = (f: string, g: string[] = []) => {
    if (!f) return;
    const set = out.get(f) ?? new Set<string>();
    g.forEach((x) => set.add(x));
    out.set(f, set);
  };

  // lemmaForm: false — o lema não aparece como forma no texto (ex.: gefallen ≠ particípio de fallen)
  if (src.pos !== 'chunk' && src.lemmaForm !== false) add(src.lemma);

  if (src.auto !== false) {
    if (src.pos === 'noun' && src.plural) {
      add(src.plural);
      const dp = dativePlural(src.plural);
      if (dp) add(dp);
    }
    if (src.pos === 'verb' && src.conj === 'weak') {
      weakVerbForms(src.lemma, src.separable).forEach((f) => add(f));
    }
    if (src.pos === 'verb' && src.conj === 'strong' && !src.separable) {
      const stem = verbStem(src.lemma);
      add(stem + 'e');
      add(stem + (/[td]$/.test(stem) ? 'et' : 't'));
    }
    if (src.pos === 'adj') {
      const stem = src.lemma.endsWith('e') ? src.lemma.slice(0, -1) : src.lemma;
      ADJ_ENDINGS.forEach((e) => add(stem + e));
    }
  }

  for (const f of src.forms ?? []) {
    if (typeof f === 'string') add(f);
    else add(f.f, f.g ?? []);
  }

  return [...out].map(([f, g]) => ({ f, g: [...g] }));
}

function push(map: Map<string, string[]>, key: string, lemma: string) {
  const list = map.get(key);
  if (!list) map.set(key, [lemma]);
  else if (!list.includes(lemma)) list.push(lemma);
}

export function buildLexicon(
  sources: LexEntrySource[],
  grammarIds?: Set<string>,
): { lexicon: Lexicon; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  const entries: Record<string, LexEntry> = {};
  const exact = new Map<string, string[]>();
  const lower = new Map<string, string[]>();
  const separableByBase = new Map<string, LexEntry[]>();
  const chunks: Lexicon['chunks'] = [];

  for (const src of sources) {
    if (entries[src.lemma]) {
      diagnostics.push({
        rule: 'X1', severity: 'error', lemma: src.lemma,
        message: `Lema duplicado no léxico: "${src.lemma}".`,
      });
      continue;
    }
    const entry: LexEntry = { ...src, forms: expandForms(src) };
    entries[src.lemma] = entry;

    if (src.pos === 'chunk') {
      if (!src.pattern?.length) {
        diagnostics.push({
          rule: 'X1', severity: 'error', lemma: src.lemma,
          message: `Chunk "${src.lemma}" sem "pattern".`,
        });
      } else {
        for (const pat of [src.pattern, ...(src.variants ?? [])]) {
          chunks.push({ lemma: src.lemma, pattern: pat.map((p) => p.toLowerCase()) });
        }
      }
    }

    for (const form of entry.forms) {
      push(exact, form.f, src.lemma);
      push(lower, form.f.toLowerCase(), src.lemma);
    }

    if (grammarIds) {
      const used = [...(src.grammar ?? []), ...entry.forms.flatMap((f) => f.g)];
      for (const g of new Set(used)) {
        if (!grammarIds.has(g)) {
          diagnostics.push({
            rule: 'X4', severity: 'error', lemma: src.lemma,
            message: `Item gramatical "${g}" (usado em "${src.lemma}") não existe em grammar.yaml.`,
          });
        }
      }
    }
  }

  for (const entry of Object.values(entries)) {
    if (!entry.separable) continue;
    const base = entries[entry.separable.base];
    if (!base) {
      diagnostics.push({
        rule: 'X2', severity: 'error', lemma: entry.lemma,
        message: `Verbo separável "${entry.lemma}" aponta para a base "${entry.separable.base}", que não está no léxico.`,
      });
      continue;
    }
    const list = separableByBase.get(base.lemma) ?? [];
    list.push(entry);
    separableByBase.set(base.lemma, list);
  }

  for (const [form, lemmas] of exact) {
    if (lemmas.length > 1) {
      diagnostics.push({
        rule: 'X3', severity: 'warning',
        message: `Forma ambígua "${form}" pertence a ${lemmas.map((l) => `"${l}"`).join(', ')}; no texto, desambigue com {${form}|lema}.`,
      });
    }
  }

  chunks.sort((a, b) => b.pattern.length - a.pattern.length);

  return { lexicon: { entries, exact, lower, separableByBase, chunks }, diagnostics };
}

/** Itens gramaticais de uma forma específica de um lema. */
export function formGrammar(entry: LexEntry, surface: string): string[] {
  const exactForm = entry.forms.find((f) => f.f === surface)
    ?? entry.forms.find((f) => f.f.toLowerCase() === surface.toLowerCase());
  return [...new Set([...(entry.grammar ?? []), ...(exactForm?.g ?? [])])];
}
