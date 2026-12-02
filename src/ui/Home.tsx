import { stateCounts, type Chapter } from '../engine';
import { useGame } from './game';

interface Props {
  onOpen(ch: Chapter): void;
  onMission(ch: Chapter): void;
  onStats(): void;
  onSettings(): void;
}

export function Home({ onOpen, onMission, onStats, onSettings }: Props) {
  const game = useGame();
  const counts = stateCounts(game.memories.values(), Date.now());
  const met = game.memories.size;

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-5 py-8">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold">Wortweg</h1>
          <p className="text-sm text-stone-500">{game.pack.title}</p>
        </div>
        <button className="rounded-full p-2 text-xl text-stone-500" onClick={onSettings} aria-label="Ajustes">⚙︎</button>
      </header>

      <button className="rounded-2xl border border-stone-200 bg-white p-4 text-left shadow-sm" onClick={onStats}>
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-stone-500">Palavras encontradas</span>
          <span className="text-2xl font-semibold">{met}</span>
        </div>
        <StateBar counts={counts} total={met} />
      </button>

      <ol className="flex flex-col gap-3">
        {game.pack.chapters.map((ch) => {
          const unlocked = game.isUnlocked(ch);
          const done = game.isCompleted(ch);
          const inProgress = game.progress.current?.chapterId === ch.id;
          return (
            <li key={ch.id} className="flex gap-2">
              <button
                disabled={!unlocked}
                onClick={() => onOpen(ch)}
                className={`flex flex-1 items-center gap-4 rounded-2xl border p-4 text-left ${unlocked ? 'border-stone-200 bg-white shadow-sm' : 'border-dashed border-stone-200 text-stone-400'}`}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-100 font-semibold">
                  {done ? '✓' : unlocked ? ch.index + 1 : '🔒'}
                </span>
                <span className="flex-1">
                  <span className="block font-serif text-lg">{ch.title}</span>
                  <span className="text-xs text-stone-500">
                    {ch.cefr} · {ch.new_lemmas.length} palavras novas{inProgress ? ' · em andamento' : ''}
                  </span>
                </span>
              </button>
              {done && ch.voice_mission && (
                <button
                  onClick={() => onMission(ch)}
                  className={`flex w-16 flex-col items-center justify-center rounded-2xl border text-xl shadow-sm ${game.isMissionDone(ch) ? 'border-emerald-300 bg-emerald-50' : 'border-amber-300 bg-amber-50'}`}
                  aria-label="Missão de conversa"
                >
                  🎙<span className="text-[10px] text-stone-500">{game.isMissionDone(ch) ? 'feita' : 'missão'}</span>
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </div>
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
      <div className="flex h-2 overflow-hidden rounded-full bg-stone-100">
        {total > 0 && keys.map((k) => (
          <div key={k} className={STATE_STYLE[k].color} style={{ width: `${(counts[k] / total) * 100}%` }} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500">
        {keys.map((k) => (
          <span key={k} className="flex items-center gap-1">
            <span className={`inline-block h-2 w-2 rounded-full ${STATE_STYLE[k].color}`} />
            {STATE_STYLE[k].label}: {counts[k]}
          </span>
        ))}
      </div>
    </div>
  );
}
