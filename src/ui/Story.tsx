import { useMemo } from 'react';
import { chapterMastery, type Cefr, type Chapter } from '../engine';
import { Cover } from './Cover';
import { useGame } from './game';
import { IconCheck, IconChevron, IconLock, IconMic, IconNext } from './Icons';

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

const BAND: Partial<Record<Cefr, string>> = {
  A1: 'Band I',
  A2: 'Band II',
  B1: 'Band III',
  B2: 'Band IV',
};

/** Aba História: volumes da narrativa em Leipzig com índice editorial e domínio por capítulo. */
export function Story({ onOpen, onMission }: Props) {
  const game = useGame();
  const chapters = game.pack.chapters;
  const levels = [...new Set(chapters.map((c) => c.cefr))];
  const currentId = game.progress.current?.chapterId;
  const next = chapters.find((c) => c.id === currentId) ?? chapters.find((c) => game.isUnlocked(c) && !game.isCompleted(c));
  const doneCount = chapters.filter((c) => game.isCompleted(c)).length;

  return (
    <div className="screen pad-tabs page-in">
      <header className="masthead">
        <div className="flex items-end justify-between gap-4 border-b border-line pb-4">
          <div>
            <div className="eyebrow">Leipzig · Edição completa</div>
            <h1 className="display-title mt-1 text-[2rem] leading-[1.1]">História</h1>
          </div>
          <div className="text-right">
            <div className="font-serif text-lg font-semibold tabular-nums text-ink">
              {doneCount}<span className="text-faint">/{chapters.length}</span>
            </div>
            <div className="text-[11px] text-muted">capítulos lidos</div>
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-6 px-4 pt-2 sm:px-6">
        {next && (
          <button
            onClick={() => onOpen(next)}
            className="group relative overflow-hidden rounded-2xl border border-ink/10 bg-ink text-left text-[#fcfbf7] shadow-[0_14px_34px_-16px_rgba(24,22,20,0.45)] transition-transform duration-200 active:scale-[0.99]"
          >
            <Cover chapter={next} className="aspect-[1.95/1] w-full transition-transform duration-500 group-hover:scale-[1.02]" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#12100e]/95 via-[#12100e]/55 via-55% to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 sm:p-5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#f4f0e8]/85">
                  {currentId === next.id ? 'Em andamento' : 'Próximo'} · {next.cefr} · Kapitel {String(next.index + 1).padStart(2, '0')}
                </div>
                <div className="mt-1 truncate font-serif text-[1.6rem] font-semibold leading-tight tracking-[-0.02em]">
                  {next.title}
                </div>
              </div>
              <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#fcfbf7] px-3.5 text-xs font-semibold text-ink shadow-sm transition-transform duration-150 group-hover:translate-x-0.5">
                {currentId === next.id ? 'Retomar' : 'Ler'} <IconNext size={14} />
              </span>
            </div>
          </button>
        )}

        {levels.map((lvl) => {
          const list = chapters.filter((c) => c.cefr === lvl);
          const done = list.filter((c) => game.isCompleted(c)).length;
          const pct = list.length ? (done / list.length) * 100 : 0;
          return (
            <section key={lvl} className="pt-1">
              <div className="mb-3 px-0.5">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <span className="rounded-md bg-ink px-1.5 py-0.5 text-[10px] font-bold tracking-[0.1em] text-paper">
                      {lvl}
                    </span>
                    <span className="eyebrow shrink-0">{BAND[lvl] ?? ''}</span>
                  </div>
                  <span className="text-xs font-medium tabular-nums text-muted">{done}/{list.length}</span>
                </div>
                <h2 className="mt-1 font-serif text-[1.2rem] font-semibold italic tracking-[-0.015em] text-ink">
                  {ARCS[lvl] ?? ''}
                </h2>
                <div className="mt-2 h-[2px] overflow-hidden rounded-full bg-line">
                  <div className="h-full bg-brand transition-all duration-500" style={{ width: `${pct}%` }} />
                </div>
              </div>

              <ol className="panel divide-y divide-line/80">
                {list.map((ch) => (
                  <ChapterRow key={ch.id} ch={ch} onOpen={onOpen} onMission={onMission} />
                ))}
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
  const num = String(ch.index + 1).padStart(2, '0');

  return (
    <li className={`flex items-stretch transition-colors ${unlocked ? 'bg-card hover:bg-paper/45' : 'bg-paper/40'}`}>
      <button
        disabled={!unlocked}
        onClick={() => onOpen(ch)}
        className="flex min-w-0 flex-1 items-center gap-3.5 px-3.5 py-3 text-left"
      >
        <div className="relative shrink-0 overflow-hidden rounded-lg ring-1 ring-ink/8">
          <Cover chapter={ch} dim={!unlocked} className="h-12 w-20" />
        </div>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="text-[11px] font-semibold tabular-nums text-faint">{num}</span>
            <span className={`truncate font-serif text-[1.02rem] font-medium leading-snug ${unlocked ? 'text-ink' : 'text-faint'}`}>
              {ch.title}
            </span>
            {done && <IconCheck size={14} strokeWidth={2.2} className="shrink-0 text-brand" />}
            {!unlocked && <IconLock size={12} className="shrink-0 text-faint/80" />}
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">
            {done
              ? `${Math.round(share * 100)}% de ${m.total} palavras dominadas`
              : inProgress ? `Em andamento · ${m.total} palavras novas` : `${m.total} palavras novas`}
          </span>
          {done && (
            <span className="mt-1.5 block h-1 max-w-44 overflow-hidden rounded-full bg-paper-deep">
              <span className="block h-full rounded-full bg-brand" style={{ width: `${share * 100}%` }} />
            </span>
          )}
        </span>
        {unlocked && !done && <IconChevron size={17} className="shrink-0 text-faint" />}
      </button>

      {mission && (
        <button
          onClick={() => onMission(ch)}
          className={`flex w-16 shrink-0 flex-col items-center justify-center gap-0.5 border-l border-line/80 text-[10px] font-semibold tracking-[0.02em] transition-colors ${
            missionDone
              ? 'bg-brand-50/40 text-brand hover:bg-brand-50'
              : 'bg-sun-50/75 text-sun-ink hover:bg-sun-50'
          }`}
          aria-label="Missão de conversa"
        >
          {missionDone ? <IconCheck size={16} /> : <IconMic size={16} />}
          {missionDone ? 'Feita' : 'Conversa'}
        </button>
      )}
    </li>
  );
}
