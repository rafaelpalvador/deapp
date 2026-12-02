// Métricas pessoais (SPEC §14), calculadas a partir da telemetria local.

import type { CompiledPack } from '../types';
import { deriveState, retention, type ItemMemory, type LexState } from './memory';

export interface MetricLog {
  ts: number;
  chapter: string;
  type: string;
  level?: number;
  ctx?: string;
  data?: Record<string, number | string>;
}

export interface ChapterMetrics {
  chapterId: string;
  title: string;
  tap1: number;
  tap2: number;
  hold: number;
  /** Meta de "segurar" (capítulo 1: ≤ 3). */
  holdGoal: number | null;
  paragraphsRead: number;
  paragraphsTouched: number;
  /** Fração dos parágrafos lidos sem nenhum toque (null se nada foi lido). */
  cleanShare: number | null;
}

export interface MissionMetrics {
  ts: number;
  chapterId: string;
  success: boolean;
  mode: string;
  turns: number;
  notUnderstood: number;
  regenerations: number;
  fallbacks: number;
}

export interface Snapshot {
  day: string;
  counts: Record<Exclude<LexState, 'unknown'>, number>;
}

export interface Metrics {
  chapters: ChapterMetrics[];
  missions: MissionMetrics[];
  snapshots: Snapshot[];
  /** Retenção média dos lemas dominados (null se não houver). */
  masteredRetention: number | null;
}

const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);

export function computeMetrics(pack: CompiledPack, logs: MetricLog[], mems: ItemMemory[], now: number): Metrics {
  const chapters: ChapterMetrics[] = [];
  for (const ch of pack.chapters) {
    const prefix = `${ch.id}/`;
    const hints = logs.filter((l) => l.type === 'hint' && l.ctx?.startsWith(prefix)
      && !l.ctx.includes('/mission') && !l.ctx.includes('/micro'));
    const scenes = new Set(logs.filter((l) => l.type === 'scene_done' && l.chapter === ch.id && l.ctx).map((l) => l.ctx!));
    const read = new Set(ch.scenes.filter((s) => scenes.has(s.id)).flatMap((s) => s.paragraphs.map((p) => p.id)));
    const touched = new Set(hints.map((l) => l.ctx!.slice(prefix.length)).filter((p) => read.has(p)));
    if (!hints.length && !read.size) continue;
    chapters.push({
      chapterId: ch.id,
      title: ch.title,
      tap1: hints.filter((l) => l.level === 1).length,
      tap2: hints.filter((l) => l.level === 2).length,
      hold: hints.filter((l) => l.level === 3).length,
      holdGoal: ch.index === 0 ? 3 : null,
      paragraphsRead: read.size,
      paragraphsTouched: touched.size,
      cleanShare: read.size ? 1 - touched.size / read.size : null,
    });
  }

  const missions: MissionMetrics[] = logs
    .filter((l) => l.type === 'mission_done')
    .map((l) => ({
      ts: l.ts,
      chapterId: l.chapter,
      success: l.level === 1,
      mode: String(l.data?.mode ?? '—'),
      turns: num(l.data?.turns),
      notUnderstood: num(l.data?.notUnderstood),
      regenerations: num(l.data?.regenerations),
      fallbacks: num(l.data?.fallbacks),
    }));

  const snapshots: Snapshot[] = logs
    .filter((l) => l.type === 'snapshot' && l.data)
    .map((l) => ({
      day: String(l.data!.day),
      counts: { seen: num(l.data!.seen), deduced: num(l.data!.deduced), spoken: num(l.data!.spoken), mastered: num(l.data!.mastered) },
    }));

  const mastered = mems.filter((m) => deriveState(m, now) === 'mastered');
  const masteredRetention = mastered.length ? mastered.reduce((s, m) => s + retention(m, now), 0) / mastered.length : null;

  return { chapters, missions, snapshots, masteredRetention };
}
