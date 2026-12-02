import { describe, expect, it } from 'vitest';
import { compilePack, computeMetrics, type MetricLog } from '../src/engine';
import { loadPackSource } from '../scripts/lib/loadPack';

const { pack } = compilePack(loadPackSource('src/data/packs/de'));
const ch = pack.chapters[0]!;
const first = ch.scenes[0]!;

describe('métricas (SPEC §14)', () => {
  it('toques por nível, parágrafos limpos e missões', () => {
    const p1 = first.paragraphs[0]!.id;
    const logs: MetricLog[] = [
      { ts: 1, chapter: ch.id, type: 'hint', level: 1, ctx: `${ch.id}/${p1}` },
      { ts: 2, chapter: ch.id, type: 'hint', level: 3, ctx: `${ch.id}/${p1}` },
      { ts: 3, chapter: ch.id, type: 'hint', level: 3, ctx: `${ch.id}/mission` }, // missão não conta na leitura
      { ts: 4, chapter: ch.id, type: 'scene_done', ctx: first.id },
      { ts: 5, chapter: ch.id, type: 'mission_done', level: 1, data: { mode: 'text', turns: 3, regenerations: 2, notUnderstood: 1, fallbacks: 0 } },
      { ts: 6, chapter: '', type: 'snapshot', data: { day: '2026-12-01', seen: 10, deduced: 2, spoken: 1, mastered: 0 } },
    ];
    const m = computeMetrics(pack, logs, [], 10);
    const c = m.chapters[0]!;
    expect([c.tap1, c.tap2, c.hold, c.holdGoal]).toEqual([1, 0, 1, 3]);
    expect(c.paragraphsRead).toBe(first.paragraphs.length);
    expect(c.paragraphsTouched).toBe(1);
    expect(c.cleanShare).toBeCloseTo(1 - 1 / first.paragraphs.length);
    expect(m.missions[0]).toMatchObject({ success: true, mode: 'text', turns: 3, regenerations: 2 });
    expect(m.snapshots[0]!.counts.seen).toBe(10);
    expect(m.masteredRetention).toBeNull();
  });
});
