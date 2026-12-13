import { useEffect, useMemo, useRef, useState } from 'react';
import {
  advance, CEFR, choose, classifyParagraph, renderText, sentenceXRay, startChapter,
  type Chapter, type HintLevel, type Paragraph, type Sentence, type StoryState, type XRayRole,
} from '../engine';
import { sceneArtUrl } from '../art/scene';
import { tts } from '../voice/tts';
import { ChapterEnd, type SessionStats } from './ChapterEnd';
import { useGame } from './game';
import { HintPanel, type Selection } from './HintPanel';
import { Word } from './Word';
import { IconBack, IconCheck, IconChevron, IconMoon, IconNext, IconPlay, IconSlow, IconSparkle, IconSpeaker, IconSun } from './Icons';
import { resolveTheme } from './theme';

interface Props {
  chapter: Chapter;
  onExit(): void;
  onMission(): void;
}

const occKey = (pid: string, si: number, ti: number) => `${pid}:${si}:${ti}`;
const touchKey = (pid: string, lemma: string) => `${pid}|${lemma}`;

const XRAY_CLASS: Record<Exclude<XRayRole, null>, string> = {
  'noun-m': 'xray-m',
  'noun-f': 'xray-f',
  'noun-n': 'xray-n',
  verb: 'xray-verb',
  'verb-sep': 'xray-sep',
};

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
  /** Nível atual do painel por ocorrência (toque 1 → 2 → 3). */
  const [occLevel, setOccLevel] = useState(new Map<string, 1 | 2 | 3>());
  const [selected, setSelected] = useState<(Selection & { sceneId: string; pid: string }) | null>(null);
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
  const readProgress = Math.min(1, story.history.length / Math.max(1, chapter.scenes.length));
  const xray = !!game.settings.xray;

  useEffect(() => () => {
    playToken.current++;
    void tts().stop();
  }, []);

  // Pré-carrega o áudio das primeiras frases da cena atual para resposta instantânea.
  useEffect(() => {
    const firstTexts = current.paragraphs.flatMap((p) => p.sentences.map((s) => renderText([s]))).slice(0, 4);
    tts().preload?.(firstTexts, 'f');
  }, [current]);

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
    if (exited.has(sceneId)) void game.applyHint(lemma, level, `${chapter.id}/${pid}`);
  }

  function tap(sceneId: string, pid: string, si: number, ti: number, lemma: string, surface: string) {
    const k = occKey(pid, si, ti);
    const prev = occLevel.get(k);
    const level: 1 | 2 | 3 = prev ? Math.min(3, prev + 1) as 2 | 3 : 1;
    setOccLevel(new Map(occLevel).set(k, level));
    setSelected({ key: k, lemma, surface, level, sceneId, pid });
    registerHint(sceneId, pid, lemma, level);
  }

  function revealSelected(level: 2 | 3) {
    if (!selected) return;
    setOccLevel(new Map(occLevel).set(selected.key, level));
    setSelected({ ...selected, level });
    registerHint(selected.sceneId, selected.pid, selected.lemma, level);
  }

  function holdStart(sceneId: string, pid: string, lemma: string, x: number, y: number) {
    const native = game.pack.lexicon[lemma]?.hints?.native ?? '—';
    setHolding({ text: native, x, y });
    registerHint(sceneId, pid, lemma, 3);
  }

  // ---- áudio -------------------------------------------------------------

  /** Toca orações em sequência com pré-carregamento da próxima frase (sem lag entre falas). */
  async function playSeq(items: { pid: string; si: number; text: string }[], whole: boolean) {
    const token = ++playToken.current;
    await tts().stop();
    setPlayingAll(whole);
    for (let i = 0; i < items.length; i++) {
      const it = items[i]!;
      if (playToken.current !== token) return;
      const upcoming = items[i + 1];
      if (upcoming) tts().preload?.([upcoming.text], 'f');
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
  const play = (p: Paragraph) => playSeq(sentencesOf(p), false);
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
    const roles = xray ? sentenceXRay(game.pack, s) : null;
    return (
      <span
        key={si}
        id={`s-${pid}-${si}`}
        className={isPlaying ? 'rounded-md bg-brand-50/95 px-0.5 transition-colors duration-200' : 'transition-colors duration-200'}
      >
        {s.tokens.map((t, ti) => {
          const space = t.ws ? ' ' : '';
          if (t.k !== 'w' || !t.l) {
            return <span key={ti}>{t.s}{space}</span>;
          }
          const k = occKey(pid, si, ti);
          const lemma = t.l;
          const role = roles?.[ti] ?? null;
          const cls = [
            selected?.key === k ? 'rounded bg-sun/25 px-0.5 text-ink' : 'hover:bg-paper-deep/70',
            !xray && firstOccurrences.has(k) ? 'underline decoration-dotted decoration-sun/80 decoration-[1.5px] underline-offset-[5px]' : '',
            role ? XRAY_CLASS[role] : '',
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

  const isOled = resolveTheme(game.settings.theme ?? 'system') === 'oled';

  return (
    <div className="screen page-in">
      <header className="topbar">
        <button className="icon-btn" onClick={() => { stopAudio(); onExit(); }} aria-label="Voltar"><IconBack size={21} /></button>
        <div className="min-w-0 flex-1">
          <div className="eyebrow">{chapter.cefr} · Kapitel {String(chapter.index + 1).padStart(2, '0')}</div>
          <h1 className="truncate font-serif text-[1.05rem] font-semibold leading-tight text-ink">{chapter.title}</h1>
        </div>
        <button
          className={`chip px-2.5 ${xray ? 'border-masc/40 bg-masc-50 text-masc' : 'text-muted'}`}
          onClick={() => void game.updateSettings({ xray: !xray })}
          aria-pressed={xray}
          aria-label="Modo Raio-X gramatical"
          title="Raio-X: destaca der/die/das e verbos"
        >
          <IconSparkle size={14} />
          <span className="hidden sm:inline">Raio-X</span>
        </button>
        <button
          className="icon-btn h-9 w-9"
          onClick={() => void game.updateSettings({ theme: isOled ? 'light' : 'oled' })}
          aria-label={isOled ? 'Mudar para modo Papel (claro)' : 'Ativar modo noturno OLED'}
          title={isOled ? 'Modo Papel' : 'Modo noturno OLED'}
        >
          {isOled ? <IconSun size={17} /> : <IconMoon size={17} />}
        </button>
        <button
          className={`chip px-2.5 ${game.settings.slow ? 'border-brand/40 bg-brand-50 text-brand' : 'text-muted'}`}
          onClick={() => void game.updateSettings({ slow: !game.settings.slow })}
          aria-label="Velocidade da narração"
        >
          {game.settings.slow ? <IconSlow size={14} /> : <IconSpeaker size={14} />}
          <span className="tabular-nums">{game.settings.slow ? '0,75×' : '1×'}</span>
        </button>
        <div className="pointer-events-none absolute inset-x-0 -bottom-px h-[2px] bg-transparent">
          <div className="h-full bg-brand transition-[width] duration-500 ease-out" style={{ width: `${readProgress * 100}%` }} />
        </div>
      </header>

      {xray && (
        <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 border-b border-line bg-card/85 px-4 py-1.5 text-[11px] font-medium">
          <span className="text-masc">● der (m)</span>
          <span className="text-crimson">● die (f)</span>
          <span className="text-brand">● das (n)</span>
          <span className="xray-sep text-ink">verbo separável</span>
        </div>
      )}

      <main className={`reader w-full flex-1 px-5 pt-7 sm:px-9 ${selected ? 'pb-72' : 'pb-[calc(var(--sab)+7.5rem)]'}`}>
        {/* Abertura editorial do capítulo */}
        <div className="mb-8 border-b border-line pb-5 text-center">
          <div className="eyebrow text-brand">Kapitel {String(chapter.index + 1).padStart(2, '0')} · {chapter.cefr}</div>
          <h2 className="display-title mt-1.5 text-[1.85rem] leading-[1.15] sm:text-[2.1rem]">{chapter.title}</h2>
          <div className="bauhaus-rule mx-auto mt-3.5 max-w-20"><span /><span /><span /><span /></div>
        </div>

        {story.history.map((sceneId, idx) => {
          const scene = chapter.scenes.find((s) => s.id === sceneId)!;
          const art = sceneArtUrl(scene);
          return (
            <section key={sceneId} className={idx > 0 ? 'mt-9 border-t border-line/70 pt-8' : 'mb-7'}>
              {art && (
                <figure className="mb-7 overflow-hidden rounded-2xl ring-1 ring-ink/8 shadow-[0_12px_30px_-18px_rgba(24,22,20,0.4)]">
                  <img src={art} alt="" className="scene-art aspect-[2/1] w-full bg-paper-deep object-cover" />
                </figure>
              )}
              {scene.paragraphs.map((p) => {
                const on = !playingAll && playing?.pid === p.id;
                const kind = classifyParagraph(renderText(p.sentences));
                const boxCls = kind === 'sign' ? 'diegetic-sign' : kind === 'message' ? 'diegetic-message' : '';
                return (
                  <div key={p.id} className={`group mb-5 flex items-start gap-2.5 sm:gap-3.5 ${boxCls}`}>
                    <button
                      className={`mt-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-all duration-150 ${
                        on
                          ? 'bg-brand text-[#fcfbf7] shadow-xs'
                          : 'text-faint hover:bg-paper-deep/80 hover:text-ink'
                      }`}
                      onClick={() => (on ? stopAudio() : void play(p))}
                      aria-label={on ? 'Parar' : 'Ouvir parágrafo'}
                    >
                      {on ? <span className="h-2 w-2 rounded-[2px] bg-[#fcfbf7]" /> : <IconPlay size={12} className="ml-0.5" />}
                    </button>
                    <p className={`editorial-prose min-w-0 flex-1 leading-[1.82] text-ink ${
                      kind === 'sign' ? 'font-sans text-[1.08rem] font-semibold tracking-tight' : 'text-[1.26rem] sm:text-[1.36rem]'
                    }`}>
                      {p.sentences.map((s, si) => renderSentence(scene.id, p.id, s, si))}
                    </p>
                  </div>
                );
              })}
            </section>
          );
        })}

        <div ref={bottomRef} className="mt-7 mb-6 flex flex-col gap-2.5 sm:pl-10">
          {current.choices.length > 0 && (
            <div className="eyebrow mb-0.5">Sua escolha</div>
          )}
          {current.choices.length > 0 && current.choices.map((c) => (
            <button
              key={c.id}
              disabled={busy}
              className="card-interactive group flex items-center gap-3.5 border-l-[3px] border-l-sun px-4 py-3.5 text-left font-serif text-[1.08rem] leading-snug text-ink"
              onClick={() => void step(choose(chapter, story, c.id))}
            >
              <span className="min-w-0 flex-1">{renderText(c.text)}</span>
              <IconChevron size={17} className="shrink-0 text-sun transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>
          ))}
          {current.choices.length === 0 && !story.done && (
            <button disabled={busy} className="btn-primary self-end px-6" onClick={() => void step(advance(chapter, story))}>
              Weiter <IconNext size={17} />
            </button>
          )}
          {story.done && (
            <button disabled={busy} className="btn-ochre self-end px-6" onClick={() => void finish()}>
              Ende <IconCheck size={17} />
            </button>
          )}
        </div>
      </main>

      {!selected && (
        <div
          className="pointer-events-none fixed inset-x-0 z-10 flex justify-center"
          style={{ bottom: 'calc(var(--sab) + 1rem)' }}
        >
          <button
            className={`pointer-events-auto inline-flex min-h-11 items-center gap-2.5 rounded-full px-5 text-xs font-semibold tracking-[0.02em] transition-all duration-150 active:scale-95 ${
              playingAll ? 'bg-brand text-[#fcfbf7] shadow-lg' : 'audio-pill'
            }`}
            onClick={() => (playingAll ? stopAudio() : void playAll())}
          >
            {playingAll ? (
              <><span className="h-2.5 w-2.5 rounded-[2px] bg-[#fcfbf7]" /> Parar narração</>
            ) : (
              <><IconPlay size={12} /> Ouvir cena</>
            )}
          </button>
        </div>
      )}

      {selected && (
        <HintPanel
          selection={selected}
          onClose={() => setSelected(null)}
          onSpeak={(text) => void tts().speak(text, { rate })}
          onReveal={revealSelected}
        />
      )}

      {holding && (
        <div
          className="pointer-events-none fixed z-30 -translate-x-1/2 rounded-xl bg-ink px-3.5 py-2 text-sm font-medium text-paper shadow-xl ring-1 ring-white/10"
          style={{ left: holding.x, top: Math.max(8, holding.y - 64) }}
        >
          {holding.text}
        </div>
      )}
    </div>
  );
}
