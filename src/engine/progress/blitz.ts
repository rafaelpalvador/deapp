// Mini-treinos ativos de 60 segundos (Blitz-Training), Palavra do Dia e Carimbos do Passaporte.
// TypeScript puro: determinístico e testável.
import { renderText } from '../lexicon/annotate';
import { retention, type ItemMemory } from './memory';
import { lemmaExamples } from './review';
import type { CompiledPack, LexEntry, Sentence } from '../types';

export interface GenderQuestion {
  lemma: string;
  gender: 'm' | 'f' | 'n';
  plural?: string | null;
  visual?: string;
  native?: string;
  example?: string;
}

export interface SentenceQuestion {
  text: string;
  words: string[];
  shuffled: string[];
  chapterTitle: string;
  chapterIndex: number;
}

export interface ListeningQuestion {
  text: string;
  options: string[];
  answerIndex: number;
  chapterTitle: string;
}

export interface WordOfDay {
  lemma: string;
  article?: 'der' | 'die' | 'das';
  gender?: 'm' | 'f' | 'n';
  pos: string;
  visual?: string;
  mono?: string;
  native?: string;
  example?: string;
}

export interface PassportStamp {
  id: string;
  title: string;
  subtitle: string;
  code: string;
  unlocked: boolean;
  progress?: string;
}

