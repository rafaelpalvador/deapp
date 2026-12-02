import { describe, expect, it } from 'vitest';
import { annotate, buildLexicon, expandForms, renderText, type LexEntrySource } from '../src/engine';

const src: LexEntrySource[] = [
  { lemma: 'ich', pos: 'pron' },
  { lemma: 'du', pos: 'pron' },
  { lemma: 'es', pos: 'pron' },
  { lemma: 'der', pos: 'art', forms: ['die', 'das', { f: 'den', g: ['akkusativ_artikel'] }, { f: 'dem', g: ['dativ'] }] },
  { lemma: 'ein', pos: 'art', forms: ['eine', { f: 'einen', g: ['akkusativ_artikel'] }] },
  { lemma: 'stehen', pos: 'verb', forms: ['stehe', 'stehst', 'steht'] },
  { lemma: 'aufstehen', pos: 'verb', separable: { prefix: 'auf', base: 'stehen' }, forms: ['aufgestanden'] },
  { lemma: 'geben', pos: 'verb', forms: ['gebe', 'gibst', 'gibt'] },
  { lemma: 'es gibt', pos: 'chunk', pattern: ['es', 'gibt'], variants: [['gibt', 'es']] },
  { lemma: 'wie', pos: 'adv' },
  { lemma: "wie geht's", pos: 'chunk', pattern: ['wie', "geht's"] },
  { lemma: 'um', pos: 'prep' },
  { lemma: 'auf', pos: 'prep' },
  { lemma: 'Uhr', pos: 'noun', gender: 'f', plural: 'Uhren' },
  { lemma: 'Tisch', pos: 'noun', gender: 'm', plural: 'Tische' },
  { lemma: 'Bett', pos: 'noun', gender: 'n', plural: 'Betten' },
  { lemma: 'groß', pos: 'adj' },
  { lemma: 'hoch', pos: 'adj', auto: false, forms: ['hohe', 'hohen'] },
  { lemma: 'Essen', pos: 'noun', gender: 'n' },
  { lemma: 'essen', pos: 'verb', forms: ['esse', 'isst'] },
];
const { lexicon, diagnostics } = buildLexicon(src);

const lemmas = (text: string) =>
  annotate(text, lexicon).sentences.flatMap((s) => s.tokens.filter((t) => t.k === 'w').map((t) => t.l));

describe('formas automáticas', () => {
  it('substantivo: plural e dativo plural', () => {
    const f = expandForms({ lemma: 'Tisch', pos: 'noun', plural: 'Tische' }).map((x) => x.f);
    expect(f).toEqual(['Tisch', 'Tische', 'Tischen']);
  });
  it('sem dativo plural quando o plural termina em -n/-s', () => {
    expect(expandForms({ lemma: 'Uhr', pos: 'noun', plural: 'Uhren' }).map((x) => x.f)).toEqual(['Uhr', 'Uhren']);
  });
  it('adjetivo: terminações', () => {
    expect(expandForms({ lemma: 'groß', pos: 'adj' }).map((x) => x.f)).toEqual(['groß', 'große', 'großen', 'großer', 'großes', 'großem']);
  });
  it('auto: false desliga a geração', () => {
    expect(expandForms(src.find((s) => s.lemma === 'hoch')!).map((x) => x.f)).toEqual(['hoch', 'hohe', 'hohen']);
  });
});

