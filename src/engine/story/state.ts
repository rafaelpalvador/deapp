import type { Chapter, Scene } from '../types';

export interface StoryState {
  chapterId: string;
  sceneId: string;
  flags: Record<string, string | number | boolean>;
  affinity: Record<string, number>;
  /** Cenas visitadas neste capítulo, em ordem. */
  history: string[];
  done: boolean;
}

export function sceneOf(ch: Chapter, id: string): Scene {
  const s = ch.scenes.find((x) => x.id === id);
  if (!s) throw new Error(`Cena "${id}" não existe em ${ch.id}`);
  return s;
}

function isEnding(s: Scene): boolean {
  return !s.next && s.choices.length === 0;
}

/** Começa um capítulo, mantendo flags e afinidade de capítulos anteriores. */
export function startChapter(ch: Chapter, carry?: Pick<StoryState, 'flags' | 'affinity'>): StoryState {
  const first = sceneOf(ch, ch.start);
  return {
    chapterId: ch.id,
    sceneId: ch.start,
    flags: { ...(carry?.flags ?? {}) },
    affinity: { ...(carry?.affinity ?? {}) },
    history: [ch.start],
    done: isEnding(first),
  };
}

function goTo(ch: Chapter, st: StoryState, target: string): StoryState {
  const next = sceneOf(ch, target);
  return { ...st, sceneId: target, history: [...st.history, target], done: isEnding(next) };
}

/** Avança uma cena linear (com "next"). */
export function advance(ch: Chapter, st: StoryState): StoryState {
  const s = sceneOf(ch, st.sceneId);
  if (s.choices.length) throw new Error(`Cena "${s.id}" exige uma escolha`);
  if (!s.next) return { ...st, done: true };
  return goTo(ch, st, s.next);
}

/** Aplica uma escolha: flags, afinidade e destino. */
export function choose(ch: Chapter, st: StoryState, choiceId: string): StoryState {
  const s = sceneOf(ch, st.sceneId);
  const c = s.choices.find((x) => x.id === choiceId);
  if (!c) throw new Error(`Escolha "${choiceId}" não existe em "${s.id}"`);
  const affinity = { ...st.affinity };
  for (const [npc, delta] of Object.entries(c.affinity ?? {})) affinity[npc] = (affinity[npc] ?? 0) + delta;
  return goTo(ch, { ...st, flags: { ...st.flags, ...(c.set ?? {}) }, affinity }, c.goto);
}
