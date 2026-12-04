import { useEffect, useMemo, useRef, useState } from 'react';
import {
  advance, CEFR, choose, renderText, startChapter,
  type Chapter, type HintLevel, type Paragraph, type Sentence, type StoryState,
} from '../engine';
import { sceneArtUrl } from '../art/scene';
import { tts } from '../voice/tts';
import { ChapterEnd, type SessionStats } from './ChapterEnd';
import { useGame } from './game';
import { HintPanel, type Selection } from './HintPanel';
import { Word } from './Word';
import { IconBack, IconCheck, IconChevron, IconNext, IconPlay, IconSlow, IconSpeaker } from './Icons';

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
  const [playingAll, setPlayingAll] = useState(false);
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

  /** Toca orações em sequência, destacando e acompanhando a que está sendo lida. */
  async function playSeq(items: { pid: string; si: number; text: string }[], whole: boolean) {
    const token = ++playToken.current;
    await tts().stop();
    setPlayingAll(whole);
    for (const it of items) {
      if (playToken.current !== token) return;
      setPlaying({ pid: it.pid, si: it.si });
      document.getElementById(`s-${it.pid}-${it.si}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await tts().speak(it.text, { rate });
    }
    if (playToken.current === token) {
      setPlaying(null);
      setPlayingAll(false);
    }
  }

  const sentencesOf = (p: Paragraph) => p.sentences.map((s, si) => ({ pid: p.id, si, text: renderText([s]) }));

  /** Uma linha (parágrafo). */
  const play = (p: Paragraph) => playSeq(sentencesOf(p), false);

  /** O texto todo da cena atual, sem precisar tocar em cada parágrafo. */
  const playAll = () => playSeq(current.paragraphs.flatMap(sentencesOf), true);

  function stopAudio() {
    playToken.current++;
    setPlaying(null);
    setPlayingAll(false);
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
      <span key={si} id={`s-${pid}-${si}`} className={isPlaying ? 'rounded bg-brand-50 transition-colors' : 'transition-colors'}>
        {s.tokens.map((t, ti) => {
          const space = t.ws ? ' ' : '';
          if (t.k !== 'w' || !t.l) {
            return <span key={ti}>{t.s}{space}</span>;
          }
          const k = occKey(pid, si, ti);
          const lemma = t.l;
          const cls = [
            selected?.key === k ? 'rounded bg-sun/30' : '',
            firstOccurrences.has(k) ? 'underline decoration-dotted decoration-sun decoration-2 underline-offset-[5px]' : '',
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
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => { stopAudio(); onExit(); }} aria-label="Voltar"><IconBack size={22} /></button>
        <div className="min-w-0 flex-1">
          <div className="eyebrow">{chapter.cefr} · Kapitel {chapter.index + 1}</div>
          <h1 className="truncate font-serif text-lg font-semibold leading-tight">{chapter.title}</h1>
        </div>
        <button
          className={`chip ${game.settings.slow ? 'border-brand/40 bg-brand-50 text-brand' : 'text-muted'}`}
          onClick={() => void game.updateSettings({ slow: !game.settings.slow })}
          aria-label="Velocidade da narração"
        >
          {game.settings.slow ? <IconSlow size={16} /> : <IconSpeaker size={16} />}
          {game.settings.slow ? '0,75×' : '1×'}
        </button>
      </header>

      <main className={`reader w-full flex-1 px-4 pt-5 sm:px-8 ${selected ? 'pb-72' : 'pb-[calc(var(--sab)+6rem)]'}`}>
        {story.history.map((sceneId) => {
          const scene = chapter.scenes.find((s) => s.id === sceneId)!;
          return (
            <section key={sceneId} className="mb-6">
              {(() => {
                const art = sceneArtUrl(scene);
                return art ? (
                  <img
                    src={art}
                    alt=""
                    className="mb-6 aspect-[2/1] w-full rounded-2xl bg-line/40 object-cover shadow-[0_1px_0_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(31,27,22,0.35)]"
                  />
                ) : null;
              })()}
              {scene.paragraphs.map((p) => {
                const on = !playingAll && playing?.pid === p.id;
                return (
                  <div key={p.id} className="mb-5 flex gap-2.5">
                    <button
                      className={`mt-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${on ? 'bg-brand text-white' : 'bg-line/50 text-muted hover:bg-line'}`}
                      onClick={() => (on ? stopAudio() : void play(p))}
                      aria-label={on ? 'Parar' : 'Ouvir parágrafo'}
                    >
                      {on ? <span className="h-2.5 w-2.5 rounded-[2px] bg-card" /> : <IconPlay size={14} className="ml-0.5" />}
                    </button>
                    <p className="min-w-0 flex-1 font-serif text-[1.28rem] leading-[1.75] text-ink sm:text-[1.4rem]">
                      {p.sentences.map((s, si) => renderSentence(scene.id, p.id, s, si))}
                    </p>
                  </div>
                );
              })}
            </section>
          );
        })}

        <div ref={bottomRef} className="mt-4 flex flex-col gap-2.5 pl-0 sm:pl-10">
          {current.choices.length > 0 && current.choices.map((c) => (
            <button
              key={c.id}
              disabled={busy}
              className="card flex items-center gap-3 border-sun/50 px-4 py-3.5 text-left font-serif text-lg active:bg-sun-50"
              onClick={() => void step(choose(chapter, story, c.id))}
            >
              <span className="min-w-0 flex-1">{renderText(c.text)}</span>
              <IconChevron className="shrink-0 text-sun" />
            </button>
          ))}
          {current.choices.length === 0 && !story.done && (
            <button disabled={busy} className="btn-primary self-end px-6" onClick={() => void step(advance(chapter, story))}>
              Weiter <IconNext size={18} />
            </button>
          )}
          {story.done && (
            <button disabled={busy} className="btn self-end bg-sun px-6 text-ink" onClick={() => void finish()}>
              Ende <IconCheck size={18} />
            </button>
          )}
        </div>
      </main>

      {!selected && (
        <div className="pointer-events-none sticky z-10 flex justify-center" style={{ bottom: 'calc(var(--sab) + 1rem)' }}>
          <button
            className={`pointer-events-auto btn shadow-lg ${playingAll ? 'bg-ink text-white' : 'bg-brand text-white shadow-brand/25'}`}
            onClick={() => (playingAll ? stopAudio() : void playAll())}
          >
            {playingAll ? <><span className="h-2.5 w-2.5 rounded-[2px] bg-white" /> Parar</> : <><IconPlay size={14} /> Ouvir tudo</>}
          </button>
        </div>
      )}

      {selected && (
        <HintPanel
          selection={selected}
          onClose={() => setSelected(null)}
          onSpeak={(text) => void tts().speak(text, { rate })}
        />
      )}

      {holding && (
        <div
          className="pointer-events-none fixed z-30 -translate-x-1/2 rounded-xl bg-ink px-3 py-2 text-base text-white shadow-lg"
          style={{ left: holding.x, top: Math.max(8, holding.y - 64) }}
        >
          {holding.text}
        </div>
      )}
    </div>
  );
}
