import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import packs from 'virtual:packs';
import {
  applyEvent, lexiconFromPack, newMemory, sceneEvents, stateCounts,
  type Chapter, type CompiledPack, type HintLevel, type ItemMemory, type Lexicon, type MemoryEvent, type Profile,
  type Scene, type StoryState,
} from '../engine';
import { loadAIConfig, saveAIConfig, type AIConfig } from '../ai/config';
import { db, type ProgressRow } from '../storage/db';
import { setSystemVoiceFallback } from '../voice/tts';

export const PACK_ID = 'de';

export interface Settings {
  /** Narração mais lenta (0,75× da velocidade do nível). */
  slow: boolean;
  /** Sabe inglês (cognatos contam como conhecidos). */
  english: boolean;
  /** Usar a voz do sistema (Google/Android, navegador) quando faltar áudio embutido. */
  systemVoice?: boolean;
  /** Última vez que a microcena foi oferecida (lida ou pulada). */
  microLast?: number;
}

const DEFAULT_SETTINGS: Settings = { slow: false, english: true };

interface Game {
  ready: boolean;
  pack: CompiledPack;
  lexicon: Lexicon;
  memories: Map<string, ItemMemory>;
  progress: ProgressRow;
  settings: Settings;
  profile: Profile;
  ai: AIConfig | null;
  isUnlocked(ch: Chapter): boolean;
  isCompleted(ch: Chapter): boolean;
  /** Registra a leitura de uma cena (passagens e dicas) na memória. */
  finishScene(chapter: Chapter, scene: Scene, touched: (pid: string, lemma: string) => 0 | HintLevel): Promise<void>;
  /** Dica usada numa cena já concluída: vai direto para a memória. */
  applyHint(lemma: string, level: HintLevel, ctx: string): Promise<void>;
  logHint(chapter: Chapter, lemma: string, level: HintLevel, ctx: string): void;
  saveStory(story: StoryState): Promise<void>;
  completeChapter(chapter: Chapter, story: StoryState): Promise<void>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  saveAI(c: AIConfig): Promise<void>;
  /** Aplica eventos de memória (missão de conversa) de uma vez. Devolve as memórias novas. */
  applyEvents(events: { lemma: string; event: MemoryEvent }[]): Promise<ItemMemory[]>;
  /** Fim da missão: registra no log e, se cumprida, no progresso. */
  completeMission(chapter: Chapter, success: boolean, data?: Record<string, number | string>): Promise<void>;
  isMissionDone(ch: Chapter): boolean;
  reload(): Promise<void>;
}

const Ctx = createContext<Game | null>(null);

/** Uma foto por dia dos estados do grafo (SPEC §14: distribuição ao longo do tempo). */
async function dailySnapshot(mems: ItemMemory[]) {
  if (!mems.length) return;
  const day = new Date().toISOString().slice(0, 10);
  const last = await db.log.where('type').equals('snapshot').last();
  if (last?.data?.day === day) return;
  const now = Date.now();
  await db.log.add({ ts: now, pack: PACK_ID, chapter: '', type: 'snapshot', data: { day, ...stateCounts(mems, now) } });
}

export function useGame(): Game {
  const g = useContext(Ctx);
  if (!g) throw new Error('useGame fora do GameProvider');
  return g;
}

function emptyProgress(): ProgressRow {
  return { pack: PACK_ID, completed: [], current: null, flags: {}, affinity: {} };
}

