// Sessão diária (Fase 25): um plano curto e fixo para o dia, montado a partir da memória e da telemetria.
// Tudo aqui é puro: recebe registros e datas, devolve números.

import type { Chapter } from '../types';
import { deriveState, STATE_ORDER, type ItemMemory, type LexState } from './memory';

/** Registro mínimo de atividade (subconjunto do log local). */
export interface ActivityLog {
  ts: number;
  type: string;
  chapter: string;
}

/** Tipos de registro que contam como "estudou hoje". */
export const ACTIVE_TYPES = new Set(['scene_done', 'review', 'mission_done', 'chapter_done']);

/** Dia local no formato AAAA-MM-DD. */
export function dayKey(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function shiftDay(ts: number, days: number): number {
  const d = new Date(ts);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

export function activeDays(logs: Iterable<ActivityLog>): Set<string> {
  const out = new Set<string>();
  for (const l of logs) if (ACTIVE_TYPES.has(l.type)) out.add(dayKey(l.ts));
  return out;
}

/** Dias seguidos com estudo, terminando hoje (ou ontem, se hoje ainda não começou). */
export function streak(days: Set<string>, now: number): number {
  let t = days.has(dayKey(now)) ? now : shiftDay(now, -1);
  let n = 0;
  while (days.has(dayKey(t))) {
    n++;
    t = shiftDay(t, -1);
  }
  return n;
}

/** Semana atual, de segunda a domingo: estudou em cada dia? */
export function weekActivity(days: Set<string>, now: number): { day: string; active: boolean; today: boolean; future: boolean }[] {
  const dow = (new Date(now).getDay() + 6) % 7; // segunda = 0
  const today = dayKey(now);
  return Array.from({ length: 7 }, (_, i) => {
    const t = shiftDay(now, i - dow);
    const day = dayKey(t);
    return { day, active: days.has(day), today: day === today, future: i > dow };
  });
}

// ---------------------------------------------------------------------------

export type StepKind = 'review' | 'read' | 'mission';

export interface DailyStep {
  kind: StepKind;
  /** Quantidade planejada (cartões, cenas ou missões). */
  target: number;
  /** Quanto já foi feito hoje (pode passar da meta). */
  done: number;
  complete: boolean;
  /** Minutos estimados da etapa inteira. */
  minutes: number;
  /** Capítulo da etapa (leitura e missão). */
  chapterId?: string;
}

export interface DailyPlan {
  steps: DailyStep[];
  /** Fração da sessão concluída, ponderada pelo tempo de cada etapa (0–1). */
  progress: number;
  complete: boolean;
  minutes: number;
}

export interface PlanInput {
  now: number;
  /** Registros de hoje (ou mais; os de outros dias são ignorados). */
  logs: ActivityLog[];
  /** Cartões vencidos agora. */
  due: number;
  /** Meta de cartões por dia. */
  reviewGoal: number;
  /** Meta de cenas por dia. */
  sceneGoal: number;
  /** Capítulo a ler (null se a história acabou). */
  readChapter: string | null;
  /** Capítulo com missão de conversa pendente. */
  missionChapter: string | null;
}

/** Minutos por unidade de cada etapa (estimativa para a barra e o rótulo). */
export const STEP_MINUTES: Record<StepKind, number> = { review: 0.3, read: 3, mission: 5 };

/**
 * O plano do dia: revisar o que vence, ler a história, conversar se houver missão.
 * As metas não sobem nem somem no meio do dia: o que já foi feito conta para elas.
 */
export function planDay(input: PlanInput): DailyPlan {
  const today = dayKey(input.now);
  const todays = input.logs.filter((l) => dayKey(l.ts) === today);
  const count = (type: string) => todays.filter((l) => l.type === type).length;
  const steps: DailyStep[] = [];

  const reviewed = count('review');
  const reviewTarget = Math.min(input.reviewGoal, reviewed + input.due);
  if (reviewTarget > 0) {
    steps.push(step('review', reviewTarget, reviewed));
  }

  const read = count('scene_done');
  if (input.readChapter || read > 0) {
    steps.push({ ...step('read', input.sceneGoal, read), ...(input.readChapter ? { chapterId: input.readChapter } : {}) });
  }

  const missions = todays.filter((l) => l.type === 'mission_done');
  if (input.missionChapter || missions.length) {
    const chapterId = input.missionChapter ?? missions[missions.length - 1]!.chapter;
    steps.push({ ...step('mission', 1, missions.length), chapterId });
  }

  const minutes = steps.reduce((s, x) => s + x.minutes, 0);
  const doneMin = steps.reduce((s, x) => s + Math.min(x.done, x.target) * STEP_MINUTES[x.kind], 0);
  return {
    steps,
    minutes,
    progress: minutes > 0 ? doneMin / minutes : 0,
    complete: steps.length > 0 && steps.every((x) => x.complete),
  };
}

function step(kind: StepKind, target: number, done: number): DailyStep {
  return { kind, target, done, complete: done >= target, minutes: target * STEP_MINUTES[kind] };
}

// ---------------------------------------------------------------------------

export interface ChapterMastery {
  /** Lemas novos do capítulo. */
  total: number;
  /** Quantos já foram vistos (qualquer estado). */
  seen: number;
  /** Quantos estão no mínimo deduzidos (entendidos sem ajuda). */
  known: number;
  /** Quantos já foram falados ou dominados. */
  active: number;
}

const rank = (s: LexState) => STATE_ORDER.indexOf(s);

/** Quanto do vocabulário novo de um capítulo você já domina. */
export function chapterMastery(chapter: Chapter, mems: Map<string, ItemMemory>, now: number): ChapterMastery {
  const out: ChapterMastery = { total: chapter.new_lemmas.length, seen: 0, known: 0, active: 0 };
  for (const l of chapter.new_lemmas) {
    const m = mems.get(l);
    if (!m) continue;
    const r = rank(deriveState(m, now));
    if (r >= rank('seen')) out.seen++;
    if (r >= rank('deduced')) out.known++;
    if (r >= rank('spoken')) out.active++;
  }
  return out;
}
