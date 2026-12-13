import { renderText, type Chapter } from '../engine';
import { useGame } from './game';
import { IconCheck, IconMic, IconSparkle } from './Icons';
import { useProgression } from './useProgression';

export interface SessionStats {
  tap1: number;
  tap2: number;
  hold: number;
}

/** Fim de capítulo: colofão editorial com resumo, XP ganho e convite para a conversa. */
export function ChapterEnd({ chapter, stats, onExit, onMission }: { chapter: Chapter; stats: SessionStats; onExit(): void; onMission(): void }) {
  const { pack } = useGame();
  const { progression } = useProgression();
  const m = chapter.voice_mission;
  const npc = m ? pack.npcs[m.npc] : undefined;
  const goal = chapter.index === 0 ? 3 : null;

  return (
    <div
      className="screen page-in gap-6 px-5 sm:px-6"
      style={{ paddingTop: 'calc(var(--sat) + 2.75rem)', paddingBottom: 'calc(var(--sab) + 1.75rem)' }}
    >
      <div className="border-b border-line pb-5">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand">
            <IconCheck size={22} />
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-sun-50 px-3 py-1 text-xs font-semibold tabular-nums text-sun-ink">
            <IconSparkle size={12} className="text-sun" /> +80 XP
          </span>
        </div>
        <div className="eyebrow mt-4 text-brand">Kapitel {String(chapter.index + 1).padStart(2, '0')} concluído</div>
        <h1 className="display-title mt-1 text-[2rem] leading-[1.12]">{chapter.title}</h1>
        <div className="mt-4">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-semibold text-ink">Stufe {progression.level} · {progression.rank.titleDe}</span>
            <span className="tabular-nums text-muted">faltam {progression.xpNeededForNext} XP</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper-deep">
            <div className="h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${Math.max(5, progression.levelProgress * 100)}%` }} />
          </div>
        </div>
      </div>

      <section className="panel grid grid-cols-3 divide-x divide-line text-center">
        <Stat label="Toque 1" value={stats.tap1} />
        <Stat label="Toque 2" value={stats.tap2} />
        <Stat label="Traduções" value={stats.hold} highlight={goal !== null && stats.hold > goal} />
      </section>

      {goal !== null && (
        <p className="text-sm leading-relaxed text-muted">
          Meta do capítulo 1: no máximo {goal} traduções.{' '}
          {stats.hold <= goal ? 'Conseguiu!' : 'As palavras que você traduziu vão voltar nas próximas cenas.'}
        </p>
      )}

      {m && (
        <section className="card border-l-[3px] border-l-sun p-5">
          <div className="eyebrow text-sun-ink">Próximo passo · Conversa</div>
          <h2 className="mt-1 font-serif text-xl font-semibold text-ink">{npc?.name ?? m.npc}</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{m.goal_pt}</p>
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {m.starter_hints.map((h, i) => (
              <span key={i} className="rounded-lg border border-line bg-paper px-2.5 py-1 font-serif text-sm text-ink">
                {renderText(h)}
              </span>
            ))}
          </div>
          <button className="btn-ochre mt-5 w-full" onClick={onMission}>
            <IconMic size={17} /> Conversar com {npc?.name ?? m.npc}
          </button>
        </section>
      )}

      <button className="btn-ghost mt-auto" onClick={onExit}>Voltar à história</button>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`px-3 py-4 ${highlight ? 'bg-crimson-50/70' : ''}`}>
      <div className={`font-serif text-2xl font-semibold tabular-nums ${highlight ? 'text-crimson' : 'text-ink'}`}>{value}</div>
      <div className="mt-0.5 text-xs text-muted">{label}</div>
    </div>
  );
}
