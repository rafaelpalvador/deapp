import { describe, expect, it } from 'vitest';
import { compilePack, paragraphLemmas, sceneEvents } from '../src/engine';
import { toySource } from './helpers';

const { pack } = compilePack(toySource());
const sc01 = pack.chapters[0]!.scenes[0]!;

describe('eventos de leitura', () => {
  it('lemas distintos por parágrafo, sem nomes', () => {
    expect(paragraphLemmas(sc01.paragraphs[0]!)).toEqual(['hallo', 'ich', 'sein', 'hier']);
  });

  it('um evento por lema e parágrafo; toque vira hint no nível máximo', () => {
    const ev = sceneEvents('ch01', sc01, (pid, l) => (pid === 'sc01.p1' && l === 'hier' ? 3 : 0));
    const p1 = ev.filter((e) => e.event.ctx === 'ch01/sc01.p1');
    expect(p1).toHaveLength(4);
    expect(p1.find((e) => e.lemma === 'hier')!.event).toEqual({ type: 'hint', level: 3, ctx: 'ch01/sc01.p1' });
    expect(p1.find((e) => e.lemma === 'ich')!.event.type).toBe('pass');
    expect(ev.filter((e) => e.lemma === 'sein')).toHaveLength(3); // um por parágrafo
  });
});
