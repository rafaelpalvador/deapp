import type { Cefr } from './types';

export interface CefrParams {
  ttsRate: number;
  /** Máximo de lemas novos por capítulo. */
  maxNewLemmas: number;
  /** Cobertura mínima por posição do capítulo dentro do nível (o último valor vale para os seguintes). */
  coverage: number[];
  /** Aviso quando uma oração passa disso (null = sem limite). */
  maxSentenceWords: number | null;
  /** Palavras por fala do NPC (null = livre). */
  npcMaxWords: number | null;
  /** Lemas desconhecidos tolerados por fala do NPC (viram clicáveis). */
  npcNewPerReply: number;
  /** Lemas desconhecidos tolerados por missão inteira. */
  npcNewPerMission: number | null;
  missionTurns: [number, number] | null;
  transcriptVisible: boolean;
  starterHints: boolean;
  /** Lista completa de lemas no prompt (senão só nível + recicláveis). */
  fullWhitelistInPrompt: boolean;
}

export const CEFR: Record<Cefr, CefrParams> = {
  A1: {
    ttsRate: 0.78, maxNewLemmas: 15, coverage: [0.8, 0.88, 0.92, 0.94, 0.95],
    maxSentenceWords: 12, npcMaxWords: 12, npcNewPerReply: 1, npcNewPerMission: 2,
    missionTurns: [2, 4], transcriptVisible: true, starterHints: true, fullWhitelistInPrompt: true,
  },
  A2: {
    ttsRate: 0.88, maxNewLemmas: 20, coverage: [0.95],
    maxSentenceWords: 16, npcMaxWords: 22, npcNewPerReply: 1, npcNewPerMission: 3,
    missionTurns: [4, 6], transcriptVisible: false, starterHints: true, fullWhitelistInPrompt: true,
  },
  B1: {
    ttsRate: 0.95, maxNewLemmas: 60, coverage: [0.96],
    maxSentenceWords: 22, npcMaxWords: 40, npcNewPerReply: 2, npcNewPerMission: 5,
    missionTurns: [6, 10], transcriptVisible: false, starterHints: false, fullWhitelistInPrompt: false,
  },
  B2: {
    ttsRate: 1.0, maxNewLemmas: 120, coverage: [0.97],
    maxSentenceWords: 30, npcMaxWords: 60, npcNewPerReply: 3, npcNewPerMission: 8,
    missionTurns: [8, 14], transcriptVisible: false, starterHints: false, fullWhitelistInPrompt: false,
  },
  C1: {
    ttsRate: 1.05, maxNewLemmas: 160, coverage: [0.98],
    maxSentenceWords: null, npcMaxWords: 90, npcNewPerReply: 5, npcNewPerMission: null,
    missionTurns: null, transcriptVisible: false, starterHints: false, fullWhitelistInPrompt: false,
  },
  C2: {
    ttsRate: 1.1, maxNewLemmas: 200, coverage: [0.98],
    maxSentenceWords: null, npcMaxWords: null, npcNewPerReply: 8, npcNewPerMission: null,
    missionTurns: null, transcriptVisible: false, starterHints: false, fullWhitelistInPrompt: false,
  },
};

export function coverageTarget(level: Cefr, levelIndex: number): number {
  const list = CEFR[level].coverage;
  return list[Math.min(levelIndex, list.length - 1)]!;
}
