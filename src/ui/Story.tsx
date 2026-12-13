import { useMemo } from 'react';
import { chapterMastery, type Cefr, type Chapter } from '../engine';
import { Cover } from './Cover';
import { useGame } from './game';
import { IconCheck, IconChevron, IconLock, IconMic, IconNext, IconUser } from './Icons';

interface Props {
  onOpen(ch: Chapter): void;
  onMission(ch: Chapter): void;
  onCharacters(): void;
}

/** Arcos da história (SPEC §13, §16–18). */
export const ARCS: Partial<Record<Cefr, string>> = {
  A1: 'Fünf Tage in Leipzig',
  A2: 'Drei Monate in Leipzig',
  B1: 'Ein Jahr in Leipzig',
  B2: 'Zu Hause in Leipzig',
};

const LINE: Partial<Record<Cefr, { code: string; badge: string; rail: string; node: string }>> = {
  A1: { code: 'S1', badge: 'bg-brand text-[#fcfbf7]', rail: 'bg-brand', node: 'border-brand bg-brand text-[#fcfbf7]' },
  A2: { code: 'S2', badge: 'bg-masc text-[#fcfbf7]', rail: 'bg-masc', node: 'border-masc bg-masc text-[#fcfbf7]' },
  B1: { code: 'S3', badge: 'bg-sun text-[#181614]', rail: 'bg-sun', node: 'border-sun bg-sun text-[#181614]' },
  B2: { code: 'S4', badge: 'bg-crimson text-[#fcfbf7]', rail: 'bg-crimson', node: 'border-crimson bg-crimson text-[#fcfbf7]' },
};

/** Aba História: linhas S-Bahn de Leipzig conectando os capítulos como estações. */
export function Story({ onOpen, onMission, onCharacters }: Props) {
  const game = useGame();
  const chapters = game.pack.chapters;
  const levels = [...new Set(chapters.map((c) => c.cefr))];
  const currentId = game.progress.current?.chapterId;
  const next = chapters.find((c) => c.id === currentId) ?? chapters.find((c) => game.isUnlocked(c) && !game.isCompleted(c));
  const doneCount = chapters.filter((c) => game.isCompleted(c)).length;

  return (
    <div className="screen pad-tabs page-in">
      <header className="masthead">
        <div className="flex items-end justify-between gap-3 pb-4">
          <div>
            <div className="eyebrow">S-Bahn Leipzig · Rota narrativa</div>
            <h1 className="display-title mt-1 text-[2rem] leading-[1.1]">História</h1>
          </div>
          <div className="flex items-center gap-2.5">
            <button onClick={onCharacters} className="chip">
              <IconUser size={14} /> Personagens
            </button>
            <div className="text-right">
              <div className="font-serif text-base font-semibold leading-none tabular-nums text-ink">
                {doneCount}<span className="text-faint">/{chapters.length}</span>
              </div>
              <div className="mt-0.5 text-[10.5px] text-muted">estações</div>
            </div>
          </div>
        </div>
        <div className="bauhaus-rule" aria-hidden="true"><span /><span /><span /><span /></div>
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
                  {LINE[next.cefr]?.code ?? next.cefr} · {currentId === next.id ? 'Em andamento' : 'Próxima estação'} · Kapitel {String(next.index + 1).padStart(2, '0')}
                </div>
                <div className="mt-1 truncate font-serif text-[1.6rem] font-semibold leading-tight tracking-[-0.02em]">
                  {next.title}
                </div>
              </div>
              <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#fcfbf7] px-3.5 text-xs font-semibold text-[#181614] shadow-sm transition-transform duration-150 group-hover:translate-x-0.5">
                {currentId === next.id ? 'Retomar' : 'Ler'} <IconNext size={14} />
              </span>
            </div>
          </button>
        )}

        {levels.map((lvl) => {
          const list = chapters.filter((c) => c.cefr === lvl);
          const done = list.filter((c) => game.isCompleted(c)).length;
          const pct = list.length ? (done / list.length) * 100 : 0;
          const line = LINE[lvl] ?? LINE.A1!;
          return (
            <section key={lvl} className="pt-1">
              <div className="mb-3 px-0.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-[0.06em] ${line.badge}`}>
                      {line.code}
                    </span>
                    <span className="rounded-md border border-line-strong px-1.5 py-0.5 text-[10px] font-bold tracking-[0.1em] text-ink-soft">
                      {lvl}
                    </span>
                    <h2 className="truncate font-serif text-[1.15rem] font-semibold italic tracking-[-0.015em] text-ink">
                      {ARCS[lvl] ?? ''}
                    </h2>
                  </div>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-muted">{done}/{list.length}</span>
                </div>
                <div className="mt-2 h-[2px] overflow-hidden rounded-full bg-line">
                  <div className={`h-full ${line.rail} transition-all duration-500`} style={{ width: `${pct}%` }} />
                </div>
              </div>

              {/* Trilho S-Bahn com estações */}
              <ol className="panel divide-y divide-line/80">
                {list.map((ch, idx) => (
                  <StationRow
                    key={ch.id}
                    ch={ch}
                    line={line}
                    first={idx === 0}
                    last={idx === list.length - 1}
                    onOpen={onOpen}
                    onMission={onMission}
                  />
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function StationRow({
  ch, line, first, last, onOpen, onMission,
}: {
  ch: Chapter;
  line: { code: string; badge: string; rail: string; node: string };
  first: boolean;
  last: boolean;
  onOpen(ch: Chapter): void;
  onMission(ch: Chapter): void;
}) {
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
    <li className={`relative flex items-stretch transition-colors ${unlocked ? 'bg-card hover:bg-paper/45' : 'bg-paper/40'}`}>
      <button
        disabled={!unlocked}
        onClick={() => onOpen(ch)}
        className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left"
      >
        {/* Nó da estação S-Bahn */}
        <div className="relative flex w-5 shrink-0 self-stretch items-center justify-center">
          {!first && <span className={`absolute top-0 bottom-1/2 w-[2px] ${done || unlocked ? line.rail : 'bg-line'}`} />}
          {!last && <span className={`absolute top-1/2 bottom-0 w-[2px] ${done ? line.rail : 'bg-line'}`} />}
          <span
            className={`relative z-10 flex h-4 w-4 items-center justify-center rounded-full border-2 ${
              done
                ? line.node
                : unlocked
                  ? 'border-sun bg-card ring-2 ring-sun/25'
                  : 'border-line-strong bg-paper'
            }`}
          >
            {done && <IconCheck size={10} strokeWidth={3} />}
          </span>
        </div>

        <div className="relative shrink-0 overflow-hidden rounded-lg ring-1 ring-ink/8">
          <Cover chapter={ch} dim={!unlocked} className="h-11 w-18" />
        </div>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold tabular-nums text-faint">{num}</span>
            <span className={`truncate font-serif text-[1rem] font-medium leading-snug ${unlocked ? 'text-ink' : 'text-faint'}`}>
              {ch.title}
            </span>
            {!unlocked && <IconLock size={11} className="shrink-0 text-faint/80" />}
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">
            {done
              ? `${Math.round(share * 100)}% de ${m.total} palavras dominadas`
              : inProgress ? `Em andamento · ${m.total} palavras novas` : `${m.total} palavras novas`}
          </span>
          {done && (
            <span className="mt-1.5 block h-1 max-w-40 overflow-hidden rounded-full bg-paper-deep">
              <span className={`block h-full rounded-full ${line.rail}`} style={{ width: `${share * 100}%` }} />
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
