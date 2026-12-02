import { deriveState, retention, type ItemMemory } from './memory';

export interface RecycleItem {
  id: string;
  priority: number;
}

export interface RecycleOptions {
  /** Fricção mínima para entrar na fila. */
  threshold?: number;
  limit?: number;
}

/** Fila de reciclagem (SPEC §10): prioridade = fricção × (1 − 0,5 × retenção). */
export function recycleQueue(mems: Iterable<ItemMemory>, now: number, opts: RecycleOptions = {}): RecycleItem[] {
  const threshold = opts.threshold ?? 1.5;
  const out: RecycleItem[] = [];
  for (const m of mems) {
    if (m.friction < threshold) continue;
    out.push({ id: m.id, priority: m.friction * (1 - 0.5 * retention(m, now)) });
  }
  out.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  return opts.limit ? out.slice(0, opts.limit) : out;
}

/** Microcena pré-escrita que cobre mais itens da fila (null se nenhuma cobre ≥ minCover). */
export function pickMicroScene<T extends { id: string; lemmas: string[] }>(
  queue: RecycleItem[],
  micros: T[],
  minCover = 2,
): T | null {
  const weight = new Map(queue.map((q) => [q.id, q.priority]));
  let best: { m: T; cover: number; score: number } | null = null;
  for (const m of micros) {
    const hits = m.lemmas.filter((l) => weight.has(l));
    const score = hits.reduce((s, l) => s + weight.get(l)!, 0);
    if (hits.length >= minCover && (!best || score > best.score)) best = { m, cover: hits.length, score };
  }
  return best?.m ?? null;
}

export interface Whitelist {
  /** Lemas em qualquer estado ≠ unknown. */
  lemmas: string[];
  /** Lemas prioritários para reciclar na missão. */
  recycle: string[];
}

/** Whitelist para o prompt do NPC a partir da memória do jogador. */
export function buildWhitelist(mems: ItemMemory[], now: number, recycleLimit = 8): Whitelist {
  return {
    lemmas: mems.filter((m) => deriveState(m, now) !== 'unknown').map((m) => m.id).sort(),
    recycle: recycleQueue(mems, now, { limit: recycleLimit }).map((r) => r.id),
  };
}
