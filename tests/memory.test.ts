import { describe, expect, it } from 'vitest';
import {
  applyEvent, buildWhitelist, deriveState, newMemory, pickMicroScene, recycleQueue, retention,
  type ItemMemory, type MemoryEvent,
} from '../src/engine';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 0, 1);

function run(events: [number, MemoryEvent][], id = 'Zimmer'): ItemMemory {
  return events.reduce((m, [t, ev]) => applyEvent(m, ev, t), newMemory(id));
}

describe('modelo de memória', () => {
  it('começa unknown e vira seen na primeira passagem', () => {
    expect(deriveState(newMemory('x'), T0)).toBe('unknown');
    const m = run([[T0, { type: 'pass', ctx: 'p1' }]]);
    expect(deriveState(m, T0)).toBe('seen');
    expect(m.stability).toBe(1);
  });

  it('dica seguida de 2 contextos novos sem dica, espaçados → deduced', () => {
    const m = run([
      [T0, { type: 'hint', level: 1, ctx: 'p1' }],
      [T0 + HOUR, { type: 'pass', ctx: 'p1' }], // mesmo contexto da dica: não conta
      [T0 + 2 * HOUR, { type: 'pass', ctx: 'p2' }],
    ]);
    expect(deriveState(m, T0 + 2 * HOUR)).toBe('seen');
    const m2 = applyEvent(m, { type: 'pass', ctx: 'p3' }, T0 + 3 * HOUR);
    expect(deriveState(m2, T0 + 3 * HOUR)).toBe('deduced');
  });

  it('passagens logo depois da dica não contam como dedução', () => {
    const m = run([
      [T0, { type: 'hint', level: 3, ctx: 'p1' }],
      [T0 + MIN, { type: 'pass', ctx: 'p2' }],
      [T0 + 2 * MIN, { type: 'pass', ctx: 'p3' }],
      [T0 + 3 * MIN, { type: 'pass', ctx: 'p4' }],
    ]);
    expect(deriveState(m, T0 + 3 * MIN)).toBe('seen');
  });

  it('sem nenhuma dica, 3 contextos → deduced', () => {
    const m = run([0, 1, 2].map((i) => [T0 + i * MIN, { type: 'pass', ctx: `p${i}` }]));
    expect(deriveState(m, T0 + 3 * MIN)).toBe('deduced');
  });

  it('segurar (tradução) zera o progresso de dedução e derruba a estabilidade', () => {
    let m = run([0, 1, 2].map((i) => [T0 + i * HOUR, { type: 'pass', ctx: `p${i}` }]));
    const before = m.stability;
    m = applyEvent(m, { type: 'hint', level: 3, ctx: 'p9' }, T0 + 3 * HOUR);
    expect(m.stability).toBeCloseTo(before * 0.5);
    expect(deriveState(m, T0 + 3 * HOUR)).toBe('seen');
    expect(m.friction).toBeGreaterThanOrEqual(4);
  });

  it('reler logo em seguida não infla a estabilidade (espaçamento mínimo)', () => {
    const m = run([0, 1, 2, 3, 4].map((i) => [T0 + i * MIN, { type: 'pass', ctx: 'p1' }]));
    expect(m.stability).toBe(1);
    const spaced = run([0, 1, 2].map((i) => [T0 + i * HOUR, { type: 'pass', ctx: 'p1' }]));
    expect(spaced.stability).toBeCloseTo(1.15 ** 2);
  });

  it('spoken → mastered com 2 contextos, 3 exposições limpas e retenção alta', () => {
    let m = run([
      [T0, { type: 'pass', ctx: 'p1' }],
      [T0 + HOUR, { type: 'spoken_ok', ctx: 'm1' }],
    ]);
    expect(deriveState(m, T0 + HOUR)).toBe('spoken');
    m = applyEvent(m, { type: 'spoken_ok', ctx: 'm2' }, T0 + 2 * HOUR);
    expect(deriveState(m, T0 + 2 * HOUR)).toBe('mastered');
  });

  it('mastered decai para spoken com o tempo', () => {
    const m = run([
      [T0, { type: 'pass', ctx: 'p1' }],
      [T0 + HOUR, { type: 'spoken_ok', ctx: 'm1' }],
      [T0 + 2 * HOUR, { type: 'spoken_ok', ctx: 'm2' }],
    ]);
    expect(retention(m, T0 + 2 * HOUR)).toBeCloseTo(1);
    expect(deriveState(m, T0 + 30 * DAY)).toBe('spoken');
  });

  it('é imutável', () => {
    const m = newMemory('x');
    applyEvent(m, { type: 'pass', ctx: 'p' }, T0);
    expect(m.exposures).toBe(0);
  });
});

describe('reciclagem', () => {
  const hard = run([[T0, { type: 'hint', level: 3, ctx: 'p1' }]], 'Schlüssel');
  const easy = run([[T0, { type: 'pass', ctx: 'p1' }]], 'hier');
  const medium = run([[T0, { type: 'hint', level: 2, ctx: 'p1' }]], 'groß');

  it('segurar entra na fila; passagem limpa e toque 2 isolado não entram', () => {
    expect(recycleQueue([hard, easy, medium], T0).map((r) => r.id)).toEqual(['Schlüssel', 'groß']);
    expect(recycleQueue([hard, easy, medium], T0, { threshold: 2.5 }).map((r) => r.id)).toEqual(['Schlüssel']);
  });

  it('passagens logo em seguida não tiram o item da fila', () => {
    let m = hard;
    for (let i = 1; i <= 5; i++) m = applyEvent(m, { type: 'pass', ctx: `p${i + 1}` }, T0 + i * MIN);
    expect(recycleQueue([m], T0 + 5 * MIN).map((r) => r.id)).toEqual(['Schlüssel']);
  });

  it('três passagens limpas espaçadas tiram o item da fila', () => {
    let m = hard;
    for (let i = 1; i <= 3; i++) m = applyEvent(m, { type: 'pass', ctx: `p${i + 1}` }, T0 + i * HOUR);
    expect(recycleQueue([m], T0 + 3 * HOUR)).toEqual([]);
  });

  it('a prioridade cresce quando a retenção cai', () => {
    const [now] = recycleQueue([hard], T0);
    const [later] = recycleQueue([hard], T0 + 3 * DAY);
    expect(later!.priority).toBeGreaterThan(now!.priority);
  });

  it('escolhe a microcena que mais cobre a fila', () => {
    const q = recycleQueue([hard, medium], T0);
    const micros = [
      { id: 'a', lemmas: ['groß', 'hier'] },
      { id: 'b', lemmas: ['Schlüssel', 'groß'] },
    ];
    expect(pickMicroScene(q, micros)?.id).toBe('b');
    expect(pickMicroScene(q, [{ id: 'c', lemmas: ['hier'] }])).toBeNull();
  });

  it('whitelist exclui unknown e lista os recicláveis', () => {
    const w = buildWhitelist([hard, easy, newMemory('nie')], T0);
    expect(w.lemmas).toEqual(['Schlüssel', 'hier']);
    expect(w.recycle).toEqual(['Schlüssel']);
  });
});
