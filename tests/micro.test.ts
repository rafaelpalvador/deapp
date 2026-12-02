import { describe, expect, it } from 'vitest';
import { compilePack, lintMicro, pickMicroScene, type PackSource } from '../src/engine';
import { loadPackSource } from '../scripts/lib/loadPack';
import { check, rules } from './helpers';

const deSource = (): PackSource => structuredClone(loadPackSource('src/data/packs/de'));

describe('microcenas (L14)', () => {
  it('as microcenas do pacote passam', () => {
    const { pack, lexicon } = compilePack(deSource());
    expect(pack.micro.length).toBeGreaterThanOrEqual(5);
    expect(lintMicro(pack, lexicon).filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('palavra de um capítulo posterior reprova', () => {
    const d = check((() => {
      const s = deSource();
      // Kuchen só aparece no capítulo 2; esta microcena vem depois do capítulo 1
      s.micro![0]!.paragraphs.push('Hier ist ein Kuchen.');
      return s;
    })());
    expect(rules(d)).toContain('L14');
  });

  it('lema anunciado que não aparece reprova', () => {
    const s = deSource();
    s.micro![0]!.lemmas.push('danke');
    s.micro![0]!.paragraphs = s.micro![0]!.paragraphs.map((p) => p.replace(/Danke!/g, ''));
    expect(rules(check(s))).toContain('L14');
  });

  it('capítulo inexistente reprova', () => {
    const s = deSource();
    s.micro![0]!.after = 'nada';
    expect(rules(check(s))).toContain('L14');
  });

  it('escolhe a microcena que mais cobre a fila', () => {
    const { pack } = compilePack(deSource());
    const queue = [{ id: 'Käse', priority: 3 }, { id: 'Brot', priority: 2 }, { id: 'Ei', priority: 1 }];
    expect(pickMicroScene(queue, pack.micro)?.id).toBe('m03_einkauf');
  });
});
