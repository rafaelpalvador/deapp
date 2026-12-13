import { useEffect, useMemo, useState } from 'react';
import {
  buildGenderBlitz, buildListeningBlitz, buildSentenceBlitz,
  type GenderQuestion, type ListeningQuestion, type SentenceQuestion,
} from '../engine';
import { tts } from '../voice/tts';
import { useGame } from './game';
import { IconBack, IconCheck, IconFlame, IconNext, IconRepeat, IconSlow, IconSpeaker } from './Icons';
import { useProgression } from './useProgression';

export type BlitzMode = 'gender' | 'sentence' | 'listening';

const ARTICLE = { m: 'der', f: 'die', n: 'das' } as const;
const GENDER_BTN: { g: 'm' | 'f' | 'n'; label: string; sub: string; cls: string }[] = [
  { g: 'm', label: 'der', sub: 'maskulin', cls: 'border-masc/40 bg-masc-50 text-masc hover:border-masc' },
  { g: 'f', label: 'die', sub: 'feminin', cls: 'border-crimson/40 bg-crimson-50 text-crimson hover:border-crimson' },
  { g: 'n', label: 'das', sub: 'neutrum', cls: 'border-brand/40 bg-brand-50 text-brand hover:border-brand' },
];

function haptic(ms = 12) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // indisponível
  }
}

/** Mini-treinos ativos de 60 segundos: Der/Die/Das Blitz, Satzbau e Hör-Blitz. */
export function Blitz({ mode, onBack }: { mode: BlitzMode; onBack(): void }) {
  const game = useGame();
  const [seed, setSeed] = useState(() => Date.now());
  const upTo = useMemo(() => {
    const ids = new Set([...(game.progress.completed ?? []), game.progress.current?.chapterId]);
    return Math.max(0, ...game.pack.chapters.filter((c) => ids.has(c.id)).map((c) => c.index));
  }, [game.progress, game.pack]);

  useEffect(() => () => { void tts().stop(); }, []);

  if (mode === 'gender') return <GenderBlitz key={seed} upTo={upTo} seed={seed} onRestart={() => setSeed(Date.now())} onBack={onBack} />;
  if (mode === 'sentence') return <SentenceBlitz key={seed} upTo={upTo} seed={seed} onRestart={() => setSeed(Date.now())} onBack={onBack} />;
  return <ListeningBlitz key={seed} upTo={upTo} seed={seed} onRestart={() => setSeed(Date.now())} onBack={onBack} />;
}

// ---------------------------------------------------------------------------
// 1. Der · Die · Das Blitz

