import { describe, expect, it } from 'vitest';
import {
  activeDays, applyEvent, chapterMastery, dayKey, newMemory, planDay, streak, weekActivity,
  type ActivityLog, type Chapter, type PlanInput,
} from '../src/engine';

// quinta-feira, 3 de dezembro de 2026, 15h (hora local)
const NOW = new Date(2026, 11, 3, 15, 0).getTime();
const DAY = 24 * 60 * 60 * 1000;
const at = (daysAgo: number, type = 'scene_done', chapter = 'c1'): ActivityLog => ({ ts: NOW - daysAgo * DAY, type, chapter });

const base: PlanInput = { now: NOW, logs: [], due: 0, reviewGoal: 20, sceneGoal: 2, readChapter: 'c3', missionChapter: null };

describe('sessão diária: dias ativos', () => {
  it('sequência conta até hoje, ou até ontem se hoje ainda não começou', () => {
    const days = activeDays([at(0), at(1, 'review'), at(2), at(4)]);
    expect(streak(days, NOW)).toBe(3);
    expect(streak(activeDays([at(1), at(2)]), NOW)).toBe(2);
    expect(streak(activeDays([at(2)]), NOW)).toBe(0);
  });

  it('só atividade de estudo conta (dica e foto do grafo não)', () => {
    expect(activeDays([at(0, 'hint'), at(0, 'snapshot')]).size).toBe(0);
  });

  it('semana de segunda a domingo, com hoje marcado', () => {
    const w = weekActivity(activeDays([at(0), at(3)]), NOW);
    expect(w).toHaveLength(7);
    expect(w.findIndex((d) => d.today)).toBe(3); // quinta
    expect(w[0]!.active).toBe(true); // segunda = 3 dias atrás
    expect(w.slice(4).every((d) => d.future)).toBe(true);
    expect(w[3]!.day).toBe(dayKey(NOW));
  });
});

describe('sessão diária: plano', () => {
  it('monta revisão, leitura e missão, nessa ordem', () => {
    const p = planDay({ ...base, due: 35, missionChapter: 'c2' });
    expect(p.steps.map((s) => s.kind)).toEqual(['review', 'read', 'mission']);
    expect(p.steps[0]!.target).toBe(20);
    expect(p.progress).toBe(0);
    expect(p.complete).toBe(false);
  });

  it('o que já foi feito hoje conta e a meta não encolhe no meio do dia', () => {
    const logs = [...Array.from({ length: 8 }, () => at(0, 'review')), at(0), at(1)];
    const p = planDay({ ...base, logs, due: 4 });
    const review = p.steps[0]!;
    expect(review.target).toBe(12);
    expect(review.done).toBe(8);
    expect(p.steps[1]!.done).toBe(1); // a cena de ontem não conta
    expect(p.progress).toBeGreaterThan(0);
    expect(p.progress).toBeLessThan(1);
  });

  it('sem cartões vencidos não há etapa de revisão; tudo feito = completo', () => {
    const p = planDay({ ...base, logs: [at(0), at(0), at(0)] });
    expect(p.steps.map((s) => s.kind)).toEqual(['read']);
    expect(p.complete).toBe(true);
    expect(p.progress).toBe(1);
  });

  it('missão cumprida hoje continua no plano, marcada como feita', () => {
    const p = planDay({ ...base, logs: [at(0, 'mission_done', 'c2')] });
    const m = p.steps.find((s) => s.kind === 'mission')!;
    expect(m.complete).toBe(true);
    expect(m.chapterId).toBe('c2');
  });
});

describe('domínio do capítulo', () => {
  it('separa vistas, entendidas e faladas', () => {
    const ch = { new_lemmas: ['a', 'b', 'c', 'd'] } as Chapter;
    const seenOnce = applyEvent(newMemory('a'), { type: 'pass', ctx: 'x' }, NOW);
    let deduced = newMemory('b');
    for (const ctx of ['x', 'y', 'z']) deduced = applyEvent(deduced, { type: 'pass', ctx }, NOW);
    const spoken = applyEvent(newMemory('c'), { type: 'spoken_ok', ctx: 'm' }, NOW);
    const m = chapterMastery(ch, new Map([['a', seenOnce], ['b', deduced], ['c', spoken]]), NOW);
    expect(m).toEqual({ total: 4, seen: 3, known: 2, active: 1 });
  });
});
