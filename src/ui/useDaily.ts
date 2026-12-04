import { useMemo } from 'react';
import { activeDays, planDay, streak, weekActivity, type Chapter, type DailyPlan } from '../engine';
import { DEFAULT_DAILY_REVIEWS, DEFAULT_DAILY_SCENES, useGame } from './game';
import { useReviewCount } from './Review';

export interface Daily {
  plan: DailyPlan;
  /** Capítulo a ler agora (em andamento ou o próximo liberado). */
  next: Chapter | null;
  /** Missão de conversa pendente de um capítulo recente. */
  mission: Chapter | null;
  due: number;
  streak: number;
  week: ReturnType<typeof weekActivity>;
}

/** Quantos capítulos para trás uma missão pendente ainda entra no plano do dia. */
const MISSION_WINDOW = 3;

export function useDaily(): Daily {
  const game = useGame();
  const due = useReviewCount();
  const chapters = game.pack.chapters;

  const currentId = game.progress.current?.chapterId;
  const next = chapters.find((c) => c.id === currentId)
    ?? chapters.find((c) => game.isUnlocked(c) && !game.isCompleted(c))
    ?? null;
  const horizon = (next?.index ?? chapters.length) - MISSION_WINDOW;
  const mission = [...chapters].reverse()
    .find((c) => c.index >= horizon && game.isCompleted(c) && c.voice_mission && !game.isMissionDone(c)) ?? null;

  return useMemo(() => {
    const now = Date.now();
    const days = activeDays(game.activity);
    const plan = planDay({
      now,
      logs: game.activity,
      due,
      reviewGoal: game.settings.dailyReviews ?? DEFAULT_DAILY_REVIEWS,
      sceneGoal: game.settings.dailyScenes ?? DEFAULT_DAILY_SCENES,
      readChapter: next?.id ?? null,
      missionChapter: mission?.id ?? null,
    });
    return { plan, next, mission, due, streak: streak(days, now), week: weekActivity(days, now) };
  }, [game.activity, game.settings, due, next, mission]);
}
