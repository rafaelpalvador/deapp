import { useEffect, useState } from 'react';
import { computeMetrics, type Metrics as M, type Snapshot } from '../engine';
import { db } from '../storage/db';
import { PACK_ID, useGame } from './game';
import { STATE_STYLE } from './StateBar';

const pct = (x: number | null) => (x === null ? '—' : `${Math.round(x * 100)}%`);
const KEYS = ['seen', 'deduced', 'spoken', 'mastered'] as const;

/** Métricas pessoais (SPEC §14). */
export function Metrics() {
  const game = useGame();
  const [m, setM] = useState<M | null>(null);

  useEffect(() => {
    void db.log.where('pack').equals(PACK_ID).toArray().then((logs) =>
      setM(computeMetrics(game.pack, logs, [...game.memories.values()], Date.now())));
  }, [game.pack, game.memories]);

  if (!m) return null;
  const title = (id: string) => game.pack.chapters.find((c) => c.id === id)?.title ?? id;

  return (
    <>
      <section className="panel grid grid-cols-2 divide-x divide-line">
        <Tile label="Retenção média das dominadas" value={pct(m.masteredRetention)} />
        <Tile label="Missões cumpridas" value={`${m.missions.filter((x) => x.success).length}/${m.missions.length}`} />
      </section>

      {m.snapshots.length > 0 && <StatesOverTime snapshots={m.snapshots.slice(-14)} />}

      <section>
        <h2 className="mb-2.5 px-1 font-serif text-lg font-semibold text-ink">Leitura por capítulo</h2>
        {m.chapters.length === 0 ? (
          <p className="px-1 text-sm text-muted">Leia um capítulo para ver os números.</p>
        ) : (
          <div className="panel overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-paper/60 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                <tr>
                  <th className="px-3.5 py-2.5">Capítulo</th>
                  <th className="px-2.5 py-2.5 text-right">Toque 1</th>
                  <th className="px-2.5 py-2.5 text-right">Toque 2</th>
                  <th className="px-2.5 py-2.5 text-right">Traduções</th>
                  <th className="px-3.5 py-2.5 text-right">Sem toque</th>
                </tr>
              </thead>
              <tbody>
                {m.chapters.map((c) => (
                  <tr key={c.chapterId} className="border-t border-line/70">
                    <td className="px-3.5 py-2.5 font-serif text-ink">{c.title}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums text-ink-soft">{c.tap1}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums text-ink-soft">{c.tap2}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums text-ink-soft">
                      {c.hold}{c.holdGoal !== null && <span className="text-faint"> / ≤{c.holdGoal} {c.hold <= c.holdGoal ? '✓' : '✗'}</span>}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-medium tabular-nums text-brand">{pct(c.cleanShare)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t border-line/60 px-3.5 py-2 text-[11px] text-faint">"Sem toque" = parágrafos lidos sem consultar nenhuma palavra.</p>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2.5 px-1 font-serif text-lg font-semibold text-ink">Missões</h2>
        {m.missions.length === 0 ? (
          <p className="px-1 text-sm text-muted">Nenhuma missão ainda.</p>
        ) : (
          <div className="panel overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-paper/60 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                <tr>
                  <th className="px-3.5 py-2.5">Missão</th>
                  <th className="px-2.5 py-2.5">Modo</th>
                  <th className="px-2.5 py-2.5 text-right">Turnos</th>
                  <th className="px-2.5 py-2.5 text-right">Não entendi</th>
                  <th className="px-3.5 py-2.5 text-right">Regenerações</th>
                </tr>
              </thead>
              <tbody>
                {m.missions.slice().reverse().map((x) => (
                  <tr key={x.ts} className="border-t border-line/70">
                    <td className="px-3.5 py-2.5">
                      <span className="font-serif text-ink">{title(x.chapterId)}</span>{' '}
                      <span className={x.success ? 'text-brand' : 'text-faint'}>{x.success ? '✓' : '✗'}</span>
                    </td>
                    <td className="px-2.5 py-2.5 text-xs text-muted">{{ voice: 'voz', text: 'digitado', offline: 'offline' }[x.mode] ?? x.mode}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums text-ink-soft">{x.turns}</td>
                    <td className="px-2.5 py-2.5 text-right tabular-nums text-ink-soft">{x.notUnderstood}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums text-ink-soft">{x.regenerations}{x.fallbacks ? ` (+${x.fallbacks} reserva)` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-4">
      <div className="font-serif text-2xl font-semibold tabular-nums text-ink">{value}</div>
      <div className="mt-1 text-xs text-muted">{label}</div>
    </div>
  );
}

/** Barras empilhadas por dia: estados do grafo ao longo do tempo. */
function StatesOverTime({ snapshots }: { snapshots: Snapshot[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...snapshots.map((s) => KEYS.reduce((n, k) => n + s.counts[k], 0)));
  const H = 140;
  const shown = hover ?? snapshots.length - 1;
  const cur = snapshots[shown]!;

  return (
    <section className="card p-5">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="font-serif text-lg font-semibold text-ink">Evolução do vocabulário</h2>
        <button className="text-xs font-medium text-brand hover:underline" onClick={() => setTable(!table)}>
          {table ? 'Ver gráfico' : 'Ver tabela'}
        </button>
      </div>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {KEYS.map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`inline-block h-2 w-2 rounded-full ${STATE_STYLE[k].color}`} />
            {STATE_STYLE[k].label}
          </span>
        ))}
      </div>
      {table ? (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr><th className="py-1.5">Dia</th>{KEYS.map((k) => <th key={k} className="py-1.5 text-right">{STATE_STYLE[k].label}</th>)}</tr>
          </thead>
          <tbody>
            {snapshots.map((s) => (
              <tr key={s.day} className="border-t border-line/60">
                <td className="py-1.5 tabular-nums">{s.day.slice(5)}</td>
                {KEYS.map((k) => <td key={k} className="py-1.5 text-right tabular-nums">{s.counts[k]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          <p className="mb-3 text-xs tabular-nums text-muted">
            {cur.day.slice(5)}: {KEYS.map((k) => `${STATE_STYLE[k].label.toLowerCase()} ${cur.counts[k]}`).join(' · ')}
          </p>
          <div className="flex items-end gap-1 border-b border-line" style={{ height: H }} onPointerLeave={() => setHover(null)}>
            {snapshots.map((s, i) => (
              <div
                key={s.day}
                className={`flex h-full flex-1 cursor-pointer flex-col-reverse justify-start gap-[2px] transition-opacity ${hover === i ? 'opacity-100' : hover === null ? '' : 'opacity-55'}`}
                onPointerEnter={() => setHover(i)}
                onClick={() => setHover(i)}
                aria-label={`${s.day}: ${KEYS.map((k) => `${STATE_STYLE[k].label} ${s.counts[k]}`).join(', ')}`}
              >
                {KEYS.map((k) => s.counts[k] > 0 && (
                  <div
                    key={k}
                    className={`${STATE_STYLE[k].color} w-full max-w-6 self-center last:rounded-t`}
                    style={{ height: (s.counts[k] / max) * (H - 8) }}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between text-[10.5px] tabular-nums text-faint">
            <span>{snapshots[0]!.day.slice(5)}</span>
            <span>{snapshots[snapshots.length - 1]!.day.slice(5)}</span>
          </div>
        </>
      )}
    </section>
  );
}
