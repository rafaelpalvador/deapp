import { useMemo, useState } from 'react';
import {
  lemmaExamples, nextReviewDays, reviewQueue, type ReviewGrade, type Sentence,
} from '../engine';
import { tts } from '../voice/tts';
import { useGame } from './game';
import { plain } from './HintPanel';
import { IconBack, IconCheck, IconSpeaker } from './Icons';

const ARTICLE = { m: 'der', f: 'die', n: 'das' } as const;
const SESSION = 20;

const GRADES: { grade: ReviewGrade; label: string; cls: string }[] = [
  { grade: 0, label: 'Esqueci', cls: 'border-rose-200 bg-rose-50 text-rose-800' },
  { grade: 1, label: 'Difícil', cls: 'border-sun/50 bg-sun-50 text-amber-800' },
  { grade: 2, label: 'Lembrei', cls: 'border-brand/30 bg-brand-50 text-brand' },
  { grade: 3, label: 'Fácil', cls: 'border-brand bg-brand text-white' },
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

  async function grade(g: ReviewGrade) {
    if (!lemma) return;
    await game.applyEvents([{ lemma, event: { type: 'review', grade: g, ctx: `review/${new Date().toISOString().slice(0, 10)}` } }]);
    setDone((d) => [...d, g]);
    setShown(false);
    setI((x) => x + 1);
  }

  const headword = entry?.pos === 'noun' && entry.gender ? `${ARTICLE[entry.gender]} ${entry.lemma}` : lemma;
  const speak = (text: string) => void tts().speak(text, { rate: 0.9 });

  return (
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={() => { void tts().stop(); onBack(); }} aria-label="Voltar"><IconBack size={22} /></button>
        <div className="min-w-0 flex-1">
          <div className="eyebrow">Revisão</div>
          <h1 className="font-serif text-lg font-semibold leading-tight">Flashcards</h1>
        </div>
        {queue.length > 0 && <span className="chip tabular-nums text-muted">{Math.min(i + 1, queue.length)}/{queue.length}</span>}
      </header>

      {queue.length > 0 && (
        <div className="mx-4 mt-3 h-1.5 overflow-hidden rounded-full bg-line/70 sm:mx-6">
          <div className="h-full bg-brand transition-all" style={{ width: `${(i / queue.length) * 100}%` }} />
        </div>
      )}

      <main className="pad-bottom flex flex-1 flex-col px-4 pt-5 sm:px-6">
        {!lemma ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand"><IconCheck size={28} /></div>
            <h2 className="font-serif text-2xl font-semibold">{queue.length ? 'Revisão feita!' : 'Nada para revisar agora'}</h2>
            <p className="max-w-sm text-muted">
              {queue.length
                ? `${done.filter((g) => g >= 2).length} de ${done.length} lembradas. Cada palavra volta quando a memória dela estiver para cair.`
                : 'As palavras voltam aqui quando a lembrança delas cai (curva do esquecimento) ou quando deram trabalho na leitura.'}
            </p>
            <button className="btn-primary mt-2" onClick={onBack}>Voltar ao início</button>
          </div>
        ) : (
          <>
            <section className="card flex flex-col gap-4 p-5">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="font-serif text-3xl font-semibold">{headword}</div>
                  {entry?.pos && <div className="mt-0.5 text-xs text-faint">{POS[entry.pos] ?? ''}</div>}
                </div>
                <button className="icon-btn bg-brand-50 text-brand" onClick={() => speak(entry?.pos === 'chunk' ? lemma : headword!)} aria-label="Ouvir"><IconSpeaker /></button>
              </div>

              {examples[0] && <Example s={examples[0]} lemma={lemma} onSpeak={speak} />}

              {shown && (
                <div className="sheet-in flex flex-col gap-3 border-t border-line pt-4">
                  <div className="flex items-start gap-3">
                    {entry?.hints?.visual && <div className="text-4xl leading-none">{entry.hints.visual}</div>}
                    <div className="min-w-0 flex-1">
                      {entry?.hints?.mono && <p className="font-serif text-lg leading-snug">{plain(entry.hints.mono)}</p>}
                      {entry?.hints?.native && <p className="mt-1 text-muted">{entry.hints.native}</p>}
                    </div>
                  </div>
                  {examples.slice(1).map((s, k) => <Example key={k} s={s} lemma={lemma} onSpeak={speak} small />)}
                </div>
              )}
            </section>

            <div className="mt-auto pt-6">
              {!shown ? (
                <>
                  <p className="mb-3 text-center text-sm text-muted">Lembra o que significa? Pense e depois confira.</p>
                  <button className="btn-primary w-full" onClick={() => setShown(true)}>Mostrar resposta</button>
                </>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {GRADES.map((g) => (
                    <button key={g.grade} className={`flex min-h-14 flex-col items-center justify-center rounded-2xl border text-sm font-medium ${g.cls}`} onClick={() => void grade(g.grade)}>
                      {g.label}
                      {mem && <span className="text-[11px] font-normal opacity-70">{interval(nextReviewDays(mem, g.grade, now))}</span>}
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
    <button className="flex items-start gap-2 text-left" onClick={() => onSpeak(text)}>
      <IconSpeaker size={16} className="mt-1.5 shrink-0 text-faint" />
      <span className={`font-serif leading-relaxed text-ink/90 ${small ? 'text-base' : 'text-lg'}`}>
        {s.tokens.map((t, i) => (
          <span key={i}>
            <span className={t.l === lemma ? 'rounded bg-sun/30 px-0.5 font-semibold text-ink' : ''}>{t.s}</span>
            {t.ws ? ' ' : ''}
          </span>
        ))}
      </span>
    </button>
  );
}
