import { useMemo, useState } from 'react';
import { knownAfter, type Chapter } from '../engine';
import { useGame } from './game';
import { IconCards, IconCheck, IconChevron, IconMic, IconRepeat } from './Icons';
import { MICRO_MIN_QUEUE, microQueue } from './Micro';
import { useDaily } from './useDaily';

interface Props {
  onReview(): void;
  onMission(ch: Chapter): void;
  onMicro(ch: Chapter): void;
}

/** Aba Praticar: revisão, reciclagem e conversas, fora da leitura. */
export function Practice({ onReview, onMission, onMicro }: Props) {
  const game = useGame();
  const { due, next } = useDaily();
  const known = useMemo(
    () => (next && next.index > 0 ? knownAfter(game.pack, next.index - 1, game.profile) : null),
    [game.pack, next, game.profile],
  );
  const recycle = useMemo(() => (known ? microQueue(game.memories.values(), known) : []), [game.memories, known]);
  const missions = game.pack.chapters
    .filter((c) => c.voice_mission && game.isCompleted(c))
    .sort((a, b) => Number(game.isMissionDone(a)) - Number(game.isMissionDone(b)) || b.index - a.index);
  const [all, setAll] = useState(false);
  const pendingCount = missions.filter((c) => !game.isMissionDone(c)).length;
  const shown = all ? missions : missions.slice(0, pendingCount + 3);

  return (
    <div className="screen pad-tabs">
      <header className="px-5 pb-1" style={{ paddingTop: 'calc(var(--sat) + 1.25rem)' }}>
        <h1 className="font-serif text-[1.9rem] font-semibold leading-tight">Praticar</h1>
        <p className="text-sm text-muted">Lembrar e usar o que você já leu</p>
      </header>

      <div className="flex flex-col gap-3 px-4 pt-3 sm:px-5">
        <Card
          icon={<IconCards size={20} />}
          title="Revisar palavras"
          detail={due ? `${due} ${due === 1 ? 'cartão vence' : 'cartões vencem'} agora · frases do livro` : 'Tudo em dia; os cartões voltam quando a memória cair'}
          count={due}
          onClick={onReview}
          disabled={game.memories.size === 0}
        />

        {next && next.index > 0 && (
          <div className="card p-4">
            <button
              className="flex w-full items-center gap-3 text-left disabled:opacity-60"
              disabled={recycle.length < MICRO_MIN_QUEUE}
              onClick={() => onMicro(next)}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sun-50 text-amber-700"><IconRepeat size={20} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Microcena de reciclagem</span>
                <span className="block text-sm text-muted">
                  {recycle.length >= MICRO_MIN_QUEUE
                    ? `Uma cena curta com ${recycle.length} palavras que estão escapando`
                    : 'Aparece quando houver palavras escapando'}
                </span>
              </span>
              {recycle.length >= MICRO_MIN_QUEUE && <IconChevron className="text-faint" />}
            </button>
            {recycle.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {recycle.slice(0, 10).map((q) => (
                  <li key={q.id} className="rounded-full border border-sun/40 bg-sun-50 px-2.5 py-0.5 font-serif text-sm">{q.id}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <h2 className="mt-3 px-1 font-serif text-lg font-semibold">Conversas</h2>
        {missions.length === 0 ? (
          <p className="px-1 text-sm text-muted">Cada capítulo concluído libera uma conversa com um personagem.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {shown.map((ch) => {
              const ok = game.isMissionDone(ch);
              const npc = game.pack.npcs[ch.voice_mission!.npc]?.name ?? ch.voice_mission!.npc;
              return (
                <li key={ch.id}>
                  <button onClick={() => onMission(ch)} className="card flex w-full items-center gap-3 p-3 text-left">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${ok ? 'bg-brand-50 text-brand' : 'bg-sun text-white'}`}>
                      {ok ? <IconCheck size={17} /> : <IconMic size={17} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{npc}</span>
                      <span className="block truncate text-xs text-muted">Kapitel {ch.index + 1} · {ch.title}{ok ? ' · cumprida' : ''}</span>
                    </span>
                    <IconChevron className="text-faint" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {shown.length < missions.length && (
          <button className="btn-ghost self-center" onClick={() => setAll(true)}>
            Ver todas as {missions.length} conversas
          </button>
        )}
      </div>
    </div>
  );
}

function Card({ icon, title, detail, count, onClick, disabled }: {
  icon: React.ReactNode; title: string; detail: string; count?: number; onClick(): void; disabled?: boolean;
}) {
  return (
    <button onClick={onClick} disabled={disabled} className="card flex items-center gap-3 p-4 text-left disabled:opacity-60">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-sm text-muted">{detail}</span>
      </span>
      {!!count && <span className="rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold tabular-nums text-white">{count}</span>}
      <IconChevron className="text-faint" />
    </button>
  );
}
