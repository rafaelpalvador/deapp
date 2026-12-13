import { useMemo } from 'react';
import { activeDays, buildActivityHeatmap, computeStamps, stateCounts, type Cefr } from '../engine';
import { DEFAULT_DAILY_REVIEWS, DEFAULT_DAILY_SCENES, useGame } from './game';
import { IconChart, IconCheck, IconChevron, IconSettings, Logo } from './Icons';
import { StateBar } from './StateBar';
import { useDaily } from './useDaily';
import { useProgression } from './useProgression';

interface Props {
  onStats(): void;
  onSettings(): void;
}

const SCENE_GOALS = [1, 2, 3, 5];
const REVIEW_GOALS = [10, 20, 30, 50];

const CEFR_RAIL: Partial<Record<Cefr, string>> = {
  A1: 'bg-brand',
  A2: 'bg-masc',
  B1: 'bg-sun',
  B2: 'bg-crimson',
};

const HEAT_CELL = [
  'bg-paper-deep/90',
  'bg-m-seen',
  'bg-m-deduced',
  'bg-m-spoken',
  'bg-m-mastered',
] as const;

/** Aba Você: Nível (Stufe & CEFR), Heatmap 42d, panorama, Reisepass e metas. */
export function You({ onStats, onSettings }: Props) {
  const game = useGame();
  const { streak } = useDaily();
  const { progression } = useProgression();
  const now = Date.now();
  const mems = [...game.memories.values()];
  const counts = stateCounts(mems, now);
  const chapters = game.pack.chapters;
  const read = chapters.filter((c) => game.isCompleted(c)).length;
  const talks = game.progress.missions?.length ?? 0;
  const days = activeDays(game.activity).size;
  const scenes = game.settings.dailyScenes ?? DEFAULT_DAILY_SCENES;
  const reviews = game.settings.dailyReviews ?? DEFAULT_DAILY_REVIEWS;

  const heatmap = useMemo(() => buildActivityHeatmap(game.activity, now, 42), [game.activity, now]);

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
        {/* Cartão Hero de Nível (Stufe) + Prontidão CEFR */}
        <section className="card p-5">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-brand text-[#fcfbf7] shadow-sm">
              <span className="text-[9.5px] font-bold uppercase tracking-[0.16em] opacity-80">Stufe</span>
              <span className="font-serif text-[1.95rem] font-semibold leading-none tabular-nums">{progression.level}</span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-serif text-xl font-semibold leading-tight text-ink">{progression.rank.titleDe}</span>
                <span className="shrink-0 rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-bold tracking-[0.06em] text-brand">
                  {progression.cefrTag}
                </span>
              </div>
              <div className="mt-0.5 text-xs text-muted">{progression.rank.subtitlePt}</div>
              <div className="mt-2.5 flex items-baseline justify-between gap-2 text-[11px] tabular-nums">
                <span className="font-semibold text-ink">{progression.xp} XP</span>
                <span className="text-muted">faltam {progression.xpNeededForNext} XP para Stufe {progression.level + 1}</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-paper-deep">
                <div
                  className="h-full rounded-full bg-brand transition-[width] duration-700 ease-out"
                  style={{ width: `${Math.max(4, progression.levelProgress * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* 4 linhas CEFR (S1 A1 → S4 B2) */}
          <div className="mt-5 grid grid-cols-4 gap-2 border-t border-line pt-4">
            {progression.cefr.map((c) => (
              <div key={c.level} className="rounded-xl bg-paper/70 px-2.5 py-2">
                <div className="flex items-baseline justify-between text-[10.5px] font-bold">
                  <span className="text-ink">{c.level}</span>
                  <span className="tabular-nums text-muted">{Math.round(c.readiness * 100)}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper-deep">
                  <div
                    className={`h-full rounded-full ${CEFR_RAIL[c.level] ?? 'bg-brand'} transition-all duration-500`}
                    style={{ width: `${c.readiness * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Heatmap de Constância (6 semanas / 42 dias) */}
        <section className="card p-5">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <div className="eyebrow">Constância · 6 semanas</div>
              <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">
                {streak > 0 ? `${streak} ${streak === 1 ? 'dia seguido' : 'dias seguidos'}` : 'Comece sua série hoje'}
              </h2>
            </div>
            <span className="text-xs font-medium tabular-nums text-muted">{days} dias ativos</span>
          </div>
          <div className="mt-3.5 grid grid-cols-14 gap-1" aria-label="Calendário de atividade dos últimos 42 dias">
            {heatmap.map((d) => (
              <span
                key={d.day}
                title={`${d.day}: ${d.count} ${d.count === 1 ? 'atividade' : 'atividades'}`}
                className={`aspect-square rounded-[4px] ${HEAT_CELL[d.intensity]} ${d.today ? 'ring-1.5 ring-sun ring-offset-1 ring-offset-card' : ''}`}
              />
            ))}
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[10.5px] text-faint">
            <span>Há 6 semanas</span>
            <span className="flex items-center gap-1">
              Menos
              {HEAT_CELL.map((c, i) => <span key={i} className={`inline-block h-2.5 w-2.5 rounded-[3px] ${c}`} />)}
              Mais
            </span>
          </div>
        </section>

        {/* Panorama de Vocabulário */}
        <section className="card p-5">
          <div className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-4">
            <Figure value={mems.length} label="palavras vistas" />
            <Figure value={counts.spoken + counts.mastered} label="usadas na fala" />
            <Figure value={`${read}/${chapters.length}`} label="capítulos lidos" />
            <Figure value={talks} label="conversas feitas" />
          </div>
          <StateBar counts={counts} total={mems.length} />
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
          <Row icon={<IconChart size={19} />} label="Estatísticas detalhadas" hint="CEFR, gêneros der/die/das, retenção e vocabulário" onClick={onStats} />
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
