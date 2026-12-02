import { useEffect, useState } from 'react';
import { computeMetrics, type Metrics as M, type Snapshot } from '../engine';
import { db } from '../storage/db';
import { PACK_ID, useGame } from './game';
import { STATE_STYLE } from './Home';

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
      <section className="grid grid-cols-2 gap-3">
        <Tile label="Retenção média das dominadas" value={pct(m.masteredRetention)} />
        <Tile label="Missões cumpridas" value={`${m.missions.filter((x) => x.success).length}/${m.missions.length}`} />
      </section>

      {m.snapshots.length > 0 && <StatesOverTime snapshots={m.snapshots.slice(-14)} />}

      <section>
        <h2 className="mb-2 font-semibold">Leitura por capítulo</h2>
        {m.chapters.length === 0 ? (
          <p className="text-sm text-stone-500">Leia um capítulo para ver os números.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-stone-500">
                <tr><th className="p-2">Capítulo</th><th className="p-2 text-right">Toque 1</th><th className="p-2 text-right">Toque 2</th><th className="p-2 text-right">Traduções</th><th className="p-2 text-right">Sem toque</th></tr>
              </thead>
              <tbody>
                {m.chapters.map((c) => (
                  <tr key={c.chapterId} className="border-t border-stone-100">
                    <td className="p-2 font-serif">{c.title}</td>
                    <td className="p-2 text-right tabular-nums">{c.tap1}</td>
                    <td className="p-2 text-right tabular-nums">{c.tap2}</td>
                    <td className="p-2 text-right tabular-nums">
                      {c.hold}{c.holdGoal !== null && <span className="text-stone-400"> / meta ≤ {c.holdGoal} {c.hold <= c.holdGoal ? '✓' : '✗'}</span>}
                    </td>
                    <td className="p-2 text-right tabular-nums">{pct(c.cleanShare)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-2 pb-2 text-xs text-stone-400">"Sem toque" = parágrafos lidos sem tocar em nenhuma palavra.</p>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Missões</h2>
        {m.missions.length === 0 ? (
          <p className="text-sm text-stone-500">Nenhuma missão ainda.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-stone-500">
                <tr><th className="p-2">Missão</th><th className="p-2">Modo</th><th className="p-2 text-right">Turnos</th><th className="p-2 text-right">Não entendi</th><th className="p-2 text-right">Regenerações da IA</th></tr>
              </thead>
              <tbody>
                {m.missions.slice().reverse().map((x) => (
                  <tr key={x.ts} className="border-t border-stone-100">
                    <td className="p-2"><span className="font-serif">{title(x.chapterId)}</span> {x.success ? '✓' : '✗'}</td>
                    <td className="p-2">{{ voice: 'voz', text: 'digitado', offline: 'offline' }[x.mode] ?? x.mode}</td>
                    <td className="p-2 text-right tabular-nums">{x.turns}</td>
                    <td className="p-2 text-right tabular-nums">{x.notUnderstood}</td>
                    <td className="p-2 text-right tabular-nums">{x.regenerations}{x.fallbacks ? ` (+${x.fallbacks} reserva)` : ''}</td>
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
    <div className="rounded-2xl border border-stone-200 bg-white p-4">
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-stone-500">{label}</div>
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
    <section className="rounded-2xl border border-stone-200 bg-white p-4">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="font-semibold">Palavras por estado</h2>
        <button className="text-xs text-stone-500 underline" onClick={() => setTable(!table)}>{table ? 'Ver gráfico' : 'Ver tabela'}</button>
      </div>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
        {KEYS.map((k) => (
          <span key={k} className="flex items-center gap-1">
            <span className={`inline-block h-2 w-2 rounded-full ${STATE_STYLE[k].color}`} />
            {STATE_STYLE[k].label}
          </span>
        ))}
      </div>
      {table ? (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-stone-500">
            <tr><th className="py-1">Dia</th>{KEYS.map((k) => <th key={k} className="py-1 text-right">{STATE_STYLE[k].label}</th>)}</tr>
          </thead>
          <tbody>
            {snapshots.map((s) => (
              <tr key={s.day} className="border-t border-stone-100">
                <td className="py-1">{s.day.slice(5)}</td>
                {KEYS.map((k) => <td key={k} className="py-1 text-right tabular-nums">{s.counts[k]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          <p className="mb-2 text-xs tabular-nums text-stone-600">
            {cur.day.slice(5)}: {KEYS.map((k) => `${STATE_STYLE[k].label.toLowerCase()} ${cur.counts[k]}`).join(' · ')}
          </p>
          <div className="flex items-end gap-1 border-b border-stone-200" style={{ height: H }} onPointerLeave={() => setHover(null)}>
            {snapshots.map((s, i) => (
              <div
                key={s.day}
                className={`flex h-full flex-1 cursor-pointer flex-col-reverse justify-start gap-[2px] ${hover === i ? 'opacity-100' : hover === null ? '' : 'opacity-60'}`}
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
          <div className="mt-1 flex justify-between text-[10px] text-stone-400">
            <span>{snapshots[0]!.day.slice(5)}</span>
            <span>{snapshots[snapshots.length - 1]!.day.slice(5)}</span>
          </div>
        </>
      )}
    </section>
  );
}
