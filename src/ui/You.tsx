import { activeDays, stateCounts } from '../engine';
import { DEFAULT_DAILY_REVIEWS, DEFAULT_DAILY_SCENES, useGame } from './game';
import { IconChart, IconChevron, IconSettings, Logo } from './Icons';
import { StateBar } from './StateBar';
import { useDaily } from './useDaily';

interface Props {
  onStats(): void;
  onSettings(): void;
}

const SCENE_GOALS = [1, 2, 3, 5];
const REVIEW_GOALS = [10, 20, 30, 50];

/** Aba Você: progresso, metas do dia e ajustes. */
export function You({ onStats, onSettings }: Props) {
  const game = useGame();
  const { streak } = useDaily();
  const mems = [...game.memories.values()];
  const counts = stateCounts(mems, Date.now());
  const chapters = game.pack.chapters;
  const read = chapters.filter((c) => game.isCompleted(c)).length;
  const talks = game.progress.missions?.length ?? 0;
  const days = activeDays(game.activity).size;
  const scenes = game.settings.dailyScenes ?? DEFAULT_DAILY_SCENES;
  const reviews = game.settings.dailyReviews ?? DEFAULT_DAILY_REVIEWS;

  return (
    <div className="screen pad-tabs">
      <header className="flex items-center gap-3 px-5 pb-1" style={{ paddingTop: 'calc(var(--sat) + 1.25rem)' }}>
        <h1 className="flex-1 font-serif text-[1.9rem] font-semibold leading-tight">Você</h1>
        <Logo size={34} />
      </header>

      <div className="flex flex-col gap-4 px-4 pt-3 sm:px-5">
        <section className="card p-4">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            <Figure value={mems.length} label="palavras encontradas" />
            <Figure value={counts.spoken + counts.mastered} label="já usadas na fala" />
            <Figure value={`${read}/${chapters.length}`} label="capítulos lidos" />
            <Figure value={talks} label="conversas cumpridas" />
          </div>
          <StateBar counts={counts} total={mems.length} />
        </section>

        <section className="card grid grid-cols-2 divide-x divide-line p-0">
          <Figure value={streak} label={streak === 1 ? 'dia seguido' : 'dias seguidos'} className="p-4" />
          <Figure value={days} label="dias de estudo (60 dias)" className="p-4" />
        </section>

        <section className="card flex flex-col gap-4 p-4">
          <div>
            <h2 className="font-semibold">Meta diária</h2>
            <p className="text-sm text-muted">A sessão de Hoje se monta com estas metas. Constância vale mais que volume.</p>
          </div>
          <Choice label="Cenas da história" options={SCENE_GOALS} value={scenes} onChange={(v) => void game.updateSettings({ dailyScenes: v })} />
          <Choice label="Cartões de revisão (no máximo)" options={REVIEW_GOALS} value={reviews} onChange={(v) => void game.updateSettings({ dailyReviews: v })} />
        </section>

        <section className="card divide-y divide-line">
          <Row icon={<IconChart size={20} />} label="Estatísticas detalhadas" onClick={onStats} />
          <Row icon={<IconSettings size={20} />} label="Ajustes: voz, leitura, IA e backup" onClick={onSettings} />
        </section>
      </div>
    </div>
  );
}

function Figure({ value, label, className = '' }: { value: number | string; label: string; className?: string }) {
  return (
    <div className={className}>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}

function Choice({ label, options, value, onChange }: { label: string; options: number[]; value: number; onChange(v: number): void }) {
  return (
    <div>
      <div className="mb-1.5 text-sm">{label}</div>
      <div className="grid grid-cols-4 gap-1 rounded-full bg-line/60 p-1" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o}
            role="radio"
            aria-checked={o === value}
            onClick={() => onChange(o)}
            className={`min-h-9 rounded-full text-sm font-semibold tabular-nums transition-colors ${o === value ? 'bg-card text-brand shadow-sm' : 'text-muted'}`}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

function Row({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick(): void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 p-4 text-left">
      <span className="text-muted">{icon}</span>
      <span className="flex-1 text-sm font-medium">{label}</span>
      <IconChevron className="text-faint" />
    </button>
  );
}
