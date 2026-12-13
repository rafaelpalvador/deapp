import { describe, expect, it } from 'vitest';
import {
  applyEvent, buildActivityHeatmap, compilePack, computeProgression, levelThreshold, newMemory, rankForLevel,
} from '../src/engine';
import { loadPackSource } from '../scripts/lib/loadPack';

const { pack } = compilePack(loadPackSource('src/data/packs/de'));

describe('sistema de níveis (Stufen), CEFR e heatmap', () => {
  it('curva de XP é estritamente crescente e começa no Stufe 1', () => {
    expect(levelThreshold(1)).toBe(0);
    for (let lvl = 1; lvl < 20; lvl++) {
      expect(levelThreshold(lvl + 1)).toBeGreaterThan(levelThreshold(lvl));
    }
    expect(rankForLevel(1).titleDe).toBe('Reisender');
    expect(rankForLevel(10).titleDe).toBe('Gesprächspartner');
    expect(rankForLevel(30).titleDe).toBe('Sprachmeister');
  });

  it('sobe de nível com progresso real e calcula prontidão CEFR e gêneros', () => {
    const now = 1_700_000_000_000;
    const ch0 = pack.chapters[0]!;
    const mems = new Map();
    for (const l of ch0.new_lemmas) {
      let m = newMemory(l);
      m = applyEvent(m, { type: 'pass', ctx: 's1' }, now - 200_000);
      m = applyEvent(m, { type: 'spoken_ok', ctx: 'm1' }, now - 100_000);
      mems.set(l, m);
    }

    const base = computeProgression({
      pack, memories: new Map(), completedChapters: [], completedMissions: [], activity: [], now,
    });
    expect(base.level).toBe(1);
    expect(base.cefrTag).toBe('A1.1');

    const prog = computeProgression({
      pack,
      memories: mems,
      completedChapters: [ch0.id],
      completedMissions: [ch0.id],
      activity: [{ ts: now, type: 'scene_done', chapter: ch0.id }],
      now,
    });
    expect(prog.xp).toBeGreaterThan(levelThreshold(2));
    expect(prog.level).toBeGreaterThanOrEqual(2);
    expect(prog.cefr[0]!.level).toBe('A1');
    expect(prog.cefr[0]!.chaptersDone).toBe(1);
    expect(prog.genders).toHaveLength(3);
    expect(prog.genders.reduce((s, g) => s + g.seen, 0)).toBeGreaterThan(0);
  });

  it('gera heatmap de 42 dias com intensidades corretas', () => {
    const now = new Date('2026-12-12T12:00:00').getTime();
    const logs = [
      { ts: now, type: 'scene_done', chapter: 'ch1' },
      { ts: now, type: 'review', chapter: '' },
      { ts: now, type: 'review', chapter: '' },
      { ts: now, type: 'review', chapter: '' },
    ];
    const map = buildActivityHeatmap(logs, now, 42);
    expect(map).toHaveLength(42);
    const today = map[map.length - 1]!;
    expect(today.today).toBe(true);
    expect(today.count).toBe(4);
    expect(today.intensity).toBe(2);
  });
});
