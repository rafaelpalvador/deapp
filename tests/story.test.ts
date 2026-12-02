import { describe, expect, it } from 'vitest';
import { advance, choose, compilePack, startChapter } from '../src/engine';
import { toySource } from './helpers';

const { pack } = compilePack(toySource());
const ch = pack.chapters[0]!;

describe('máquina de estados narrativa', () => {
  it('percorre o diamante aplicando flags e afinidade', () => {
    let st = startChapter(ch, { flags: { vorher: true }, affinity: { frau_weber: 2 } });
    expect(st.sceneId).toBe('sc01');
    expect(() => advance(ch, st)).toThrow(/escolha/);
    st = choose(ch, st, 'sc01.c2');
    expect(st).toMatchObject({ sceneId: 'sc02b', affinity: { frau_weber: 3 }, flags: { vorher: true } });
    st = advance(ch, st);
    expect(st).toMatchObject({ sceneId: 'sc03', done: true, history: ['sc01', 'sc02b', 'sc03'] });
  });

  it('flags da escolha', () => {
    const st = choose(ch, startChapter(ch), 'sc01.c1');
    expect(st.flags).toEqual({ zimmer_klein: true });
  });

  it('escolha inexistente falha', () => {
    expect(() => choose(ch, startChapter(ch), 'x')).toThrow();
  });
});
