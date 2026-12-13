// Sistema de Níveis (Stufen), XP real, prontidão CEFR (A1–B2),
// domínio por gênero (der/die/das) e heatmap de constância.
// TypeScript puro: zero dependência de React/DOM/Dexie.
import type { Cefr, CompiledPack } from '../types';
import { dayKey, type ActivityLog } from './daily';
import { deriveState, retention, stateCounts, type ItemMemory } from './memory';

export interface RankInfo {
  titleDe: string;
  subtitlePt: string;
}

export interface CefrProgress {
  level: Cefr;
  line: string;
  chaptersDone: number;
  chaptersTotal: number;
  wordsKnown: number;
  wordsTotal: number;
  /** Prontidão combinada 0..1 (50% capítulos + 50% vocabulário entendido/dominado). */
  readiness: number;
}

export interface GenderStats {
  gender: 'm' | 'f' | 'n';
  article: 'der' | 'die' | 'das';
  seen: number;
  mastered: number;
  avgRetention: number | null;
}

export interface Progression {
  xp: number;
  level: number;
  rank: RankInfo;
  currentLevelXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpNeededForNext: number;
  /** Fração 0..1 dentro do nível atual. */
  levelProgress: number;
  /** Subnível CEFR estimado (ex.: "A1.1", "A1.2", "A2.1"...). */
  cefrTag: string;
  cefr: CefrProgress[];
  genders: GenderStats[];
}

export interface HeatmapDay {
  day: string;
  count: number;
  /** 0 = inativo, 1..4 = intensidade crescente */
  intensity: 0 | 1 | 2 | 3 | 4;
  today: boolean;
}

const LINE_CODE: Partial<Record<Cefr, string>> = { A1: 'S1', A2: 'S2', B1: 'S3', B2: 'S4' };

/** XP total necessário para alcançar o nível `level` (Stufe 1 = 0 XP). */
export function levelThreshold(level: number): number {
  const n = Math.max(0, level - 1);
  return Math.round(90 * n + 35 * n * n);
}

/** Patente alemã correspondente ao nível (Stufe). */
export function rankForLevel(level: number): RankInfo {
  if (level <= 2) return { titleDe: 'Reisender', subtitlePt: 'Recém-chegado a Leipzig' };
  if (level <= 5) return { titleDe: 'Entdecker', subtitlePt: 'Explorador das ruas' };
  if (level <= 9) return { titleDe: 'Nachbar', subtitlePt: 'Vizinho na cidade' };
  if (level <= 14) return { titleDe: 'Gesprächspartner', subtitlePt: 'Conversador confiante' };
  if (level <= 20) return { titleDe: 'Stammgast', subtitlePt: 'Habitue dos cafés' };
  if (level <= 26) return { titleDe: 'Leipziger', subtitlePt: 'Em casa no idioma' };
  return { titleDe: 'Sprachmeister', subtitlePt: 'Mestre do caminho' };
}

export interface ProgressionInput {
  pack: CompiledPack;
  memories: Map<string, ItemMemory>;
  completedChapters: readonly string[];
  completedMissions: readonly string[];
  activity: readonly ActivityLog[];
  now: number;
}

