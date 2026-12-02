import { describe, expect, it } from 'vitest';
import { compilePack, formatDiagnostic, knownBefore, type ChapterSource } from '../src/engine';
import { check, errors, mutateToy, rules, toySource } from './helpers';

const ch = (src: ReturnType<typeof toySource>) => src.chapters[0]!;
const scene = (src: ReturnType<typeof toySource>, id: string) => ch(src).scenes.find((s) => s.id === id)!;

describe('lintPack: pacote válido', () => {
  it('o pacote-brinquedo passa nos dois perfis', () => {
    expect(errors(check(toySource()))).toEqual([]);
  });

  it('os caminhos do diamante são enumerados', () => {
    const d = mutateToy((s) => { scene(s, 'sc03').paragraphs = ['Das Hotel ist groß.']; });
    const l3 = errors(d).filter((x) => x.rule === 'L3');
    expect(l3.some((x) => x.message.includes('sc01 → sc02a → sc03'))).toBe(true);
    expect(l3.some((x) => x.message.includes('sc01 → sc02b → sc03'))).toBe(true);
  });
});

describe('lintPack: cada regra falha quando deve', () => {
  it('X6: forma fora do léxico', () => {
    const d = mutateToy((s) => { scene(s, 'sc03').paragraphs.push('Das Zimmer ist schön.'); });
    expect(rules(d)).toEqual(['X6']);
    expect(formatDiagnostic(errors(d)[0]!)).toContain('ch01 › sc03 › sc03.p2 › oração 1');
  });

  it('X5: new_lemmas fora do léxico', () => {
    expect(rules(mutateToy((s) => { ch(s).new_lemmas.push('Schlüssel'); }))).toContain('X5');
  });

  it('L2: cobertura abaixo da meta', () => {
    const d = mutateToy((s) => { ch(s).limits = { min_coverage: 0.99 }; });
    expect(rules(d)).toEqual(['L2']);
  });

  it('L3: lema novo com poucas repetições', () => {
    const d = mutateToy((s) => {
      s.lexicon.push({ lemma: 'Tisch', pos: 'noun', gender: 'm', hints: { visual: '🪑', mono: 'Das Zimmer und das Bett', native: 'mesa' } });
      ch(s).new_lemmas.push('Tisch');
      scene(s, 'sc01').paragraphs.push('Hier ist der Tisch.');
    });
    expect(rules(d)).toEqual(['L3']);
  });

  it('L4: palavra do léxico usada sem estar em new_lemmas', () => {
    const d = mutateToy((s) => { ch(s).new_lemmas = ch(s).new_lemmas.filter((l) => l !== 'und'); });
    expect(rules(d)).toContain('L4');
  });

  it('L5: lema novo sem dica', () => {
    const d = mutateToy((s) => { s.lexicon.find((e) => e.lemma === 'hier')!.hints = { visual: '📍' }; });
    expect(rules(d)).toEqual(['L5']);
  });

  it('L6: dica monolíngue com palavra não introduzida', () => {
    const d = mutateToy((s) => {
      s.lexicon.push({ lemma: 'Raum', pos: 'noun', gender: 'm' });
      s.lexicon.find((e) => e.lemma === 'Zimmer')!.hints!.mono = 'Ein Raum.';
    });
    expect(rules(d)).toEqual(['L6']);
  });

  it('L7: gramática não liberada', () => {
    const d = mutateToy((s) => { scene(s, 'sc03').paragraphs.push('Ich bin den Zimmer.'); });
    expect(rules(d)).toEqual(['L7']);
  });

  it('L7: new_grammar com pré-requisito faltando', () => {
    const d = mutateToy((s) => { ch(s).new_grammar = ['trennbare_verben', 'sein_haben']; });
    expect(rules(d)).toEqual(['L7']);
  });

  it('L8: lemas novos acima do limite', () => {
    const d = mutateToy((s) => { ch(s).limits = { max_new: 3 }; });
    expect(rules(d)).toEqual(['L8']);
  });

  it('L9: oração longa é aviso', () => {
    const d = mutateToy((s) => {
      scene(s, 'sc03').paragraphs.push('Ich bin hier und das Hotel ist groß und das Zimmer ist klein und hier.');
    });
    expect(errors(d)).toEqual([]);
    expect(d.some((x) => x.rule === 'L9' && x.severity === 'warning')).toBe(true);
  });

  it('L10: lema novo introduzido num ramo opcional', () => {
    const d = mutateToy((s) => {
      scene(s, 'sc01').paragraphs[2] = 'Das ist das Zimmer. Das Zimmer ist klein. Das Hotel ist groß.';
      scene(s, 'sc02a').paragraphs.push('Und und und.');
      scene(s, 'sc02b').paragraphs.push('Und und und.');
    });
    expect(rules(d)).toEqual(['L10']);
  });

  it('L10: texto de escolha com palavra não vista', () => {
    const d = mutateToy((s) => { scene(s, 'sc01').choices![0]!.text = 'Das Bett ist klein.'; });
    expect(errors(d).map((x) => x.rule)).toEqual(['L10']);
    expect(errors(d)[0]!.profile).toBe('base'); // no perfil en, Bett (cognato) já é conhecido
  });

  it('L12: missão com NPC inexistente e dica com palavra não vista', () => {
    const d = mutateToy((s) => {
      ch(s).voice_mission!.npc = 'ninguem';
      s.lexicon.push({ lemma: 'wo', pos: 'adv' });
      ch(s).voice_mission!.starter_hints = ['Wo ist …?'];
    });
    expect(errors(d).filter((x) => x.rule === 'L12')).toHaveLength(2);
  });

  it('S1/S3: destino inexistente e ciclo', () => {
    expect(rules(mutateToy((s) => { scene(s, 'sc02a').next = 'nada'; }))).toEqual(['S1']);
    expect(rules(mutateToy((s) => { scene(s, 'sc03').next = 'sc01'; }))).toEqual(['S3']);
  });

  it('S2: cena inalcançável', () => {
    const d = mutateToy((s) => { ch(s).scenes.push({ id: 'solta', paragraphs: ['Hallo!'] }); });
    expect(rules(d)).toContain('S2');
  });
});

describe('perfis e progressão entre capítulos', () => {
  it('cognato sem dica falha só no perfil sem inglês', () => {
    const d = mutateToy((s) => { s.lexicon.find((e) => e.lemma === 'Bett')!.hints = {}; });
    expect(errors(d)).toHaveLength(1);
    expect(errors(d)[0]).toMatchObject({ rule: 'L5', profile: 'base' });
  });

  it('lemas do capítulo 1 são conhecidos no capítulo 2', () => {
    const src = toySource();
    const ch2: ChapterSource = {
      id: 'ch02', cefr: 'A1', title: 'Zwei', new_lemmas: [],
      scenes: [{ id: 'a', paragraphs: ['Ich bin hier. Das Zimmer ist klein und das Bett ist groß.'] }],
    };
    src.chapters.push(ch2);
    expect(errors(check(src))).toEqual([]);
    const { pack } = compilePack(src);
    const known = knownBefore(pack, 1, 'base');
    expect(known.has('Zimmer')).toBe(true);
    expect(known.has('Bett')).toBe(true); // cognato visto no capítulo 1
    expect(knownBefore(pack, 0, 'base').has('Bett')).toBe(false);
    expect(knownBefore(pack, 0, 'en').has('Bett')).toBe(true);
  });
});
