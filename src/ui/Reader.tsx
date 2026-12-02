import { useEffect, useMemo, useRef, useState } from 'react';
import {
  advance, CEFR, choose, renderText, startChapter,
  type Chapter, type HintLevel, type Paragraph, type Sentence, type StoryState,
} from '../engine';
import { tts } from '../voice/tts';
import { ChapterEnd, type SessionStats } from './ChapterEnd';
import { useGame } from './game';
import { HintPanel, type Selection } from './HintPanel';
import { Word } from './Word';

interface Props {
  chapter: Chapter;
  onExit(): void;
  onMission(): void;
}

const occKey = (pid: string, si: number, ti: number) => `${pid}:${si}:${ti}`;
const touchKey = (pid: string, lemma: string) => `${pid}|${lemma}`;

export function Reader({ chapter, onExit, onMission }: Props) {
  const game = useGame();
  const [story, setStory] = useState<StoryState>(() => {
    const cur = game.progress.current;
    return cur && cur.chapterId === chapter.id
      ? cur
      : startChapter(chapter, { flags: game.progress.flags, affinity: game.progress.affinity });
  });
  /** Nível máximo de dica por parágrafo + lema (vira evento de memória ao sair da cena). */
  const [touched, setTouched] = useState(new Map<string, HintLevel>());
  /** Nível atual do painel por ocorrência (toque 1 → 2). */
  const [occLevel, setOccLevel] = useState(new Map<string, 1 | 2>());
  const [selected, setSelected] = useState<Selection | null>(null);
  const [holding, setHolding] = useState<{ text: string; x: number; y: number } | null>(null);
  const [playing, setPlaying] = useState<{ pid: string; si: number } | null>(null);
  const [stats, setStats] = useState<SessionStats>({ tap1: 0, tap2: 0, hold: 0 });
  const [finished, setFinished] = useState(false);
  const [busy, setBusy] = useState(false);
  const playToken = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);

  /** Primeira ocorrência de cada lema novo no caminho lido: só ela ganha sublinhado. */
  const firstOccurrences = useMemo(() => {
    const fresh = new Set(chapter.new_lemmas);
    const keys = new Set<string>();
    for (const id of story.history) {
      for (const p of chapter.scenes.find((s) => s.id === id)!.paragraphs) {
        p.sentences.forEach((s, si) => s.tokens.forEach((t, ti) => {
          if (t.k === 'w' && t.l && !t.tail && fresh.has(t.l)) {
            fresh.delete(t.l);
            keys.add(occKey(p.id, si, ti));
          }
        }));
      }
    }
    return keys;
  }, [chapter, story.history]);
  const exited = useMemo(() => new Set(story.history.slice(0, -1)), [story.history]);
  const rate = CEFR[chapter.cefr].ttsRate * (game.settings.slow ? 0.75 : 1);
  const current = chapter.scenes.find((s) => s.id === story.sceneId)!;

  useEffect(() => () => {
    playToken.current++;
    void tts().stop();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [story.sceneId]);

  // ---- dicas -------------------------------------------------------------

  function registerHint(sceneId: string, pid: string, lemma: string, level: HintLevel) {
    const k = touchKey(pid, lemma);
    const prev = touched.get(k) ?? 0;
    game.logHint(chapter, lemma, level, `${chapter.id}/${pid}`);
    const field = level === 1 ? 'tap1' : level === 2 ? 'tap2' : 'hold';
    setStats((s) => ({ ...s, [field]: s[field] + 1 }));
    if (level <= prev) return;
    setTouched(new Map(touched).set(k, level));
    // cena já concluída: a memória precisa saber agora
    if (exited.has(sceneId)) void game.applyHint(lemma, level, `${chapter.id}/${pid}`);
  }

  function tap(sceneId: string, pid: string, si: number, ti: number, lemma: string, surface: string) {
    const k = occKey(pid, si, ti);
    const level: 1 | 2 = occLevel.get(k) === 1 || occLevel.get(k) === 2 ? 2 : 1;
    setOccLevel(new Map(occLevel).set(k, level));
    setSelected({ key: k, lemma, surface, level });
    registerHint(sceneId, pid, lemma, level);
  }

  function holdStart(sceneId: string, pid: string, lemma: string, x: number, y: number) {
    const native = game.pack.lexicon[lemma]?.hints?.native ?? '—';
    setHolding({ text: native, x, y });
    registerHint(sceneId, pid, lemma, 3);
  }

  // ---- áudio -------------------------------------------------------------

  async function play(p: Paragraph) {
    const token = ++playToken.current;
    await tts().stop();
    for (let si = 0; si < p.sentences.length; si++) {
      if (playToken.current !== token) return;
      setPlaying({ pid: p.id, si });
      await tts().speak(renderText([p.sentences[si]!]), { rate });
    }
    if (playToken.current === token) setPlaying(null);
  }

  function stopAudio() {
    playToken.current++;
    setPlaying(null);
    void tts().stop();
  }

  // ---- navegação ---------------------------------------------------------

  const lookup = (pid: string, lemma: string) => touched.get(touchKey(pid, lemma)) ?? 0;

  async function step(next: StoryState) {
    setBusy(true);
    stopAudio();
    setSelected(null);
    await game.finishScene(chapter, current, lookup);
    setStory(next);
    await game.saveStory(next);
    setBusy(false);
  }

  async function finish() {
    setBusy(true);
    stopAudio();
    setSelected(null);
    await game.finishScene(chapter, current, lookup);
    await game.completeChapter(chapter, story);
    setFinished(true);
    setBusy(false);
  }

  if (finished) return <ChapterEnd chapter={chapter} stats={stats} onExit={onExit} onMission={onMission} />;

  // ---- render ------------------------------------------------------------

  function renderSentence(sceneId: string, pid: string, s: Sentence, si: number) {
    const isPlaying = playing?.pid === pid && playing.si === si;
    return (
      <span key={si} className={isPlaying ? 'rounded bg-sky-100' : ''}>
        {s.tokens.map((t, ti) => {
          const space = t.ws ? ' ' : '';
          if (t.k !== 'w' || !t.l) {
            return <span key={ti}>{t.s}{space}</span>;
          }
          const k = occKey(pid, si, ti);
          const lemma = t.l;
          const cls = [
            selected?.key === k ? 'bg-amber-200' : '',
            firstOccurrences.has(k) ? 'underline decoration-dotted decoration-amber-500 underline-offset-4' : '',
          ].join(' ');
          return (
            <span key={ti}>
              <Word
                text={t.s}
                className={cls}
                onTap={() => tap(sceneId, pid, si, ti, lemma, t.s)}
                onHoldStart={(x, y) => holdStart(sceneId, pid, lemma, x, y)}
                onHoldEnd={() => setHolding(null)}
              />
              {space}
            </span>
          );
        })}
      </span>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-stone-200 bg-[#faf7f2]/95 px-4 py-3 backdrop-blur">
        <button className="text-stone-500" onClick={() => { stopAudio(); onExit(); }} aria-label="Voltar">←</button>
        <div className="flex-1">
          <div className="text-xs uppercase tracking-wide text-stone-400">{chapter.cefr} · Kapitel {chapter.index + 1}</div>
          <h1 className="font-serif text-lg font-semibold">{chapter.title}</h1>
        </div>
        <button
          className={`rounded-full border px-3 py-1 text-xs ${game.settings.slow ? 'border-sky-400 bg-sky-50 text-sky-700' : 'border-stone-300 text-stone-500'}`}
          onClick={() => void game.updateSettings({ slow: !game.settings.slow })}
        >
          {game.settings.slow ? '🐢 0,75×' : '🔊 1×'}
        </button>
      </header>

      <main className="reader mx-auto w-full max-w-xl flex-1 px-5 pb-64 pt-4">
        {story.history.map((sceneId) => {
          const scene = chapter.scenes.find((s) => s.id === sceneId)!;
          return (
            <section key={sceneId} className="mb-8">
              {scene.paragraphs.map((p) => (
                <div key={p.id} className="group mb-4 flex gap-2">
                  <button
                    className="mt-1 h-7 w-7 shrink-0 rounded-full text-sm text-stone-400 hover:bg-stone-200"
                    onClick={() => (playing?.pid === p.id ? stopAudio() : void play(p))}
                    aria-label="Ouvir parágrafo"
                  >
                    {playing?.pid === p.id ? '■' : '▶'}
                  </button>
                  <p className="font-serif text-[1.3rem] leading-relaxed text-stone-800">
                    {p.sentences.map((s, si) => renderSentence(scene.id, p.id, s, si))}
                  </p>
                </div>
              ))}
            </section>
          );
        })}

        <div ref={bottomRef} className="mt-6 flex flex-col gap-3">
          {current.choices.length > 0 && current.choices.map((c) => (
            <button
              key={c.id}
              disabled={busy}
              className="rounded-xl border border-amber-300 bg-white px-4 py-3 text-left font-serif text-lg shadow-sm active:bg-amber-50"
              onClick={() => void step(choose(chapter, story, c.id))}
            >
              {renderText(c.text)}
            </button>
          ))}
          {current.choices.length === 0 && !story.done && (
            <button disabled={busy} className="self-end rounded-full bg-stone-800 px-6 py-3 text-white" onClick={() => void step(advance(chapter, story))}>
              Weiter →
            </button>
          )}
          {story.done && (
            <button disabled={busy} className="self-end rounded-full bg-amber-600 px-6 py-3 text-white" onClick={() => void finish()}>
              Ende ✓
            </button>
          )}
        </div>
      </main>

      {selected && (
        <HintPanel
          selection={selected}
          onClose={() => setSelected(null)}
          onSpeak={(text) => void tts().speak(text, { rate })}
        />
      )}

      {holding && (
        <div
          className="pointer-events-none fixed z-30 -translate-x-1/2 rounded-lg bg-stone-900 px-3 py-2 text-base text-white shadow-lg"
          style={{ left: holding.x, top: Math.max(8, holding.y - 64) }}
        >
          {holding.text}
        </div>
      )}
    </div>
  );
}
