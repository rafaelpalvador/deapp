import { describe, expect, it } from 'vitest';
import { compilePack, knownAfter, lexiconFromPack, lintGenerated } from '../src/engine';
import { toySource } from './helpers';

const { pack } = compilePack(toySource());
const lexicon = lexiconFromPack(pack);
const known = new Set(['hallo', 'Hotel', 'ich', 'sein', 'hier', 'der', 'Zimmer', 'groß', 'und']);
const ctx = {
  known,
  grammar: new Set(['sein_haben', 'v2_wortstellung']),
  maxWords: 12,
  newWordBudget: 1,
  names: new Set(['Ana', 'Weber']),
};

describe('lintGenerated (falas do NPC)', () => {
  it('aprova fala dentro do nível', () => {
    const r = lintGenerated('Hallo, Ana! Das Zimmer ist hier.', lexicon, ctx);
    expect(r.ok).toBe(true);
    expect(r.wordCount).toBe(5);
  });

  it('tolera uma palavra nova do léxico e a reporta', () => {
    const r = lintGenerated('Das Zimmer ist klein.', lexicon, ctx);
    expect(r).toMatchObject({ ok: true, newLemmas: ['klein'] });
  });

  it('reprova acima do orçamento de palavras novas', () => {
    const r = lintGenerated('Das Zimmer ist klein und das Bett ist klein.', lexicon, ctx);
    expect(r.ok).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/ainda não conhece/);
  });

  it('reprova palavra que nem existe no pacote', () => {
    const r = lintGenerated('Das Zimmer ist wunderschön.', lexicon, ctx);
    expect(r).toMatchObject({ ok: false, unknownForms: ['wunderschön'] });
  });

  it('reprova gramática não liberada e fala longa', () => {
    expect(lintGenerated('Ich bin den Zimmer.', lexicon, ctx).grammarViolations).toEqual(['akkusativ_artikel']);
    const long = lintGenerated('Ich bin hier und das Hotel ist groß und das Zimmer ist hier und hier.', lexicon, ctx);
    expect(long.tooLong).toBe(true);
  });

  it('whitelist do fim do capítulo 1 aprova a fala da missão', () => {
    const r = lintGenerated('Das Zimmer ist klein, das Bett ist groß.', lexicon, {
      ...ctx, known: knownAfter(pack, 0, 'en'), newWordBudget: 0,
    });
    expect(r.ok).toBe(true);
  });
});
