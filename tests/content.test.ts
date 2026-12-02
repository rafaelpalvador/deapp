import { describe, expect, it } from 'vitest';
import { compilePack, countableWords, lintPack } from '../src/engine';
import { loadPackSource } from '../scripts/lib/loadPack';

const { pack, lexicon, diagnostics } = compilePack(loadPackSource('src/data/packs/de'));

describe('pacote de alemão', () => {
  it('compila e passa no linter sem erros', () => {
    const all = [...diagnostics, ...lintPack(pack, lexicon)];
    expect(all.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('todo capítulo tem missão e pelo menos 150 palavras por caminho', () => {
    for (const ch of pack.chapters) {
      expect(ch.voice_mission).toBeDefined();
      const words = ch.scenes.flatMap((s) => s.paragraphs).flatMap((p) => p.sentences).flatMap(countableWords).length;
      expect(words).toBeGreaterThan(150);
    }
  });
});
