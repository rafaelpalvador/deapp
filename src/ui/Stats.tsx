import { deriveState, recycleQueue, retention, stateCounts, type LexState } from '../engine';
import { useGame } from './game';
import { IconBack } from './Icons';
import { STATE_STYLE, StateBar } from './StateBar';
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
    <div className="screen">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Voltar"><IconBack size={22} /></button>
        <h1 className="font-serif text-xl font-semibold">Seu progresso</h1>
      </header>
      <div className="pad-bottom flex flex-col gap-6 px-4 pt-5 sm:px-6">

      <section className="card p-4">
        <div className="text-sm text-muted">{mems.length} de {Object.keys(game.pack.lexicon).length} palavras do pacote já encontradas</div>
        <StateBar counts={counts} total={mems.length} />
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Para reciclar</h2>
        {queue.length === 0 ? (
          <p className="text-sm text-muted">Nada por enquanto. Palavras que você traduzir ou tocar várias vezes aparecem aqui.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {queue.map((q) => (
              <li key={q.id} className="rounded-full border border-sun/50 bg-sun-50 px-3 py-1 font-serif">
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
                <li key={l} title={`retenção ${(retention(m, now) * 100).toFixed(0)}%`} className="rounded-full border border-line bg-card px-3 py-1 font-serif text-sm">
                  {l}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      </div>
    </div>
  );
}
