import { renderText, type Chapter } from '../engine';
import { useGame } from './game';
import { IconCheck, IconMic } from './Icons';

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
    <div className="screen gap-5 px-5" style={{ paddingTop: 'calc(var(--sat) + 2.5rem)', paddingBottom: 'calc(var(--sab) + 1.5rem)' }}>
      <div>
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand"><IconCheck size={24} /></div>
        <div className="eyebrow mt-4">Kapitel {chapter.index + 1} concluído</div>
        <h1 className="font-serif text-3xl font-semibold">{chapter.title}</h1>
      </div>

      <section className="grid grid-cols-3 gap-2.5 text-center">
        <Stat label="Toque 1" value={stats.tap1} />
        <Stat label="Toque 2" value={stats.tap2} />
        <Stat label="Traduções" value={stats.hold} highlight={goal !== null && stats.hold > goal} />
      </section>
      {goal !== null && (
        <p className="text-sm text-muted">
          Meta do capítulo 1: no máximo {goal} traduções. {stats.hold <= goal ? 'Conseguiu!' : 'As palavras que você traduziu vão voltar nas próximas cenas.'}
        </p>
      )}

      {m && (
        <section className="card border-sun/50 bg-sun-50 p-5">
          <div className="eyebrow text-amber-700">Missão de conversa</div>
          <h2 className="mt-1 font-serif text-xl font-semibold">{npc?.name ?? m.npc}</h2>
          <p className="mt-2 text-ink/80">{m.goal_pt}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {m.starter_hints.map((h, i) => (
              <span key={i} className="rounded-full bg-card px-3 py-1 font-serif text-sm text-ink/80">{renderText(h)}</span>
            ))}
          </div>
          <button className="btn mt-4 w-full bg-sun text-ink" onClick={onMission}>
            <IconMic size={18} /> Conversar com {npc?.name ?? m.npc}
          </button>
        </section>
      )}

      <button className="btn-ghost mt-auto" onClick={onExit}>Voltar ao início</button>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`rounded-2xl border p-3 ${highlight ? 'border-rose-300 bg-rose-50' : 'border-line bg-card'}`}>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}
