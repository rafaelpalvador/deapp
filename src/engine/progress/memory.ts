// Modelo de memória por lema ou item gramatical (SPEC §5).
// Funções puras: recebem o estado e devolvem um novo estado.

export type LexState = 'unknown' | 'seen' | 'deduced' | 'spoken' | 'mastered';

export const STATE_ORDER: LexState[] = ['unknown', 'seen', 'deduced', 'spoken', 'mastered'];

export type HintLevel = 1 | 2 | 3;

export type MemoryEvent =
  | { type: 'pass'; ctx: string }
  | { type: 'hint'; level: HintLevel; ctx: string }
  | { type: 'spoken_ok'; ctx: string }
  | { type: 'spoken_fail'; ctx: string }
  /** Flashcard (SPEC §10.1): 0 = esqueci, 1 = difícil, 2 = lembrei, 3 = fácil. */
  | { type: 'review'; grade: ReviewGrade; ctx: string };

export type ReviewGrade = 0 | 1 | 2 | 3;

export interface ItemMemory {
  id: string;
  exposures: number;
  /** Contextos distintos (parágrafos/cenas), até MAX_CONTEXTS. */
  contexts: string[];
  /** Dias até a lembrança cair para ~37% (e^-1). */
  stability: number;
  lastSeen: number;
  hinted: boolean;
  /** Contexto da última dica. */
  hintCtx: string | null;
  /** Contextos novos atravessados sem dica desde a última dica. */
  cleanSinceHint: string[];
  /** Peso de fricção das últimas exposições (0 = limpa). */
  recent: number[];
  /** Fricção acumulada com decaimento. */
  friction: number;
  spokenOk: number;
  spokenContexts: string[];
}

export interface MemoryParams {
  initialStability: number;
  maxStability: number;
  minStability: number;
  minSpacingMs: number;
  passGrowth: number;
  hintFactor: Record<HintLevel, number>;
  spokenOkGrowth: number;
  spokenFailFactor: number;
  frictionDecay: number;
  frictionWeight: { pass: number; spoken_ok: number; spoken_fail: number } & Record<HintLevel, number>;
  /** Flashcard: multiplicador da estabilidade por nota (0 encolhe; 1–3 crescem conforme o esquecimento). */
  reviewFactor: Record<ReviewGrade, number>;
  reviewFriction: Record<ReviewGrade, number>;
}

export const DEFAULT_PARAMS: MemoryParams = {
  initialStability: 1,
  maxStability: 365,
  minStability: 0.1,
  minSpacingMs: 10 * 60 * 1000,
  passGrowth: 1.15,
  hintFactor: { 1: 0.9, 2: 0.75, 3: 0.5 },
  spokenOkGrowth: 1.6,
  spokenFailFactor: 0.6,
  frictionDecay: 0.7,
  frictionWeight: { pass: 0, 1: 1, 2: 2, 3: 4, spoken_ok: 0, spoken_fail: 4 },
  reviewFactor: { 0: 0.5, 1: 1.3, 2: 2.2, 3: 3.2 },
  reviewFriction: { 0: 4, 1: 1, 2: 0, 3: 0 },
};

const MAX_CONTEXTS = 20;
const RECENT = 3;
const DAY = 24 * 60 * 60 * 1000;

export function newMemory(id: string): ItemMemory {
  return {
    id, exposures: 0, contexts: [], stability: 0, lastSeen: 0, hinted: false, hintCtx: null,
    cleanSinceHint: [], recent: [], friction: 0, spokenOk: 0, spokenContexts: [],
  };
}

export function retention(m: ItemMemory, now: number): number {
  if (m.stability <= 0 || m.lastSeen === 0) return 0;
  const days = Math.max(0, now - m.lastSeen) / DAY;
  return Math.exp(-days / m.stability);
}

const addUnique = (list: string[], v: string, cap = MAX_CONTEXTS) =>
  list.includes(v) ? list : [...list, v].slice(-cap);

const clamp = (x: number, p: MemoryParams) => Math.min(p.maxStability, Math.max(p.minStability, x));

