import { useMemo } from 'react';
import { activeDays, computeStamps, stateCounts } from '../engine';
import { DEFAULT_DAILY_REVIEWS, DEFAULT_DAILY_SCENES, useGame } from './game';
import { IconChart, IconCheck, IconChevron, IconSettings, Logo } from './Icons';
import { StateBar } from './StateBar';
import { useDaily } from './useDaily';

interface Props {
  onStats(): void;
  onSettings(): void;
}

const SCENE_GOALS = [1, 2, 3, 5];
const REVIEW_GOALS = [10, 20, 30, 50];

/** Aba Você: panorama de domínio, Passaporte de Leipzig (Reisepass), metas e ajustes. */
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

  const stamps = useMemo(() => {
    const levelDone = (lvl: string) => {
      const list = chapters.filter((c) => c.cefr === lvl);
      return list.length > 0 && list.every((c) => game.isCompleted(c));
    };
    return computeStamps({
      completedChapters: read,
      a1Done: levelDone('A1'),
      a2Done: levelDone('A2'),
      b1Done: levelDone('B1'),
      b2Done: levelDone('B2'),
      wordsFound: mems.length,
      wordsSpoken: counts.spoken + counts.mastered,
      missionsDone: talks,
      streak,
    });
  }, [chapters, game, read, mems.length, counts.spoken, counts.mastered, talks, streak]);

  const unlockedStamps = stamps.filter((s) => s.unlocked).length;

  return (
    <div className="screen pad-tabs page-in">
      <header className="masthead">
        <div className="flex items-end justify-between gap-3 pb-4">
          <div>
            <div className="eyebrow">Reisepass · Leipzig</div>
            <h1 className="display-title mt-1 text-[2rem] leading-[1.1]">Você</h1>
          </div>
          <Logo size={36} className="shadow-sm" />
        </div>
        <div className="bauhaus-rule" aria-hidden="true"><span /><span /><span /><span /></div>
      </header>

      <div className="flex flex-col gap-5 px-4 pt-2 sm:px-6">
        {/* Panorama unificado */}
        <section className="card p-5">
          <div className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-4">
            <Figure value={mems.length} label="palavras vistas" />
            <Figure value={counts.spoken + counts.mastered} label="usadas na fala" />
            <Figure value={`${read}/${chapters.length}`} label="capítulos lidos" />
            <Figure value={talks} label="conversas feitas" />
          </div>
          <StateBar counts={counts} total={mems.length} />

          <div className="mt-4 grid grid-cols-2 divide-x divide-line border-t border-line pt-4">
            <div className="pr-4">
              <div className="font-serif text-xl font-semibold tabular-nums text-ink">{streak}</div>
              <div className="text-xs text-muted">{streak === 1 ? 'dia seguido' : 'dias seguidos'}</div>
            </div>
            <div className="pl-4">
              <div className="font-serif text-xl font-semibold tabular-nums text-ink">{days}</div>
              <div className="text-xs text-muted">dias ativos (60 d)</div>
            </div>
          </div>
        </section>

        {/* Passaporte de Leipzig — Carimbos colecionáveis */}
        <section className="card p-5">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <div className="eyebrow">Reisepass</div>
              <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">Carimbos de Leipzig</h2>
            </div>
            <span className="text-xs font-semibold tabular-nums text-muted">{unlockedStamps}/{stamps.length}</span>
          </div>
          <div className="mt-3.5 grid grid-cols-2 gap-2.5">
            {stamps.map((s) => (
              <div
                key={s.id}
                data-unlocked={s.unlocked}
                className={`stamp p-3 ${s.unlocked ? '' : 'opacity-60'}`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className={`font-mono text-[10px] font-bold tracking-[0.12em] ${s.unlocked ? 'text-brand' : 'text-faint'}`}>
                    {s.code}
                  </span>
                  {s.unlocked ? (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-brand text-[#fcfbf7]">
                      <IconCheck size={10} strokeWidth={2.8} />
                    </span>
                  ) : s.progress ? (
                    <span className="text-[10px] font-medium tabular-nums text-faint">{s.progress}</span>
                  ) : null}
                </div>
                <div className="mt-1.5 font-serif text-sm font-semibold leading-tight text-ink">{s.title}</div>
                <div className="mt-0.5 text-[11px] text-muted">{s.subtitle}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Ritmo diário */}
        <section className="card flex flex-col gap-4 p-5">
          <div>
            <div className="eyebrow">Ritmo</div>
            <h2 className="mt-1 font-serif text-lg font-semibold text-ink">Meta diária</h2>
            <p className="mt-0.5 text-sm text-muted">Define o tamanho da sua sessão na aba Hoje. Constância vale mais que volume.</p>
          </div>
          <Choice label="Cenas da história" options={SCENE_GOALS} value={scenes} onChange={(v) => void game.updateSettings({ dailyScenes: v })} />
          <Choice label="Cartões de revisão (limite)" options={REVIEW_GOALS} value={reviews} onChange={(v) => void game.updateSettings({ dailyReviews: v })} />
        </section>

        {/* Navegação secundária */}
        <section className="panel divide-y divide-line/80">
          <Row icon={<IconChart size={19} />} label="Estatísticas detalhadas" hint="Retenção, histórico e vocabulário" onClick={onStats} />
          <Row icon={<IconSettings size={19} />} label="Ajustes" hint="Aparência OLED, voz, leitura, IA e backup" onClick={onSettings} />
        </section>
      </div>
    </div>
  );
}

function Figure({ value, label }: { value: number | string; label: string }) {
  return (
    <div>
      <div className="font-serif text-[1.65rem] font-semibold leading-none tabular-nums tracking-[-0.02em] text-ink">{value}</div>
      <div className="mt-1.5 text-xs text-muted">{label}</div>
    </div>
  );
}

function Choice({ label, options, value, onChange }: { label: string; options: number[]; value: number; onChange(v: number): void }) {
  return (
    <div>
      <div className="mb-2 text-xs font-medium text-ink-soft">{label}</div>
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-paper-deep/90 p-1" role="radiogroup" aria-label={label}>
        {options.map((o) => {
          const active = o === value;
          return (
            <button
              key={o}
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o)}
              className={`min-h-9 rounded-lg text-sm font-semibold tabular-nums transition-all duration-150 ${
                active ? 'bg-card text-brand shadow-xs' : 'text-muted hover:text-ink'
              }`}
            >
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Row({ icon, label, hint, onClick }: { icon: React.ReactNode; label: string; hint: string; onClick(): void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-paper/55">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-paper-deep/80 text-ink-soft">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        <span className="block truncate text-xs text-muted">{hint}</span>
      </span>
      <IconChevron size={17} className="shrink-0 text-faint" />
    </button>
  );
}
