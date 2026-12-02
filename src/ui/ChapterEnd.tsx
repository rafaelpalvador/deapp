import { renderText, type Chapter } from '../engine';
import { useGame } from './game';

export interface SessionStats {
  tap1: number;
  tap2: number;
  hold: number;
}

/** Fim de capítulo: métricas da leitura e convite para a missão de conversa. */
export function ChapterEnd({ chapter, stats, onExit, onMission }: { chapter: Chapter; stats: SessionStats; onExit(): void; onMission(): void }) {
  const { pack } = useGame();
  const m = chapter.voice_mission;
  const npc = m ? pack.npcs[m.npc] : undefined;
  const goal = chapter.index === 0 ? 3 : null;

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-5 py-10">
      <div>
        <div className="text-xs uppercase tracking-wide text-stone-400">Kapitel {chapter.index + 1} ✓</div>
        <h1 className="font-serif text-3xl font-semibold">{chapter.title}</h1>
      </div>

      <section className="grid grid-cols-3 gap-3 text-center">
        <Stat label="Toque 1" value={stats.tap1} />
        <Stat label="Toque 2" value={stats.tap2} />
        <Stat label="Traduções" value={stats.hold} highlight={goal !== null && stats.hold > goal} />
      </section>
      {goal !== null && (
        <p className="text-sm text-stone-500">
          Meta do capítulo 1: no máximo {goal} traduções. {stats.hold <= goal ? 'Conseguiu! 🎉' : 'As palavras que você traduziu vão voltar nas próximas cenas.'}
        </p>
      )}

      {m && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div className="text-xs uppercase tracking-wide text-amber-700">Missão de conversa</div>
          <h2 className="mt-1 font-serif text-xl">{npc?.name ?? m.npc}</h2>
          <p className="mt-2 text-stone-700">{m.goal_pt}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {m.starter_hints.map((h, i) => (
              <span key={i} className="rounded-full bg-white px-3 py-1 font-serif text-sm text-stone-700">{renderText(h)}</span>
            ))}
          </div>
          <button className="mt-4 w-full rounded-full bg-amber-600 px-6 py-3 text-white" onClick={onMission}>
            Conversar com {npc?.name ?? m.npc} →
          </button>
        </section>
      )}

      <button className="mt-auto rounded-full bg-stone-800 px-6 py-3 text-white" onClick={onExit}>Voltar ao início</button>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`rounded-xl border p-3 ${highlight ? 'border-rose-300 bg-rose-50' : 'border-stone-200 bg-white'}`}>
      <div className="text-2xl font-semibold">{value}</div>
      <div className="text-xs text-stone-500">{label}</div>
    </div>
  );
}