export function GameProvider({ children }: { children: ReactNode }) {
  const pack = packs[PACK_ID]!;
  const lexicon = useMemo(() => lexiconFromPack(pack), [pack]);
  const [ready, setReady] = useState(false);
  const [memories, setMemories] = useState(new Map<string, ItemMemory>());
  const [progress, setProgress] = useState<ProgressRow>(emptyProgress);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [ai, setAI] = useState<AIConfig | null>(null);
  const memRef = useRef(memories);
  memRef.current = memories;

  useEffect(() => setSystemVoiceFallback(settings.systemVoice === true), [settings.systemVoice]);

  const reload = useCallback(async () => {
    const [rows, prog, sets, aiConfig] = await Promise.all([
      db.memories.where('pack').equals(PACK_ID).toArray(),
      db.progress.get(PACK_ID),
      db.settings.get('settings'),
      loadAIConfig(),
    ]);
    setAI(aiConfig);
    setMemories(new Map(rows.map((r) => [r.mem.id, r.mem])));
    await dailySnapshot(rows.map((r) => r.mem));
    setProgress(prog ?? emptyProgress());
    setSettings({ ...DEFAULT_SETTINGS, ...((sets?.value as Partial<Settings>) ?? {}) });
    setReady(true);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const saveProgress = useCallback(async (p: ProgressRow) => {
    setProgress(p);
    await db.progress.put(p);
  }, []);

  const game: Game = {
    ready,
    pack,
    lexicon,
    memories,
    progress,
    settings,
    profile: settings.english ? 'en' : 'base',
    ai,

    isMissionDone: (ch) => !!progress.missions?.includes(ch.id),
    isCompleted: (ch) => progress.completed.includes(ch.id),
    isUnlocked: (ch) => ch.index === 0 || progress.completed.includes(pack.chapters[ch.index - 1]!.id),

    async finishScene(chapter, scene, touched) {
      const now = Date.now();
      const next = new Map(memRef.current);
      const changed: ItemMemory[] = [];
      for (const { lemma, event } of sceneEvents(chapter.id, scene, touched)) {
        const m = applyEvent(next.get(lemma) ?? newMemory(lemma), event, now);
        next.set(lemma, m);
        changed.push(m);
      }
      setMemories(next);
      await db.memories.bulkPut(changed.map((mem) => ({ key: `${PACK_ID}:${mem.id}`, pack: PACK_ID, mem })));
      await db.log.add({ ts: now, pack: PACK_ID, chapter: chapter.id, type: 'scene_done', ctx: scene.id });
    },

    async applyHint(lemma, level, ctx) {
      const m = applyEvent(memRef.current.get(lemma) ?? newMemory(lemma), { type: 'hint', level, ctx }, Date.now());
      setMemories(new Map(memRef.current).set(lemma, m));
      await db.memories.put({ key: `${PACK_ID}:${lemma}`, pack: PACK_ID, mem: m });
    },

    logHint(chapter, lemma, level, ctx) {
      void db.log.add({ ts: Date.now(), pack: PACK_ID, chapter: chapter.id, type: 'hint', lemma, level, ctx });
    },

    async saveStory(story) {
      await saveProgress({ ...progress, current: story });
    },

    async completeChapter(chapter, story) {
      await saveProgress({
        ...progress,
        completed: progress.completed.includes(chapter.id) ? progress.completed : [...progress.completed, chapter.id],
        current: null,
        flags: story.flags,
        affinity: story.affinity,
      });
      await db.log.add({ ts: Date.now(), pack: PACK_ID, chapter: chapter.id, type: 'chapter_done' });
    },

    async updateSettings(patch) {
      const s = { ...settings, ...patch };
      setSettings(s);
      await db.settings.put({ key: 'settings', value: s });
    },

    async saveAI(c) {
      setAI(c);
      await saveAIConfig(c);
    },

    async applyEvents(events) {
      const now = Date.now();
      const next = new Map(memRef.current);
      for (const { lemma, event } of events) next.set(lemma, applyEvent(next.get(lemma) ?? newMemory(lemma), event, now));
      const changed = [...new Set(events.map((e) => e.lemma))].map((l) => next.get(l)!);
      setMemories(next);
      await db.memories.bulkPut(changed.map((mem) => ({ key: `${PACK_ID}:${mem.id}`, pack: PACK_ID, mem })));
      return changed;
    },

    async completeMission(chapter, success, data) {
      await db.log.add({ ts: Date.now(), pack: PACK_ID, chapter: chapter.id, type: 'mission_done', level: success ? 1 : 0, ...(data ? { data } : {}) });
      if (success && !progress.missions?.includes(chapter.id)) {
        await saveProgress({ ...progress, missions: [...(progress.missions ?? []), chapter.id] });
      }
    },

    reload,
  };

  return <Ctx.Provider value={game}>{children}</Ctx.Provider>;
}
