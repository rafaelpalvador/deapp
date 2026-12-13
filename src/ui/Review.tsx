import { useEffect, useMemo, useState } from 'react';
import {
  lemmaExamples, nextReviewDays, renderText, reviewQueue, type ReviewGrade, type Sentence,
} from '../engine';
import { tts } from '../voice/tts';
import { useGame } from './game';
import { plain } from './HintPanel';
import { IconBack, IconCheck, IconSpeaker } from './Icons';

const ARTICLE = { m: 'der', f: 'die', n: 'das' } as const;
const GENDER_TEXT = { m: 'text-masc', f: 'text-crimson', n: 'text-brand' } as const;
const SESSION = 20;

const GRADES: { grade: ReviewGrade; label: string; cls: string }[] = [
  { grade: 0, label: 'Esqueci', cls: 'border-crimson/25 bg-crimson-50 text-crimson hover:bg-crimson-50/90' },
  { grade: 1, label: 'Difícil', cls: 'border-sun/35 bg-sun-50 text-sun-ink hover:bg-sun-50/90' },
  { grade: 2, label: 'Lembrei', cls: 'border-brand/25 bg-brand-50 text-brand hover:bg-brand-100/60' },
  { grade: 3, label: 'Fácil', cls: 'border-brand bg-brand text-[#fcfbf7] hover:bg-brand-600' },
];

/** Quantos cartões há para hoje (para o início). */
export function useReviewCount(): number {
  const game = useGame();
  return useMemo(
    () => reviewQueue(game.memories.values(), Date.now(), { only: (id) => id in game.pack.lexicon }).length,
    [game.memories, game.pack],
  );
}

function interval(days: number): string {
  if (days < 1) return `${Math.max(1, Math.round(days * 24))} h`;
  if (days < 14) return `${Math.round(days)} d`;
  if (days < 60) return `${Math.round(days / 7)} sem`;
  return `${Math.round(days / 30)} m`;
}

