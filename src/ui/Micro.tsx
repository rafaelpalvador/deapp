import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CEFR, grammarBefore, knownAfter, missionNames, pickMicroScene, recycleQueue, renderText,
  type Chapter, type HintLevel, type ItemMemory, type Paragraph, type RecycleItem, type Scene,
} from '../engine';
import { aiReady } from '../ai/config';
import { generateMicro } from '../ai/micro';
import { tts } from '../voice/tts';
import { useGame } from './game';
import { IconNext, IconPlay } from './Icons';
import { HintPanel, type Selection } from './HintPanel';
import { TokenText } from './TokenText';

/** A fila precisa de pelo menos isto para oferecer a microcena (SPEC §10). */
export const MICRO_MIN_QUEUE = 5;
/** Não oferecer de novo antes disto (ms). */
export const MICRO_COOLDOWN = 12 * 60 * 60 * 1000;

/** Fila de reciclagem restrita ao que o jogador já pode ler. */
export function microQueue(memories: Iterable<ItemMemory>, known: Set<string>): RecycleItem[] {
  return recycleQueue(memories, Date.now()).filter((q) => known.has(q.id));
}

interface Props {
  /** Capítulo que vem depois da microcena. */
  next: Chapter;
  onDone(): void;
}

/** Microcena opcional de reciclagem antes do próximo capítulo. */
export function Micro({ next, onDone }: Props) {
  const game = useGame();
  const prev = game.pack.chapters[next.index - 1]!;
  const known = useMemo(() => knownAfter(game.pack, prev.index, game.profile), [game.pack, prev, game.profile]);
  const queue = useMemo(() => microQueue(game.memories.values(), known), [game.memories, known]);
  const [phase, setPhase] = useState<'offer' | 'loading' | 'read'>('offer');
  const [paragraphs, setParagraphs] = useState<Paragraph[]>([]);
  const [source, setSource] = useState<'ai' | 'pre' | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [holding, setHolding] = useState<{ text: string; x: number; y: number } | null>(null);
  const touched = useRef(new Map<string, HintLevel>());
  const occ = useRef(new Map<string, 1 | 2>());
  const abort = useRef<AbortController | null>(null);
  const rate = CEFR[next.cefr].ttsRate * (game.settings.slow ? 0.75 : 1);
  const [playingAll, setPlayingAll] = useState(false);
  const playToken = useRef(0);

  async function playAll() {
    const token = ++playToken.current;
    setPlayingAll(true);
    for (const p of paragraphs) {
      if (playToken.current !== token) return;
      await tts().speak(renderText(p.sentences), { rate });
    }
    if (playToken.current === token) setPlayingAll(false);
  }

  function stopAll() {
    playToken.current++;
    setPlayingAll(false);
    void tts().stop();
  }
  const queueSet = new Set(queue.map((q) => q.id));

  useEffect(() => () => { abort.current?.abort(); void tts().stop(); }, []);

  const available = game.pack.micro.filter((m) => m.after >= 0 && m.after <= prev.index);

  async function read() {
    setPhase('loading');
    let paras: Paragraph[] | null = null;
    if (aiReady(game.ai)) {
      abort.current = new AbortController();
      const ctx = { known, grammar: grammarBefore(game.pack, prev.index + 1), maxWords: null, newWordBudget: 0, names: missionNames(game.pack) };
      try {
        const g = await generateMicro(game.ai, game.pack, game.lexicon, ctx, queue.slice(0, 6).map((q) => q.id), abort.current.signal);
        if (g) { paras = g.paragraphs; setSource('ai'); }
      } catch {
        // abortado: segue com a pré-escrita
      }
    }
    if (!paras) {
      const m = pickMicroScene(queue, available, 1) ?? available[available.length - 1];
      if (!m) { await finish(false); return; }
      paras = m.paragraphs;
      setSource('pre');
    }
    setParagraphs(paras);
    setPhase('read');
  }

  async function finish(readIt: boolean) {
    void tts().stop();
    await game.updateSettings({ microLast: Date.now() });
    if (readIt && paragraphs.length) {
      const scene: Scene = { id: 'micro', paragraphs, choices: [] };
      const level = (pid: string, lemma: string) => touched.current.get(`${pid}|${lemma}`) ?? 0;
      await game.finishScene({ ...prev, id: `${prev.id}/micro` }, scene, level);
    }
    onDone();
  }

  function tap(pid: string, key: string, lemma: string, surface: string) {
    const level: 1 | 2 = occ.current.has(key) ? 2 : 1;
    occ.current.set(key, level);
    setSelected({ key, lemma, surface, level });
    hint(pid, lemma, level);
  }

  function hint(pid: string, lemma: string, level: HintLevel) {
    const k = `${pid}|${lemma}`;
    if (level > (touched.current.get(k) ?? 0)) touched.current.set(k, level);
    game.logHint(prev, lemma, level, `${prev.id}/micro/${pid}`);
  }

  if (phase === 'offer') {
    return (
      <div
        className="screen page-in gap-5 px-5 sm:px-6"
        style={{ paddingTop: 'calc(var(--sat) + 2.75rem)', paddingBottom: 'calc(var(--sab) + 1.75rem)' }}
      >
        <div className="border-b border-line pb-4">
          <div className="eyebrow text-sun-ink">Antes do Kapitel {String(next.index + 1).padStart(2, '0')}</div>
          <h1 className="display-title mt-1.5 text-[1.9rem] leading-tight">Uma cena rápida?</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {queue.length} palavras estão pedindo reforço. Uma microcena de 1 minuto com elas ajuda a fixar antes de seguir a história.
          </p>
        </div>

        <ul className="flex flex-wrap gap-2">
          {queue.slice(0, 8).map((q) => (
            <li key={q.id} className="rounded-lg border border-sun/35 bg-sun-50 px-3 py-1 font-serif text-[1rem] text-ink">
              {q.id}
            </li>
          ))}
        </ul>

        <div className="mt-auto grid grid-cols-2 gap-3 pt-4">
          <button className="btn-ghost" onClick={() => void finish(false)}>Pular</button>
          <button className="btn-primary" onClick={() => void read()}>Ler (1 min)</button>
        </div>
      </div>
    );
  }

  if (phase === 'loading') {
    return (
      <div className="flex min-h-dvh items-center justify-center text-muted">
        <span className="thinking-dots font-serif text-3xl">···</span>
      </div>
    );
  }

  return (
    <div className="screen page-in">
      <header className="topbar">
        <div className="min-w-0 flex-1 px-2">
          <div className="eyebrow">Reciclagem rápida{source === 'ai' ? ' · gerada' : ''}</div>
          <h1 className="font-serif text-[1.05rem] font-semibold leading-tight text-ink">Microcena</h1>
        </div>
      </header>
      <main className={`reader w-full flex-1 px-5 pt-7 sm:px-9 ${selected ? 'pb-72' : 'pb-[calc(var(--sab)+7.5rem)]'}`}>
        {paragraphs.map((p) => (
          <div key={p.id} className="mb-5 flex items-start gap-2.5 sm:gap-3.5">
            <button
              className="mt-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-paper-deep/80 hover:text-ink"
              onClick={() => void tts().speak(renderText(p.sentences), { rate })}
              aria-label="Ouvir parágrafo"
            >
              <IconPlay size={12} className="ml-0.5" />
            </button>
            <p className="editorial-prose min-w-0 flex-1 text-[1.26rem] leading-[1.82] text-ink sm:text-[1.36rem]">
              <TokenText
                sentences={p.sentences}
                prefix={p.id}
                selectedKey={selected?.key}
                underline={(lemma) => queueSet.has(lemma)}
                onTap={(key, lemma, surface) => tap(p.id, key, lemma, surface)}
                onHoldStart={(lemma, x, y) => {
                  setHolding({ text: game.pack.lexicon[lemma]?.hints?.native ?? '—', x, y });
                  hint(p.id, lemma, 3);
                }}
                onHoldEnd={() => setHolding(null)}
              />
            </p>
          </div>
        ))}
        <button className="btn-primary mt-6 mb-6 w-full" onClick={() => void finish(true)}>
          Seguir para o Kapitel {String(next.index + 1).padStart(2, '0')} <IconNext size={17} />
        </button>
      </main>
      {!selected && (
        <div
          className="pointer-events-none fixed inset-x-0 z-10 flex justify-center"
          style={{ bottom: 'calc(var(--sab) + 1rem)' }}
        >
          <button
            className={`pointer-events-auto inline-flex min-h-11 items-center gap-2.5 rounded-full px-5 text-xs font-semibold tracking-[0.02em] shadow-[0_10px_28px_-8px_rgba(24,22,20,0.45)] transition-all duration-150 active:scale-95 ${
              playingAll ? 'bg-brand text-[#fcfbf7]' : 'bg-ink text-paper hover:bg-ink/92'
            }`}
            onClick={() => (playingAll ? stopAll() : void playAll())}
          >
            {playingAll ? <><span className="h-2.5 w-2.5 rounded-[2px] bg-[#fcfbf7]" /> Parar narração</> : <><IconPlay size={12} /> Ouvir cena</>}
          </button>
        </div>
      )}
      {selected && <HintPanel selection={selected} onClose={() => setSelected(null)} onSpeak={(t) => void tts().speak(t, { rate })} />}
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
