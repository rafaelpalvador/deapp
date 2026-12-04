import { describe, expect, it } from 'vitest';
import { compilePack } from '../src/engine';
import { loadPackSource } from '../scripts/lib/loadPack';
import { parseArtSpec, renderSceneArt, SETTINGS } from '../src/art';
import { artKey, inferArtSpec } from '../src/art/infer';
import { CHAPTER_ART, SCENE_ART } from '../src/art/scenes';

const { pack } = compilePack(loadPackSource('src/data/packs/de'));
const scenes = pack.chapters.flatMap((ch) => ch.scenes).filter((s) => s.image);

describe('ilustrações procedurais', () => {
  it('toda cena com imagem gera um SVG válido e determinístico', () => {
    for (const sc of scenes) {
      const key = artKey(sc)!;
      const svg = renderSceneArt(inferArtSpec(key, sc), key);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).not.toMatch(/NaN|undefined/);
      expect(renderSceneArt(inferArtSpec(key, sc), key)).toBe(svg);
    }
  });

  it('todo cenário desenha em qualquer hora e clima', () => {
    for (const st of SETTINGS) {
      for (const extra of ['day clear', 'night rain', 'dusk snow winter', 'morning fog', 'day storm +cake +bike +fireworks']) {
        const svg = renderSceneArt(parseArtSpec(`${st} ${extra} n=3`), st + extra);
        expect(svg).not.toMatch(/NaN|undefined/);
      }
    }
  });

  it('as correções manuais apontam para cenas que existem e usam só tokens válidos', () => {
    const keys = new Set(scenes.map((s) => artKey(s)));
    for (const [k, v] of Object.entries(SCENE_ART)) {
      expect(keys.has(k), k).toBe(true);
      expect(() => parseArtSpec(v)).not.toThrow();
    }
    for (const v of Object.values(CHAPTER_ART)) expect(() => parseArtSpec(v)).not.toThrow();
  });
});
