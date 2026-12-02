import { stateCounts, type Cefr, type Chapter } from '../engine';
import { useGame } from './game';
import { IconCards, IconChevron, IconCheck, IconLock, IconMic, IconSettings, Logo } from './Icons';
import { useReviewCount } from './Review';

interface Props {
  onOpen(ch: Chapter): void;
  onMission(ch: Chapter): void;
  onStats(): void;
  onSettings(): void;
  onReview(): void;
}

/** Arcos da história (SPEC §13, §16–18). */
const ARCS: Partial<Record<Cefr, string>> = {
  A1: 'Fünf Tage in Leipzig',
  A2: 'Drei Monate in Leipzig',
  B1: 'Ein Jahr in Leipzig',
  B2: 'Zwei Jahre in Leipzig',
};

export function Home({ onOpen, onMission, onStats, onSettings, onReview }: Props) {
  const game = useGame();
  const dueCards = useReviewCount();
  const counts = stateCounts(game.memories.values(), Date.now());
  const met = game.memories.size;
  const chapters = game.pack.chapters;

  // capítulo para "Continuar": o que está em andamento, senão o primeiro liberado e não concluído
  const currentId = game.progress.current?.chapterId;
  const next = chapters.find((c) => c.id === currentId)
    ?? chapters.find((c) => game.isUnlocked(c) && !game.isCompleted(c));
  const pendingMission = chapters.find((c) => game.isCompleted(c) && c.voice_mission && !game.isMissionDone(c));
  const doneCount = chapters.filter((c) => game.isCompleted(c)).length;

  const levels = [...new Set(chapters.map((c) => c.cefr))];

  return (
    <div className="screen pad-bottom">
      <header className="flex items-center gap-3 px-5 pb-2" style={{ paddingTop: 'calc(var(--sat) + 1.25rem)' }}>
        <Logo size={40} />
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-2xl font-semibold leading-tight">Wortweg</h1>
          <p className="truncate text-sm text-muted">Deutsch lesen, Deutsch sprechen</p>
        </div>
        <button className="icon-btn" onClick={onSettings} aria-label="Ajustes"><IconSettings size={22} /></button>
      </header>

      <div className="flex flex-col gap-4 px-4 pt-3 sm:px-5">
        {next && (
          <button onClick={() => onOpen(next)} className="group relative overflow-hidden rounded-3xl bg-brand p-5 text-left text-white shadow-lg shadow-brand/20">
            <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full bg-card/5" />
            <div className="absolute -bottom-14 right-10 h-32 w-32 rounded-full bg-sun/20" />
            <div className="relative">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
                {currentId === next.id ? 'Continuar' : 'Próximo capítulo'} · {next.cefr} · Kapitel {next.index + 1}
              </div>
              <div className="mt-1 font-serif text-[1.7rem] font-semibold leading-tight">{next.title}</div>
              <div className="mt-1 text-sm text-white/70">{next.new_lemmas.length} palavras novas</div>
              <span className="mt-4 inline-flex min-h-10 items-center gap-1 rounded-full bg-card px-4 text-sm font-semibold text-brand">
                {currentId === next.id ? 'Continuar leitura' : 'Começar'} <IconChevron size={16} />
              </span>
            </div>
          </button>
        )}

        {pendingMission && (
          <button onClick={() => onMission(pendingMission)} className="card flex items-center gap-3 border-sun/50 bg-sun-50 p-4 text-left">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sun text-white"><IconMic size={20} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Missão pendente</span>
              <span className="block truncate text-sm text-muted">
                Conversar com {game.pack.npcs[pendingMission.voice_mission!.npc]?.name} · {pendingMission.title}
              </span>
            </span>
            <IconChevron className="text-faint" />
          </button>
        )}

        {met > 0 && (
          <button onClick={onReview} className="card flex items-center gap-3 p-4 text-left">
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">
              <IconCards size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Revisar palavras</span>
              <span className="block truncate text-sm text-muted">
                {dueCards ? `${dueCards} ${dueCards === 1 ? 'cartão' : 'cartões'} para hoje` : 'Tudo em dia; volte mais tarde'}
              </span>
            </span>
            {dueCards > 0 && <span className="rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold tabular-nums text-white">{dueCards}</span>}
            <IconChevron className="text-faint" />
          </button>
        )}

        <button className="card p-4 text-left" onClick={onStats}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-medium text-muted">Palavras encontradas</span>
            <span className="text-sm text-faint">{doneCount}/{chapters.length} capítulos</span>
          </div>
          <div className="mt-1 text-3xl font-semibold tabular-nums">{met}</div>
          <StateBar counts={counts} total={met} />
        </button>

        {levels.map((lvl) => (
          <section key={lvl} className="mt-2">
            <div className="mb-2 flex items-baseline gap-2 px-1">
              <span className="rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-bold text-paper">{lvl}</span>
              <span className="font-serif text-lg font-semibold">{ARCS[lvl] ?? ''}</span>
            </div>
            <ol className="grid gap-2 sm:grid-cols-2">
              {chapters.filter((c) => c.cefr === lvl).map((ch) => (
                <ChapterRow key={ch.id} ch={ch} onOpen={onOpen} onMission={onMission} />
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}

function ChapterRow({ ch, onOpen, onMission }: { ch: Chapter; onOpen(ch: Chapter): void; onMission(ch: Chapter): void }) {
  const game = useGame();
  const unlocked = game.isUnlocked(ch);
  const done = game.isCompleted(ch);
  const inProgress = game.progress.current?.chapterId === ch.id;
  const mission = done && ch.voice_mission;
  const missionDone = mission && game.isMissionDone(ch);

  return (
    <li className={`flex items-stretch overflow-hidden rounded-2xl border ${unlocked ? 'border-line bg-card' : 'border-dashed border-line bg-transparent'}`}>
      <button disabled={!unlocked} onClick={() => onOpen(ch)} className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
            done ? 'bg-brand-50 text-brand' : unlocked ? 'bg-ink text-paper' : 'bg-line/60 text-faint'
          }`}
        >
          {done ? <IconCheck size={17} /> : unlocked ? ch.index + 1 : <IconLock size={15} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate font-serif text-[1.05rem] font-medium ${unlocked ? '' : 'text-faint'}`}>{ch.title}</span>
          <span className="block text-xs text-faint">
            Kapitel {ch.index + 1} · {ch.new_lemmas.length} palavras{inProgress ? ' · em andamento' : ''}
          </span>
        </span>
      </button>
      {mission && (
        <button
          onClick={() => onMission(ch)}
          className={`flex w-16 shrink-0 flex-col items-center justify-center gap-0.5 border-l text-[10px] font-medium ${
            missionDone ? 'border-line text-brand' : 'border-sun/40 bg-sun-50 text-amber-700'
          }`}
          aria-label="Missão de conversa"
        >
          {missionDone ? <IconCheck size={18} /> : <IconMic size={18} />}
          {missionDone ? 'feita' : 'missão'}
        </button>
      )}
    </li>
  );
}

export const STATE_STYLE = {
  unknown: { label: 'Desconhecidas', color: 'bg-stone-200' },
  // progressão = escala sequencial de um tom (claro → escuro)
  seen: { label: 'Vistas', color: 'bg-emerald-200' },
  deduced: { label: 'Deduzidas', color: 'bg-emerald-400' },
  spoken: { label: 'Faladas', color: 'bg-emerald-600' },
  mastered: { label: 'Dominadas', color: 'bg-emerald-800' },
} as const;

export function StateBar({ counts, total }: { counts: Record<keyof typeof STATE_STYLE, number>; total: number }) {
  const keys = ['mastered', 'spoken', 'deduced', 'seen'] as const;
  return (
    <div className="mt-3">
      <div className="flex h-2 overflow-hidden rounded-full bg-line/70">
        {total > 0 && keys.map((k) => (
          <div key={k} className={STATE_STYLE[k].color} style={{ width: `${(counts[k] / total) * 100}%` }} />
        ))}
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted sm:grid-cols-4">
        {keys.map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`inline-block h-2 w-2 rounded-full ${STATE_STYLE[k].color}`} />
            {STATE_STYLE[k].label}
            <span className="ml-auto tabular-nums text-ink sm:ml-0">{counts[k]}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
