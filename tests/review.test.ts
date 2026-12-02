import { describe, expect, it } from 'vitest';
import { applyEvent, compilePack, lemmaExamples, newMemory, nextReviewDays, retention, reviewQueue, type ItemMemory } from '../src/engine';
import { loadPackSource } from '../scripts/lib/loadPack';

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 0, 1);

function seen(id: string, days: number): ItemMemory {
  let m = applyEvent(newMemory(id), { type: 'pass', ctx: 'a' }, T0);
  m = applyEvent(m, { type: 'pass', ctx: 'b' }, T0 + days * DAY);
  return m;
}

describe('flashcards: evento review', () => {
  it('lembrar com a memória fraca rende mais que lembrar logo depois', () => {
    const m = seen('Zimmer', 0);
    const soon = applyEvent(m, { type: 'review', grade: 2, ctx: 'r' }, T0 + 0.1 * DAY);
    const late = applyEvent(m, { type: 'review', grade: 2, ctx: 'r' }, T0 + 2 * DAY);
    expect(late.stability).toBeGreaterThan(soon.stability);
    expect(soon.stability).toBeGreaterThan(m.stability);
  });

  it('notas mais altas espaçam mais; esquecer encurta e gera fricção', () => {
    const m = seen('Zimmer', 0);
    const now = T0 + 3 * DAY;
    const d = ([0, 1, 2, 3] as const).map((g) => nextReviewDays(m, g, now));
    expect(d[0]).toBeLessThan(d[1]!);
    expect(d[1]).toBeLessThan(d[2]!);
    expect(d[2]).toBeLessThan(d[3]!);
    const forgot = applyEvent(m, { type: 'review', grade: 0, ctx: 'r' }, now);
    expect(forgot.stability).toBeLessThan(m.stability);
    expect(forgot.friction).toBeGreaterThan(m.friction);
    expect(forgot.exposures).toBe(m.exposures); // revisar não conta como leitura
  });
});

describe('flashcards: fila', () => {
  it('entra quem caiu abaixo da meta ou deu trabalho; o mais esquecido primeiro', () => {
    const fresh = seen('frisch', 0);
    const old = seen('alt', 0);
    const hard = applyEvent(seen('schwer', 0), { type: 'hint', level: 3, ctx: 'c' }, T0);
    const now = T0 + 0.05 * DAY;
    expect(retention(fresh, now)).toBeGreaterThan(0.85);
    const q = reviewQueue([fresh, hard], now).map((x) => x.id);
    expect(q).toEqual(['schwer']);
    const later = reviewQueue([fresh, old, hard], T0 + 5 * DAY).map((x) => x.id);
    expect(later).toContain('alt');
    expect(reviewQueue([fresh, old], T0 + 5 * DAY, { only: (id) => id !== 'alt' }).map((x) => x.id)).toEqual(['frisch']);
  });

  it('frases de exemplo vêm do livro, até o capítulo lido', () => {
    const { pack } = compilePack(loadPackSource('src/data/packs/de'));
    const ex = lemmaExamples(pack, 'Zimmer', 0);
    expect(ex.length).toBeGreaterThan(0);
    for (const s of ex) expect(s.tokens.some((t) => t.l === 'Zimmer')).toBe(true);
    expect(lemmaExamples(pack, 'Zimmer', -1)).toEqual([]);
  });
});