/** Flashcards (SPEC §10.1): a palavra numa frase do livro; você tenta lembrar e se avalia. */
export function Review({ onBack }: { onBack(): void }) {
  const game = useGame();
  const [queue] = useState(() =>
    reviewQueue(game.memories.values(), Date.now(), { only: (id) => id in game.pack.lexicon, limit: SESSION }).map((q) => q.id));
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState<ReviewGrade[]>([]);

  // até onde a história já foi lida: exemplos não podem adiantar capítulos
  const upTo = useMemo(() => {
    const ids = new Set([...(game.progress.completed ?? []), game.progress.current?.chapterId]);
    return Math.max(0, ...game.pack.chapters.filter((c) => ids.has(c.id)).map((c) => c.index));
  }, [game.progress, game.pack]);

  const lemma = queue[i];
  const entry = lemma ? game.pack.lexicon[lemma] : undefined;
  const examples = useMemo(() => (lemma ? lemmaExamples(game.pack, lemma, upTo) : []), [lemma, game.pack, upTo]);
  const mem = lemma ? game.memories.get(lemma) : undefined;
  const now = Date.now();

  useEffect(() => () => { void tts().stop(); }, []);

  useEffect(() => {
    const nextLemma = queue[i + 1];
    if (!nextLemma) return;
    const ne = game.pack.lexicon[nextLemma];
    const hw = ne?.pos === 'noun' && ne.gender ? `${ARTICLE[ne.gender]} ${ne.lemma}` : nextLemma;
    const ex = lemmaExamples(game.pack, nextLemma, upTo, 1)[0];
    tts().preload?.(ex ? [hw, renderText([ex])] : [hw], 'f');
  }, [i, queue, game.pack, upTo]);

  async function grade(g: ReviewGrade) {
    if (!lemma) return;
    void tts().stop();
    await game.review(lemma, g);
    setDone((d) => [...d, g]);
    setShown(false);
    setI((x) => x + 1);
  }

  const gender = entry?.pos === 'noun' ? entry.gender : undefined;
  const headword = gender ? `${ARTICLE[gender]} ${entry!.lemma}` : lemma;
  const speak = (text: string) => void tts().speak(text, { rate: 0.9 });

  return (
    <div className="screen page-in">
      <header className="topbar">
        <button className="icon-btn" onClick={() => { void tts().stop(); onBack(); }} aria-label="Voltar"><IconBack size={21} /></button>
        <div className="min-w-0 flex-1">
          <div className="eyebrow">Revisão espaçada</div>
          <h1 className="font-serif text-[1.05rem] font-semibold leading-tight text-ink">Flashcards</h1>
        </div>
        {queue.length > 0 && (
          <span className="text-xs font-semibold tabular-nums text-muted">
            {String(Math.min(i + 1, queue.length)).padStart(2, '0')} / {String(queue.length).padStart(2, '0')}
          </span>
        )}
        {queue.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 -bottom-px h-[2px] bg-transparent">
            <div className="h-full bg-brand transition-[width] duration-300" style={{ width: `${(i / queue.length) * 100}%` }} />
          </div>
        )}
      </header>

      <main className="pad-bottom flex flex-1 flex-col px-4 pt-6 sm:px-6">
        {!lemma ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand"><IconCheck size={26} /></div>
            <h2 className="display-title mt-1 text-2xl">{queue.length ? 'Revisão concluída' : 'Nada para revisar agora'}</h2>
            <p className="max-w-sm text-sm leading-relaxed text-muted">
              {queue.length
                ? `${done.filter((g) => g >= 2).length} de ${done.length} lembradas. Cada palavra volta quando a memória dela estiver para cair.`
                : 'As palavras voltam aqui quando a lembrança delas cai (curva do esquecimento) ou quando deram trabalho na leitura.'}
            </p>
            <button className="btn-primary mt-3" onClick={onBack}>Voltar</button>
          </div>
        ) : (
          <>
            <section className="card flex min-h-[18rem] flex-col gap-5 p-6">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  {entry?.pos && <div className="eyebrow">{POS[entry.pos] ?? ''}</div>}
                  <div className="mt-1 font-serif text-[2.1rem] font-semibold leading-tight tracking-[-0.025em] text-ink">
                    {gender ? (
                      <>
                        <span className={`mr-1.5 font-normal ${GENDER_TEXT[gender]}`}>{ARTICLE[gender]}</span>
                        {entry!.lemma}
                      </>
                    ) : headword}
                  </div>
                </div>
                <button
                  className="icon-btn bg-brand-50 text-brand hover:bg-brand-100"
                  onClick={() => speak(entry?.pos === 'chunk' ? lemma : headword!)}
                  aria-label="Ouvir"
                >
                  <IconSpeaker size={19} />
                </button>
              </div>

              {examples[0] && (
                <div className="rounded-xl bg-paper/80 p-4">
                  <Example s={examples[0]} lemma={lemma} onSpeak={speak} />
                </div>
              )}

              {shown && (
                <div className="sheet-in flex flex-col gap-3.5 border-t border-line pt-4">
                  <div className="flex items-start gap-3.5">
                    {entry?.hints?.visual && (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-paper text-2xl leading-none">
                        {entry.hints.visual}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      {entry?.hints?.mono && <p className="editorial-prose text-[1.12rem] leading-snug text-ink">{plain(entry.hints.mono)}</p>}
                      {entry?.hints?.native && <p className="mt-1 text-sm font-medium text-muted">{entry.hints.native}</p>}
                    </div>
                  </div>
                  {examples.slice(1).map((s, k) => <Example key={k} s={s} lemma={lemma} onSpeak={speak} small />)}
                </div>
              )}
            </section>

            <div className="mt-auto pt-6">
              {!shown ? (
                <>
                  <p className="mb-3 text-center text-xs text-muted">Tente lembrar pelo contexto antes de virar o cartão.</p>
                  <button className="btn-primary w-full" onClick={() => setShown(true)}>Mostrar resposta</button>
                </>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {GRADES.map((g) => (
                    <button
                      key={g.grade}
                      className={`flex min-h-15 flex-col items-center justify-center rounded-xl border text-xs font-semibold transition-all duration-150 active:scale-[0.97] sm:text-sm ${g.cls}`}
                      onClick={() => void grade(g.grade)}
                    >
                      {g.label}
                      {mem && <span className="mt-0.5 text-[10.5px] font-normal tabular-nums opacity-75">{interval(nextReviewDays(mem, g.grade, now))}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

const POS: Record<string, string> = {
  noun: 'substantivo', verb: 'verbo', adj: 'adjetivo', adv: 'advérbio', pron: 'pronome', prep: 'preposição',
  conj: 'conjunção', part: 'partícula', num: 'número', interj: 'interjeição', chunk: 'expressão',
};

function Example({ s, lemma, onSpeak, small }: { s: Sentence; lemma: string; onSpeak(t: string): void; small?: boolean }) {
  const text = s.tokens.map((t) => t.s + (t.ws ? ' ' : '')).join('').trim();
  return (
    <button className="flex w-full items-start gap-2.5 text-left" onClick={() => onSpeak(text)}>
      <IconSpeaker size={15} className="mt-1.5 shrink-0 text-faint" />
      <span className={`editorial-prose leading-relaxed text-ink/90 ${small ? 'text-[0.98rem]' : 'text-[1.12rem]'}`}>
        {s.tokens.map((t, i) => (
          <span key={i}>
            <span className={t.l === lemma ? 'rounded bg-sun/25 px-0.5 font-semibold text-ink' : ''}>{t.s}</span>
            {t.ws ? ' ' : ''}
          </span>
        ))}
      </span>
    </button>
  );
}
