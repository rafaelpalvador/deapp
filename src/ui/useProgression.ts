import { useEffect, useMemo, useState } from 'react';
import { computeProgression, type Progression } from '../engine';
import { useGame } from './game';

const LEVEL_KEY = 'wortweg-seen-level';

function readSeenLevel(): number | null {
  try {
    const raw = localStorage.getItem(LEVEL_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 1 ? n : null;
  } catch {
    return null;
  }
}

function writeSeenLevel(level: number) {
  try {
    localStorage.setItem(LEVEL_KEY, String(level));
  } catch {
    // armazenamento indisponível
  }
}

export function useProgression(): {
  progression: Progression;
  leveledUpTo: number | null;
  dismissLevelUp(): void;
} {
  const game = useGame();
  const progression = useMemo(
    () =>
      computeProgression({
        pack: game.pack,
        memories: game.memories,
        completedChapters: game.progress.completed ?? [],
        completedMissions: game.progress.missions ?? [],
        activity: game.activity,
        now: Date.now(),
      }),
    [game.pack, game.memories, game.progress.completed, game.progress.missions, game.activity],
  );

  const [leveledUpTo, setLeveledUpTo] = useState<number | null>(null);

  useEffect(() => {
    if (!game.ready) return;
    const seen = readSeenLevel();
    if (seen === null) {
      // Primeira inicialização: grava nível atual sem disparar modal retroativo
      writeSeenLevel(progression.level);
      return;
    }
    if (progression.level > seen) {
      setLeveledUpTo(progression.level);
      writeSeenLevel(progression.level);
    } else if (progression.level < seen) {
      // Caso o usuário tenha apagado o progresso
      writeSeenLevel(progression.level);
    }
  }, [game.ready, progression.level]);

  return {
    progression,
    leveledUpTo,
    dismissLevelUp: () => setLeveledUpTo(null),
  };
}
