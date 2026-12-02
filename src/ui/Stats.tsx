import { deriveState, recycleQueue, retention, stateCounts, type LexState } from '../engine';
import { useGame } from './game';
import { STATE_STYLE, StateBar } from './Home';
import { Metrics } from './Metrics';

export function Stats({ onBack }: { onBack(): void }) {
  const game = useGame();
  const now = Date.now();
  const mems = [...game.memories.values()];
  const counts = stateCounts(mems, now);
  const queue = recycleQueue(mems, now);
  const byState = new Map<LexState, string[]>();
  for (const m of mems) {
    const s = deriveState(m, now);
    byState.set(s, [...(byState.get(s) ?? []), m.id]);
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-5 py-6">
      <header className="flex items-center gap-3">
        <button className="text-stone-500" onClick={onBack} aria-label="Voltar">←</button>
        <h1 className="font-serif text-2xl font-semibold">Seu progresso</h1>
      </header>

      <section className="rounded-2xl border border-stone-200 bg-white p-4">
        <div className="text-sm text-stone-500">{mems.length} de {Object.keys(game.pack.lexicon).length} palavras do pacote já encontradas</div>
        <StateBar counts={counts} total={mems.length} />
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Para reciclar</h2>
        {queue.length === 0 ? (
          <p className="text-sm text-stone-500">Nada por enquanto. Palavras que você traduzir ou tocar várias vezes aparecem aqui.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {queue.map((q) => (
              <li key={q.id} className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 font-serif">
                {game.pack.lexicon[q.id]?.hints?.visual} {q.id}
              </li>
            ))}
          </ul>
        )}
      </section>

      <Metrics />

      {(['mastered', 'spoken', 'deduced', 'seen'] as const).map((s) => (
        <section key={s}>
          <h2 className="mb-2 flex items-center gap-2 font-semibold">
            <span className={`inline-block h-2.5 w-2.5 rounded-full ${STATE_STYLE[s].color}`} />
            {STATE_STYLE[s].label} ({byState.get(s)?.length ?? 0})
          </h2>
          <ul className="flex flex-wrap gap-2">
            {(byState.get(s) ?? []).sort((a, b) => a.localeCompare(b, 'de')).map((l) => {
              const m = game.memories.get(l)!;
              return (
                <li key={l} title={`retenção ${(retention(m, now) * 100).toFixed(0)}%`} className="rounded-full bg-white px-3 py-1 font-serif text-sm shadow-sm">
                  {l}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
