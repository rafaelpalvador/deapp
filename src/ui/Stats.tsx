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
    <div className="screen page-in">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Voltar"><IconBack size={21} /></button>
        <div className="min-w-0 flex-1">
          <div className="eyebrow">Caderno pessoal</div>
          <h1 className="font-serif text-[1.05rem] font-semibold leading-tight text-ink">Estatísticas</h1>
        </div>
      </header>
      <div className="pad-bottom flex flex-col gap-6 px-4 pt-5 sm:px-6">
        <section className="card p-5">
          <div className="eyebrow">Vocabulário do curso</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-serif text-3xl font-semibold tabular-nums text-ink">{mems.length}</span>
            <span className="text-sm text-muted">de {Object.keys(game.pack.lexicon).length} palavras encontradas</span>
          </div>
          <StateBar counts={counts} total={mems.length} />
        </section>

        <section>
          <h2 className="mb-2.5 px-1 font-serif text-lg font-semibold text-ink">Para reciclar</h2>
          {queue.length === 0 ? (
            <p className="px-1 text-sm text-muted">Nada por enquanto. Palavras que você traduzir ou consultar várias vezes aparecem aqui.</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {queue.map((q) => (
                <li key={q.id} className="rounded-lg border border-sun/35 bg-sun-50 px-2.5 py-1 font-serif text-sm text-ink">
                  {game.pack.lexicon[q.id]?.hints?.visual} {q.id}
                </li>
              ))}
            </ul>
          )}
        </section>

        <Metrics />

        {(['mastered', 'spoken', 'deduced', 'seen'] as const).map((s) => (
          <section key={s}>
            <h2 className="mb-2.5 flex items-center gap-2 px-1 font-serif text-lg font-semibold text-ink">
              <span className={`inline-block h-2.5 w-2.5 rounded-full ${STATE_STYLE[s].color}`} />
              <span>{STATE_STYLE[s].label}</span>
              <span className="font-sans text-xs font-medium tabular-nums text-muted">({byState.get(s)?.length ?? 0})</span>
            </h2>
            <ul className="flex flex-wrap gap-1.5">
              {(byState.get(s) ?? []).sort((a, b) => a.localeCompare(b, 'de')).map((l) => {
                const m = game.memories.get(l)!;
                return (
                  <li
                    key={l}
                    title={`retenção ${(retention(m, now) * 100).toFixed(0)}%`}
                    className="rounded-lg border border-line bg-card px-2.5 py-1 font-serif text-sm text-ink"
                  >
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