function GenderBlitz({ upTo, seed, onRestart, onBack }: { upTo: number; seed: number; onRestart(): void; onBack(): void }) {
  const game = useGame();
  const questions = useMemo<GenderQuestion[]>(
    () => buildGenderBlitz(game.pack, game.memories, upTo, seed, 10),
    [game.pack, game.memories, upTo, seed],
  );
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<'m' | 'f' | 'n' | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);

  const q = questions[idx];
  const nextQ = questions[idx + 1];

  useEffect(() => {
    if (nextQ) tts().preload?.([`${ARTICLE[nextQ.gender]} ${nextQ.lemma}`], 'f');
  }, [nextQ]);

  async function choose(g: 'm' | 'f' | 'n') {
    if (!q || picked) return;
    setPicked(g);
    const ok = g === q.gender;
    if (ok) {
      haptic(14);
      setScore((s) => s + 1);
      setCombo((c) => {
        const n = c + 1;
        setBestCombo((b) => Math.max(b, n));
        return n;
      });
    } else {
      haptic(35);
      setCombo(0);
    }
    void tts().speak(`${ARTICLE[q.gender]} ${q.lemma}`, { rate: 0.95 });
    // Alimenta a memória SRS real com o acerto/erro
    void game.applyEvents([{ lemma: q.lemma, event: { type: ok ? 'spoken_ok' : 'spoken_fail', ctx: 'blitz/gender' } }]);
  }

  function advance() {
    void tts().stop();
    setPicked(null);
    setIdx((i) => i + 1);
  }

  return (
    <div className="screen page-in">
      <BlitzHeader
        eyebrow="Blitz-Training · Gênero"
        title="Der · Die · Das"
        idx={idx}
        total={questions.length}
        combo={combo}
        onBack={() => { void tts().stop(); onBack(); }}
      />
      <main className="pad-bottom flex flex-1 flex-col px-4 pt-6 sm:px-6">
        {!q ? (
          <BlitzSummary score={score} total={questions.length} bestCombo={bestCombo} onRestart={onRestart} onBack={onBack} />
        ) : (
          <>
            <section className="card flex min-h-[16rem] flex-col items-center justify-center gap-3 p-6 text-center">
              {q.visual && <div className="text-4xl leading-none">{q.visual}</div>}
              <div className="font-serif text-[2.25rem] font-semibold leading-tight tracking-[-0.025em] text-ink">
                {picked && (
                  <span className={`mr-2 font-normal ${q.gender === 'm' ? 'text-masc' : q.gender === 'f' ? 'text-crimson' : 'text-brand'}`}>
                    {ARTICLE[q.gender]}
                  </span>
                )}
                {q.lemma}
              </div>
              {q.native && <div className="text-sm text-muted">{q.native}</div>}
              {picked && (
                <div className="sheet-in mt-2 flex flex-col items-center gap-1.5 border-t border-line pt-3">
                  <div className={`text-xs font-semibold uppercase tracking-[0.12em] ${picked === q.gender ? 'text-brand' : 'text-crimson'}`}>
                    {picked === q.gender ? 'Richtig!' : `Correto: ${ARTICLE[q.gender]} ${q.lemma}`}
                  </div>
                  {q.plural && <div className="text-xs text-muted">Plural: die {q.plural}</div>}
                  {q.example && <p className="editorial-prose mt-1 max-w-md text-sm text-ink-soft">{q.example}</p>}
                </div>
              )}
            </section>

            <div className="mt-auto pt-6">
              {!picked ? (
                <div className="grid grid-cols-3 gap-2.5">
                  {GENDER_BTN.map((b) => (
                    <button
                      key={b.g}
                      onClick={() => void choose(b.g)}
                      className={`flex min-h-20 flex-col items-center justify-center rounded-2xl border-2 transition-all duration-150 active:scale-[0.96] ${b.cls}`}
                    >
                      <span className="font-serif text-2xl font-semibold">{b.label}</span>
                      <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] opacity-75">{b.sub}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <button className="btn-primary w-full" onClick={advance}>
                  {idx + 1 < questions.length ? 'Próxima palavra' : 'Ver resultado'} <IconNext size={16} />
                </button>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Satzbau (Ordem das palavras)

function SentenceBlitz({ upTo, seed, onRestart, onBack }: { upTo: number; seed: number; onRestart(): void; onBack(): void }) {
  const game = useGame();
  const questions = useMemo<SentenceQuestion[]>(
    () => buildSentenceBlitz(game.pack, upTo, seed, 6),
    [game.pack, upTo, seed],
  );
  const [idx, setIdx] = useState(0);
  const [chosen, setChosen] = useState<number[]>([]);
  const [checked, setChecked] = useState<'ok' | 'wrong' | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);

  const q = questions[idx];

  function toggleTile(i: number) {
    if (checked) return;
    setChosen((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]));
  }

  function check() {
    if (!q || checked) return;
    const built = chosen.map((i) => q.shuffled[i]!).join(' ');
    const target = q.words.join(' ');
    const ok = built.toLowerCase() === target.toLowerCase();
    setChecked(ok ? 'ok' : 'wrong');
    if (ok) {
      haptic(14);
      setScore((s) => s + 1);
      setCombo((c) => {
        const n = c + 1;
        setBestCombo((b) => Math.max(b, n));
        return n;
      });
    } else {
      haptic(35);
      setCombo(0);
    }
    void tts().speak(q.text, { rate: 0.92 });
  }

  function next() {
    void tts().stop();
    setChosen([]);
    setChecked(null);
    setIdx((i) => i + 1);
  }

  return (
    <div className="screen page-in">
      <BlitzHeader
        eyebrow="Blitz-Training · Sintaxe"
        title="Satzbau"
        idx={idx}
        total={questions.length}
        combo={combo}
        onBack={() => { void tts().stop(); onBack(); }}
      />
      <main className="pad-bottom flex flex-1 flex-col px-4 pt-6 sm:px-6">
        {!q ? (
          <BlitzSummary score={score} total={questions.length} bestCombo={bestCombo} onRestart={onRestart} onBack={onBack} />
        ) : (
          <>
            <section className="card p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="eyebrow">Monte a frase · Kapitel {String(q.chapterIndex + 1).padStart(2, '0')}</span>
                <button
                  className="chip text-xs"
                  onClick={() => void tts().speak(q.text, { rate: 0.85 })}
                  aria-label="Ouvir pista"
                >
                  <IconSpeaker size={14} /> Ouvir
                </button>
              </div>

              {/* Zona de montagem */}
              <div className="mt-4 flex min-h-24 flex-wrap content-start gap-2 rounded-xl border border-dashed border-line-strong bg-paper/70 p-3.5">
                {chosen.length === 0 ? (
                  <span className="self-center text-xs text-faint">Toque nas palavras abaixo na ordem alemã correta…</span>
                ) : (
                  chosen.map((tileIdx) => (
                    <button
                      key={tileIdx}
                      onClick={() => toggleTile(tileIdx)}
                      disabled={!!checked}
                      className="rounded-xl border border-brand/35 bg-brand-50 px-3 py-1.5 font-serif text-base font-medium text-ink transition-transform active:scale-95"
                    >
                      {q.shuffled[tileIdx]}
                    </button>
                  ))
                )}
              </div>

              {/* Banco de palavras */}
              <div className="mt-4 flex flex-wrap gap-2">
                {q.shuffled.map((w, i) => {
                  const used = chosen.includes(i);
                  return (
                    <button
                      key={i}
                      disabled={used || !!checked}
                      onClick={() => toggleTile(i)}
                      className={`rounded-xl border px-3.5 py-2 font-serif text-base transition-all ${
                        used
                          ? 'border-line bg-paper-deep/50 text-transparent'
                          : 'border-line-strong bg-card text-ink hover:border-brand active:scale-95'
                      }`}
                    >
                      {w}
                    </button>
                  );
                })}
              </div>

              {checked && (
                <div className={`sheet-in mt-4 rounded-xl border p-3.5 ${checked === 'ok' ? 'border-brand/30 bg-brand-50' : 'border-crimson/30 bg-crimson-50'}`}>
                  <div className={`text-xs font-semibold uppercase tracking-[0.12em] ${checked === 'ok' ? 'text-brand' : 'text-crimson'}`}>
                    {checked === 'ok' ? 'Perfekt!' : 'Ordem do livro:'}
                  </div>
                  <p className="editorial-prose mt-1 text-base text-ink">{q.text}</p>
                </div>
              )}
            </section>

            <div className="mt-auto flex gap-2.5 pt-6">
              {!checked ? (
                <>
                  <button className="btn-ghost" disabled={chosen.length === 0} onClick={() => setChosen([])}>Limpar</button>
                  <button className="btn-primary flex-1" disabled={chosen.length !== q.shuffled.length} onClick={check}>
                    Conferir
                  </button>
                </>
              ) : (
                <button className="btn-primary w-full" onClick={next}>
                  {idx + 1 < questions.length ? 'Próxima frase' : 'Ver resultado'} <IconNext size={16} />
                </button>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Hör-Blitz (Ouvido rápido)

function ListeningBlitz({ upTo, seed, onRestart, onBack }: { upTo: number; seed: number; onRestart(): void; onBack(): void }) {
  const game = useGame();
  const questions = useMemo<ListeningQuestion[]>(
    () => buildListeningBlitz(game.pack, upTo, seed, 6),
    [game.pack, upTo, seed],
  );
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [slow, setSlow] = useState(false);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);

  const q = questions[idx];
  const nextQ = questions[idx + 1];

  useEffect(() => {
    if (!q) return;
    void tts().speak(q.text, { rate: slow ? 0.72 : 0.92 });
    if (nextQ) tts().preload?.([nextQ.text], 'f');
  }, [q, nextQ, slow]);

  function choose(i: number) {
    if (!q || picked !== null) return;
    setPicked(i);
    const ok = i === q.answerIndex;
    if (ok) {
      haptic(14);
      setScore((s) => s + 1);
      setCombo((c) => {
        const n = c + 1;
        setBestCombo((b) => Math.max(b, n));
        return n;
      });
    } else {
      haptic(35);
      setCombo(0);
    }
  }

  function next() {
    void tts().stop();
    setPicked(null);
    setIdx((i) => i + 1);
  }

  return (
    <div className="screen page-in">
      <BlitzHeader
        eyebrow="Blitz-Training · Escuta"
        title="Hör-Blitz"
        idx={idx}
        total={questions.length}
        combo={combo}
        onBack={() => { void tts().stop(); onBack(); }}
      />
      <main className="pad-bottom flex flex-1 flex-col px-4 pt-6 sm:px-6">
        {!q ? (
          <BlitzSummary score={score} total={questions.length} bestCombo={bestCombo} onRestart={onRestart} onBack={onBack} />
        ) : (
          <>
            <section className="card flex flex-col items-center gap-4 p-6 text-center">
              <div className="eyebrow">O que foi dito?</div>
              <button
                onClick={() => void tts().speak(q.text, { rate: slow ? 0.72 : 0.92 })}
                className="flex h-20 w-20 items-center justify-center rounded-2xl bg-brand text-[#fcfbf7] shadow-lg transition-transform active:scale-95"
                aria-label="Ouvir novamente"
              >
                <IconSpeaker size={30} />
              </button>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSlow((s) => !s)}
                  className={`chip ${slow ? 'border-brand/40 bg-brand-50 text-brand' : ''}`}
                >
                  <IconSlow size={14} /> {slow ? '0,75×' : '1×'}
                </button>
              </div>
            </section>

            <div className="mt-5 flex flex-col gap-2.5">
              {q.options.map((opt, i) => {
                const isRight = i === q.answerIndex;
                const isPicked = picked === i;
                const style = picked === null
                  ? 'border-line bg-card hover:border-line-strong'
                  : isRight
                    ? 'border-brand bg-brand-50'
                    : isPicked
                      ? 'border-crimson bg-crimson-50'
                      : 'border-line bg-card opacity-50';
                return (
                  <button
                    key={i}
                    disabled={picked !== null}
                    onClick={() => choose(i)}
                    className={`rounded-2xl border p-4 text-left font-serif text-[1.08rem] leading-snug text-ink transition-all ${style}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {picked !== null && (
              <div className="mt-auto pt-6">
                <button className="btn-primary w-full" onClick={next}>
                  {idx + 1 < questions.length ? 'Próxima frase' : 'Ver resultado'} <IconNext size={16} />
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------

function BlitzHeader({ eyebrow, title, idx, total, combo, onBack }: {
  eyebrow: string; title: string; idx: number; total: number; combo: number; onBack(): void;
}) {
  return (
    <header className="topbar">
      <button className="icon-btn" onClick={onBack} aria-label="Voltar"><IconBack size={21} /></button>
      <div className="min-w-0 flex-1">
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="font-serif text-[1.05rem] font-semibold leading-tight text-ink">{title}</h1>
      </div>
      {combo >= 2 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-sun-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-sun-ink">
          <IconFlame size={13} className="text-sun" /> {combo}×
        </span>
      )}
      {total > 0 && (
        <span className="text-xs font-semibold tabular-nums text-muted">
          {String(Math.min(idx + 1, total)).padStart(2, '0')}/{String(total).padStart(2, '0')}
        </span>
      )}
      {total > 0 && (
        <div className="pointer-events-none absolute inset-x-0 -bottom-px h-[2px] bg-transparent">
          <div className="h-full bg-brand transition-[width] duration-300" style={{ width: `${(idx / total) * 100}%` }} />
        </div>
      )}
    </header>
  );
}

function BlitzSummary({ score, total, bestCombo, onRestart, onBack }: {
  score: number; total: number; bestCombo: number; onRestart(): void; onBack(): void;
}) {
  const { progression } = useProgression();
  const pct = total ? Math.round((score / total) * 100) : 0;
  const earned = score * 10;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand">
        <IconCheck size={28} />
      </div>
      <div>
        <div className="eyebrow text-brand">Rodada concluída</div>
        <h2 className="display-title mt-1 text-3xl tabular-nums">{score} / {total}</h2>
        <p className="mt-1 text-sm text-muted">
          {pct}% de acerto{bestCombo >= 2 ? ` · melhor combo ${bestCombo}×` : ''}{earned > 0 ? ` · +${earned} XP` : ''}
        </p>
      </div>
      <div className="card w-full max-w-xs p-3.5 text-left">
        <div className="flex items-baseline justify-between text-xs">
          <span className="font-semibold text-ink">Stufe {progression.level} · {progression.rank.titleDe}</span>
          <span className="tabular-nums text-muted">{progression.xp} XP</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper-deep">
          <div className="h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${Math.max(4, progression.levelProgress * 100)}%` }} />
        </div>
      </div>
      <div className="mt-2 flex w-full max-w-xs flex-col gap-2.5">
        <button className="btn-primary w-full" onClick={onRestart}>
          <IconRepeat size={16} /> Nova rodada
        </button>
        <button className="btn-ghost w-full" onClick={onBack}>Voltar</button>
      </div>
    </div>
  );
}