describe('annotate', () => {
  it('não há ambiguidades inesperadas no léxico de teste', () => {
    expect(diagnostics).toEqual([]);
  });

  it('resolve maiúscula no início da oração', () => {
    expect(lemmas('Das Bett ist groß.')).toEqual(['der', 'Bett', null, 'groß']);
  });

  it('forma exata vence a minúscula (Essen × essen)', () => {
    expect(lemmas('Das Essen.')).toEqual(['der', 'Essen']);
    expect(lemmas('Ich esse.')).toEqual(['ich', 'essen']);
  });

  it('nomes e números não são palavras', () => {
    const { sentences, issues } = annotate('@Frau_Weber steht um 7:30 auf.', lexicon);
    expect(issues).toEqual([]);
    const kinds = sentences[0]!.tokens.map((t) => t.k).join('');
    expect(kinds).toBe('nww#wp');
    expect(sentences[0]!.tokens[0]!.s).toBe('Frau Weber');
  });

  it('verbo separável no fim da oração', () => {
    const { sentences, issues } = annotate('Ich stehe um 7 Uhr auf.', lexicon);
    expect(issues).toEqual([]);
    const t = sentences[0]!.tokens;
    expect(t[1]).toMatchObject({ s: 'stehe', l: 'aufstehen' });
    expect(t[5]).toMatchObject({ s: 'auf', l: 'aufstehen', tail: true });
    expect(sentences[0]!.g).toContain('trennbare_verben');
  });

  it('preposição no meio da oração não é partícula', () => {
    expect(lemmas('Ich stehe auf dem Tisch.')).toEqual(['ich', 'stehen', 'auf', 'der', 'Tisch']);
  });

  it('separável respeita a fronteira da oração (vírgula)', () => {
    expect(lemmas('Du stehst auf, ich stehe.')).toEqual(['du', 'aufstehen', 'aufstehen', 'ich', 'stehen']);
  });

  it('partícula fora do léxico ainda é resolvida pelo separável', () => {
    const { lexicon: lx } = buildLexicon([
      { lemma: 'ich', pos: 'pron' },
      { lemma: 'kaufen', pos: 'verb', forms: ['kaufe'] },
      { lemma: 'einkaufen', pos: 'verb', separable: { prefix: 'ein', base: 'kaufen' } },
    ]);
    const r = annotate('Ich kaufe ein.', lx);
    expect(r.issues).toEqual([]);
    expect(r.sentences[0]!.tokens.map((t) => t.l)).toEqual(['ich', 'einkaufen', 'einkaufen', undefined]);
  });

  it('chunks: es gibt, wie geht\'s', () => {
    const r = annotate("Es gibt ein Bett. Wie geht's?", lexicon);
    expect(r.issues).toEqual([]);
    const [a, b] = r.sentences;
    expect(a!.tokens.slice(0, 2).map((t) => [t.l, !!t.tail])).toEqual([['es gibt', false], ['es gibt', true]]);
    expect(b!.tokens.slice(0, 2).map((t) => t.l)).toEqual(["wie geht's", "wie geht's"]);
  });

  it('chunk com ordem invertida (V2): Wo gibt es…?', () => {
    const r = annotate('Wie gibt es ein Bett?', lexicon);
    expect(r.issues).toEqual([]);
    expect(r.sentences[0]!.tokens.slice(1, 3).map((t) => [t.l, !!t.tail])).toEqual([['es gibt', false], ['es gibt', true]]);
  });

  it('gramática por forma e marcação manual', () => {
    const r = annotate('Ich gebe den Tisch. [[g:v2_wortstellung]] Ich stehe.', lexicon);
    expect(r.sentences[0]!.g.sort()).toEqual(['akkusativ_artikel', 'v2_wortstellung']);
    expect(r.sentences[1]!.g).toEqual([]);
  });

  it('lema forçado', () => {
    expect(lemmas('Ich stehe {auf|aufstehen} und.')[2]).toBe('aufstehen');
  });

  it('reporta forma desconhecida e lema forçado inexistente', () => {
    const r = annotate('Ich habe {xy|nada}.', lexicon);
    expect(r.issues.map((i) => [i.kind, i.surface])).toEqual([['forced_missing', 'xy'], ['unknown', 'habe']]);
  });

  it('reporta forma ambígua', () => {
    const { lexicon: lx } = buildLexicon([
      { lemma: 'sie', pos: 'pron', forms: ['Sie'] },
      { lemma: 'Sie', pos: 'pron' },
    ]);
    expect(annotate('Sie.', lx).issues[0]).toMatchObject({ kind: 'ambiguous', surface: 'Sie' });
  });

  it('divide orações e mantém aspas de fechamento', () => {
    const r = annotate('„Ich stehe auf!“ Du stehst.', lexicon);
    expect(r.sentences).toHaveLength(2);
    expect(renderText(r.sentences)).toBe('„Ich stehe auf!“ Du stehst.');
  });
});