export function applyEvent(
  prev: ItemMemory,
  ev: MemoryEvent,
  now: number,
  p: MemoryParams = DEFAULT_PARAMS,
): ItemMemory {
  const m: ItemMemory = {
    ...prev,
    contexts: [...prev.contexts],
    cleanSinceHint: [...prev.cleanSinceHint],
    recent: [...prev.recent],
    spokenContexts: [...prev.spokenContexts],
  };
  const first = m.stability <= 0;
  const spaced = first || now - m.lastSeen >= p.minSpacingMs;
  const r = retention(prev, now);
  if (first) m.stability = p.initialStability;

  const weight = ev.type === 'hint' ? p.frictionWeight[ev.level]
    : ev.type === 'review' ? p.reviewFriction[ev.grade]
    : p.frictionWeight[ev.type];
  // Fricção só "esfria" com exposições limpas espaçadas: reencontrar a palavra
  // no parágrafo seguinte, minutos depois de traduzi-la, não prova que ela foi aprendida.
  const clean = weight === 0;
  if (!clean || spaced) {
    m.friction = m.friction * p.frictionDecay + weight;
    m.recent = [...m.recent, weight].slice(-RECENT);
  }

  switch (ev.type) {
    case 'pass': {
      m.exposures++;
      m.contexts = addUnique(m.contexts, ev.ctx);
      if (!first && spaced && r > 0.5) m.stability = clamp(m.stability * p.passGrowth, p);
      // dedução depois de uma dica só conta com passagens espaçadas (mesma regra da fricção)
      if (m.hinted && spaced && ev.ctx !== m.hintCtx) m.cleanSinceHint = addUnique(m.cleanSinceHint, ev.ctx);
      break;
    }
    case 'hint': {
      m.exposures++;
      m.contexts = addUnique(m.contexts, ev.ctx);
      m.stability = clamp(m.stability * p.hintFactor[ev.level], p);
      m.hinted = true;
      m.hintCtx = ev.ctx;
      m.cleanSinceHint = [];
      break;
    }
    case 'spoken_ok': {
      m.spokenOk++;
      m.spokenContexts = addUnique(m.spokenContexts, ev.ctx);
      if (spaced || first) m.stability = clamp(m.stability * p.spokenOkGrowth, p);
      break;
    }
    case 'spoken_fail': {
      m.stability = clamp(m.stability * p.spokenFailFactor, p);
      break;
    }
    case 'review': {
      // Lembrar quando a memória já estava fraca vale mais que lembrar logo depois de ver
      // (efeito do espaçamento): o ganho cresce com o quanto já tinha sido esquecido.
      if (ev.grade === 0) m.stability = clamp(m.stability * p.reviewFactor[0], p);
      else if (!first) {
        const gain = 1 + (p.reviewFactor[ev.grade] - 1) * Math.max(0.2, 1 - r);
        m.stability = clamp(m.stability * gain, p);
      }
      break;
    }
  }
  m.lastSeen = now;
  return m;
}

/** Estado derivado (nunca gravado): depende do tempo por causa da retenção. */
export function deriveState(m: ItemMemory, now: number): LexState {
  if (m.exposures === 0 && m.spokenOk === 0) return 'unknown';
  const r = retention(m, now);
  const cleanRecent = m.recent.length >= RECENT && m.recent.slice(-RECENT).every((x) => x === 0);
  if (m.spokenOk >= 2 && m.spokenContexts.length >= 2 && r >= 0.85 && cleanRecent) return 'mastered';
  if (m.spokenOk >= 1) return 'spoken';
  if ((m.hinted && m.cleanSinceHint.length >= 2) || (!m.hinted && m.contexts.length >= 3)) return 'deduced';
  return 'seen';
}

export function stateCounts(mems: Iterable<ItemMemory>, now: number): Record<LexState, number> {
  const out: Record<LexState, number> = { unknown: 0, seen: 0, deduced: 0, spoken: 0, mastered: 0 };
  for (const m of mems) out[deriveState(m, now)]++;
  return out;
}