const ARTICLE = { m: 'der', f: 'die', n: 'das' } as const;

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle<T>(arr: readonly T[], seed: number): T[] {
  const out = [...arr];
  let s = seed || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Monta uma rodada de "Der · Die · Das Blitz" priorizando substantivos já encontrados
 * com menor retenção ou maior fricção. Se o jogador ainda tiver poucos, completa com o Cap. 1.
 */
export function buildGenderBlitz(
  pack: CompiledPack,
  memories: Map<string, ItemMemory>,
  upToIndex: number,
  now: number,
  count = 10,
): GenderQuestion[] {
  const seenNouns: { entry: LexEntry; score: number }[] = [];
  const seenIds = new Set<string>();

  for (const [id, mem] of memories) {
    const entry = pack.lexicon[id];
    if (!entry || entry.pos !== 'noun' || !entry.gender) continue;
    seenIds.add(id);
    const r = retention(mem, now);
    // Prioriza substantivos que estão esfriando ou tiveram fricção
    const score = (1 - r) + 0.25 * mem.friction + ((hashStr(`${id}:${Math.floor(now / 60000)}`) % 100) / 500);
    seenNouns.push({ entry, score });
  }
  seenNouns.sort((a, b) => b.score - a.score);

  const picked: LexEntry[] = seenNouns.slice(0, count).map((x) => x.entry);

  // Se o jogador acabou de começar e ainda tem poucos substantivos vistos, completa dos capítulos iniciais
  if (picked.length < count) {
    for (const ch of pack.chapters) {
      if (ch.index > Math.max(0, upToIndex)) break;
      for (const l of ch.new_lemmas) {
        if (picked.length >= count) break;
        if (seenIds.has(l)) continue;
        const entry = pack.lexicon[l];
        if (entry && entry.pos === 'noun' && entry.gender) {
          seenIds.add(l);
          picked.push(entry);
        }
      }
    }
  }

  return seededShuffle(picked, now).map((e) => {
    const ex = lemmaExamples(pack, e.lemma, Math.max(0, upToIndex), 1)[0];
    return {
      lemma: e.lemma,
      gender: e.gender!,
      plural: e.plural,
      visual: e.hints?.visual,
      native: e.hints?.native,
      example: ex ? renderText([ex]) : undefined,
    };
  });
}

function collectSentences(pack: CompiledPack, upToIndex: number): { s: Sentence; text: string; words: string[]; chTitle: string; chIndex: number }[] {
  const out: { s: Sentence; text: string; words: string[]; chTitle: string; chIndex: number }[] = [];
  const seen = new Set<string>();
  for (const ch of pack.chapters) {
    if (ch.index > Math.max(0, upToIndex)) break;
    for (const sc of ch.scenes) {
      for (const p of sc.paragraphs) {
        for (const s of p.sentences) {
          const text = renderText([s]).trim();
          if (seen.has(text)) continue;
          const words = s.tokens.filter((t) => t.k !== 'p').map((t) => t.s);
          if (words.length >= 4 && words.length <= 8 && !/[„"«:]/.test(text)) {
            seen.add(text);
            out.push({ s, text, words, chTitle: ch.title, chIndex: ch.index });
          }
        }
      }
    }
  }
  return out;
}

/** Monta uma rodada de "Satzbau" (ordenar palavras de frases reais do livro). */
export function buildSentenceBlitz(
  pack: CompiledPack,
  upToIndex: number,
  seed: number,
  count = 6,
): SentenceQuestion[] {
  const pool = collectSentences(pack, upToIndex);
  const picked = seededShuffle(pool, seed).slice(0, count);
  return picked.map((item, idx) => {
    let shuffled = seededShuffle(item.words, seed + idx * 97 + 13);
    // Garante que não venha já na ordem exata
    if (shuffled.every((w, i) => w === item.words[i]) && shuffled.length >= 2) {
      shuffled = [...shuffled.slice(1), shuffled[0]!];
    }
    return {
      text: item.text,
      words: item.words,
      shuffled,
      chapterTitle: item.chTitle,
      chapterIndex: item.chIndex,
    };
  });
}

/** Monta uma rodada de "Hör-Blitz" (ouvir uma frase do livro e escolher a correspondente). */
export function buildListeningBlitz(
  pack: CompiledPack,
  upToIndex: number,
  seed: number,
  count = 6,
): ListeningQuestion[] {
  const pool = collectSentences(pack, upToIndex);
  if (pool.length < 3) return [];
  const picked = seededShuffle(pool, seed + 7).slice(0, count);
  return picked.map((target, idx) => {
    const distractors = seededShuffle(
      pool.filter((p) => p.text !== target.text),
      seed + idx * 131 + 5,
    ).slice(0, 2);
    const all = seededShuffle([target.text, ...distractors.map((d) => d.text)], seed + idx * 53 + 19);
    return {
      text: target.text,
      options: all,
      answerIndex: all.indexOf(target.text),
      chapterTitle: target.chTitle,
    };
  });
}

/** Palavra do Dia determinística para a aba Hoje (muda 1x por dia). */
export function wordOfTheDay(
  pack: CompiledPack,
  memories: Map<string, ItemMemory>,
  upToIndex: number,
  dayKeyStr: string,
): WordOfDay | null {
  const candidates: LexEntry[] = [];
  for (const id of memories.keys()) {
    const e = pack.lexicon[id];
    if (e && (e.pos === 'noun' || e.pos === 'verb' || e.pos === 'adj') && e.hints?.native) {
      candidates.push(e);
    }
  }
  // Fallback para palavras ricas do capítulo inicial quando o jogador ainda não começou
  if (candidates.length === 0) {
    for (const ch of pack.chapters.slice(0, Math.max(1, upToIndex + 1))) {
      for (const l of ch.new_lemmas) {
        const e = pack.lexicon[l];
        if (e && (e.pos === 'noun' || e.pos === 'verb' || e.pos === 'adj') && e.hints?.native) {
          candidates.push(e);
        }
      }
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.lemma.localeCompare(b.lemma, 'de'));
  const entry = candidates[hashStr(dayKeyStr) % candidates.length]!;
  const ex = lemmaExamples(pack, entry.lemma, Math.max(0, upToIndex), 1)[0];
  return {
    lemma: entry.lemma,
    article: entry.pos === 'noun' && entry.gender ? ARTICLE[entry.gender] : undefined,
    gender: entry.pos === 'noun' ? entry.gender : undefined,
    pos: entry.pos,
    visual: entry.hints?.visual,
    mono: entry.hints?.mono,
    native: entry.hints?.native,
    example: ex ? renderText([ex]) : undefined,
  };
}

/** Carimbos do Passaporte de Leipzig (Reisepass) baseados no progresso real. */
export function computeStamps(input: {
  completedChapters: number;
  a1Done: boolean;
  a2Done: boolean;
  b1Done: boolean;
  b2Done: boolean;
  wordsFound: number;
  wordsSpoken: number;
  missionsDone: number;
  streak: number;
}): PassportStamp[] {
  return [
    {
      id: 'ankunft',
      code: 'LEJ · HBF',
      title: 'Ankunft',
      subtitle: '1º capítulo concluído',
      unlocked: input.completedChapters >= 1,
      progress: `${Math.min(1, input.completedChapters)}/1`,
    },
    {
      id: 'gespraech',
      code: 'KAFFEE · 01',
      title: 'Erstes Gespräch',
      subtitle: '1ª conversa concluída',
      unlocked: input.missionsDone >= 1,
      progress: `${Math.min(1, input.missionsDone)}/1`,
    },
    {
      id: 'worter100',
      code: 'WORT · 100',
      title: '100 Wörter',
      subtitle: '100 palavras encontradas',
      unlocked: input.wordsFound >= 100,
      progress: `${Math.min(100, input.wordsFound)}/100`,
    },
    {
      id: 'serie7',
      code: 'TAG · 07',
      title: 'Eine Woche',
      subtitle: '7 dias seguidos',
      unlocked: input.streak >= 7,
      progress: `${Math.min(7, input.streak)}/7`,
    },
    {
      id: 'a1',
      code: 'S1 · A1',
      title: 'Fünf Tage',
      subtitle: 'Arco A1 completo',
      unlocked: input.a1Done,
    },
    {
      id: 'a2',
      code: 'S2 · A2',
      title: 'Drei Monate',
      subtitle: 'Arco A2 completo',
      unlocked: input.a2Done,
    },
    {
      id: 'b1',
      code: 'S3 · B1',
      title: 'Ein Jahr',
      subtitle: 'Arco B1 completo',
      unlocked: input.b1Done,
    },
    {
      id: 'b2',
      code: 'S4 · B2',
      title: 'Zu Hause',
      subtitle: 'Arco B2 completo',
      unlocked: input.b2Done,
    },
  ];
}