/** Calcula XP real, Stufe, prontidão CEFR (A1–B2) e domínio por gênero. */
export function computeProgression(input: ProgressionInput): Progression {
  const { pack, memories, completedChapters, completedMissions, activity, now } = input;
  const memList = [...memories.values()];
  const counts = stateCounts(memList, now);
  const doneSet = new Set(completedChapters);

  // XP honesto: deriva diretamente de aquisição real + prática registrada
  const vocabXp = counts.seen * 2 + counts.deduced * 5 + counts.spoken * 10 + counts.mastered * 18;
  const chapterXp = completedChapters.length * 80;
  const missionXp = completedMissions.length * 60;
  const recentPracticeXp = activity.reduce((sum, a) => {
    if (a.type === 'scene_done') return sum + 12;
    if (a.type === 'review') return sum + 3;
    if (a.type === 'mission_done') return sum + 20;
    return sum;
  }, 0);
  const xp = vocabXp + chapterXp + missionXp + recentPracticeXp;

  let level = 1;
  while (xp >= levelThreshold(level + 1)) level++;

  const currentLevelXp = levelThreshold(level);
  const nextLevelXp = levelThreshold(level + 1);
  const xpIntoLevel = xp - currentLevelXp;
  const span = Math.max(1, nextLevelXp - currentLevelXp);
  const levelProgress = Math.min(1, xpIntoLevel / span);

  // Prontidão CEFR por nível
  const cefrLevels = [...new Set(pack.chapters.map((c) => c.cefr))];
  const cefr: CefrProgress[] = cefrLevels.map((lvl) => {
    const chs = pack.chapters.filter((c) => c.cefr === lvl);
    const chaptersDone = chs.filter((c) => doneSet.has(c.id)).length;
    const lemmas = new Set<string>();
    for (const c of chs) for (const l of c.new_lemmas) lemmas.add(l);

    let wordsKnown = 0;
    for (const l of lemmas) {
      const m = memories.get(l);
      if (!m) continue;
      const st = deriveState(m, now);
      if (st === 'deduced' || st === 'spoken' || st === 'mastered') wordsKnown++;
    }
    const chShare = chs.length ? chaptersDone / chs.length : 0;
    const wShare = lemmas.size ? wordsKnown / lemmas.size : 0;
    return {
      level: lvl,
      line: LINE_CODE[lvl] ?? lvl,
      chaptersDone,
      chaptersTotal: chs.length,
      wordsKnown,
      wordsTotal: lemmas.size,
      readiness: chShare * 0.5 + wShare * 0.5,
    };
  });

  // Subnível CEFR estimado (ex.: A1.1 → A1.2 → A2.1...)
  let cefrTag = 'A1.1';
  for (const c of cefr) {
    if (c.readiness >= 0.85) {
      cefrTag = `${c.level}.2`;
    } else if (c.readiness >= 0.4) {
      cefrTag = `${c.level}.2`;
      break;
    } else {
      cefrTag = `${c.level}.1`;
      break;
    }
  }

  // Estatísticas por gênero (der / die / das)
  const genders: GenderStats[] = (
    [
      { gender: 'm', article: 'der' },
      { gender: 'f', article: 'die' },
      { gender: 'n', article: 'das' },
    ] as const
  ).map(({ gender, article }) => {
    let seen = 0;
    let mastered = 0;
    let retSum = 0;
    for (const m of memList) {
      const entry = pack.lexicon[m.id];
      if (!entry || entry.pos !== 'noun' || entry.gender !== gender) continue;
      seen++;
      const st = deriveState(m, now);
      if (st === 'spoken' || st === 'mastered') mastered++;
      retSum += retention(m, now);
    }
    return {
      gender,
      article,
      seen,
      mastered,
      avgRetention: seen > 0 ? retSum / seen : null,
    };
  });

  return {
    xp,
    level,
    rank: rankForLevel(level),
    currentLevelXp,
    nextLevelXp,
    xpIntoLevel,
    xpNeededForNext: Math.max(0, nextLevelXp - xp),
    levelProgress,
    cefrTag,
    cefr,
    genders,
  };
}

/** Constrói um heatmap de atividade dos últimos `days` dias (terminando hoje). */
export function buildActivityHeatmap(logs: readonly ActivityLog[], now: number, days = 42): HeatmapDay[] {
  const counts = new Map<string, number>();
  for (const l of logs) {
    const k = dayKey(l.ts);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const today = dayKey(now);
  const out: HeatmapDay[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const k = dayKey(d.getTime());
    const count = counts.get(k) ?? 0;
    const intensity: 0 | 1 | 2 | 3 | 4 = count === 0 ? 0 : count <= 2 ? 1 : count <= 6 ? 2 : count <= 14 ? 3 : 4;
    out.push({ day: k, count, intensity, today: k === today });
  }
  return out;
}
