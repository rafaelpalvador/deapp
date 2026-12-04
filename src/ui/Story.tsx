import { useMemo } from 'react';
import { chapterMastery, type Cefr, type Chapter } from '../engine';
import { Cover } from './Cover';
import { useGame } from './game';
import { IconCheck, IconChevron, IconLock, IconMic } from './Icons';

interface Props {
  onOpen(ch: Chapter): void;
  onMission(ch: Chapter): void;
}

/** Arcos da história (SPEC §13, §16–18). */
export const ARCS: Partial<Record<Cefr, string>> = {
  A1: 'Fünf Tage in Leipzig',
  A2: 'Drei Monate in Leipzig',
  B1: 'Ein Jahr in Leipzig',
  B2: 'Zu Hause in Leipzig',
};

/** Aba História: capítulos com capa ilustrada e o quanto você domina de cada um. */
export function Story({ onOpen, onMission }: Props) {
  const game = useGame();
  const chapters = game.pack.chapters;
  const levels = [...new Set(chapters.map((c) => c.cefr))];
  const currentId = game.progress.current?.chapterId;
  const next = chapters.find((c) => c.id === currentId) ?? chapters.find((c) => game.isUnlocked(c) && !game.isCompleted(c));
  const doneCount = chapters.filter((c) => game.isCompleted(c)).length;

  return (
    <div className="screen pad-tabs">
      <header className="px-5 pb-1" style={{ paddingTop: 'calc(var(--sat) + 1.25rem)' }}>
        <h1 className="font-serif text-[1.9rem] font-semibold leading-tight">História</h1>
        <p className="text-sm text-muted">{doneCount} de {chapters.length} capítulos lidos</p>
      </header>

      <div className="flex flex-col gap-4 px-4 pt-3 sm:px-5">
        {next && (
          <button onClick={() => onOpen(next)} className="relative overflow-hidden rounded-3xl text-left text-white shadow-lg shadow-ink/10">
            <Cover chapter={next} className="aspect-[2/1] w-full" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/30 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">
                {currentId === next.id ? 'Continuar' : 'Próximo'} · {next.cefr} · Kapitel {next.index + 1}
              </div>
              <div className="font-serif text-2xl font-semibold leading-tight">{next.title}</div>
            </div>
          </button>
        )}

        {levels.map((lvl) => {
          const list = chapters.filter((c) => c.cefr === lvl);
          const done = list.filter((c) => game.isCompleted(c)).length;
          return (
            <section key={lvl} className="mt-2">
              <div className="mb-2 flex items-baseline gap-2 px-1">
                <span className="rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-bold text-paper">{lvl}</span>
                <span className="min-w-0 flex-1 truncate font-serif text-lg font-semibold">{ARCS[lvl] ?? ''}</span>
                <span className="text-xs tabular-nums text-faint">{done}/{list.length}</span>
              </div>
              <ol className="grid gap-2 sm:grid-cols-2">
                {list.map((ch) => <ChapterRow key={ch.id} ch={ch} onOpen={onOpen} onMission={onMission} />)}
              </ol>
            </section>
          );
        })}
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
  const m = useMemo(() => chapterMastery(ch, game.memories, Date.now()), [ch, game.memories]);
  const share = m.total ? m.known / m.total : 0;

  return (
    <li className={`flex items-stretch overflow-hidden rounded-2xl border ${unlocked ? 'border-line bg-card' : 'border-dashed border-line bg-transparent'}`}>
      <button disabled={!unlocked} onClick={() => onOpen(ch)} className="flex min-w-0 flex-1 items-center gap-3 p-2.5 text-left">
        <div className="relative shrink-0">
          <Cover chapter={ch} dim={!unlocked} className="h-12 w-20 rounded-lg" />
          {(done || !unlocked) && (
            <span className={`absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-card ${done ? 'bg-brand text-white' : 'bg-line text-faint'}`}>
              {done ? <IconCheck size={12} /> : <IconLock size={11} />}
            </span>
          )}
        </div>
        <span className="min-w-0 flex-1">
          <span className={`block truncate font-serif text-[1.02rem] font-medium leading-snug ${unlocked ? '' : 'text-faint'}`}>
            <span className="text-faint">{ch.index + 1} · </span>{ch.title}
          </span>
          <span className="block truncate text-xs text-faint">
            {done
              ? `${Math.round(share * 100)}% das ${m.total} palavras entendidas`
              : inProgress ? `em andamento · ${m.total} palavras novas` : `${m.total} palavras novas`}
          </span>
          {done && (
            <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-line/70">
              <span className="block h-full rounded-full bg-emerald-600" style={{ width: `${share * 100}%` }} />
            </span>
          )}
        </span>
        {unlocked && !done && <IconChevron size={18} className="shrink-0 text-faint" />}
      </button>
      {mission && (
        <button
          onClick={() => onMission(ch)}
          className={`flex w-14 shrink-0 flex-col items-center justify-center gap-0.5 border-l text-[10px] font-medium ${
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
