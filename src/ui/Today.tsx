import type { Chapter, DailyStep } from '../engine';
import { Cover } from './Cover';
import { useGame } from './game';
import { IconBook, IconCards, IconCheck, IconChevron, IconFlame, IconMic, IconMoon, IconNext, IconSun, Wordmark } from './Icons';
import { resolveTheme } from './theme';
import { useDaily } from './useDaily';

interface Props {
  onOpen(ch: Chapter): void;
  onMission(ch: Chapter): void;
  onReview(): void;
}

const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

/** Aba Hoje: edição do dia com foco na leitura e jornada contínua da sessão. */
export function Today({ onOpen, onMission, onReview }: Props) {
  const game = useGame();
  const { plan, next, streak, week } = useDaily();
  const chapter = (id?: string) => game.pack.chapters.find((c) => c.id === id);

  const run = (s: DailyStep) => {
    const ch = chapter(s.chapterId);
    if (s.kind === 'review') onReview();
    else if (s.kind === 'read' && ch) onOpen(ch);
    else if (s.kind === 'mission' && ch) onMission(ch);
  };
  const pending = plan.steps.find((s) => !s.complete && (s.kind === 'review' || s.chapterId));
  const left = Math.max(1, Math.round(plan.minutes * (1 - plan.progress)));
  const date = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const pct = Math.round((plan.steps.length ? plan.progress : 1) * 100);
  const isOled = resolveTheme(game.settings.theme ?? 'system') === 'oled';
  const toggleTheme = () => void game.updateSettings({ theme: isOled ? 'light' : 'oled' });

  const title = !plan.steps.length ? 'Tudo em dia'
    : plan.complete ? 'Sessão concluída'
      : plan.progress > 0 ? 'Continue de onde parou' : 'Sessão de hoje';
  const subtitle = !plan.steps.length ? 'Nenhuma revisão vence agora. Volte amanhã.'
    : plan.complete ? 'As palavras de hoje voltam no momento certo.'
      : `${plan.progress > 0 ? 'Faltam cerca de' : 'Estimativa de'} ${left} min`;

  return (
    <div className="screen pad-tabs page-in">
      <header className="masthead">
        <div className="flex items-center justify-between gap-3">
          <Wordmark size={26} />
          <div className="flex items-center gap-1.5">
            {streak > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-sun/30 bg-sun-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-sun-ink"
                title="Dias seguidos de estudo"
              >
                <IconFlame size={13} className="text-sun" />
                {streak} {streak === 1 ? 'dia' : 'dias'}
              </span>
            )}
            <button
              className="icon-btn h-9 w-9"
              onClick={toggleTheme}
              aria-label={isOled ? 'Mudar para modo Papel (claro)' : 'Ativar modo noturno OLED'}
              title={isOled ? 'Modo Papel' : 'Modo noturno OLED'}
            >
              {isOled ? <IconSun size={18} /> : <IconMoon size={18} />}
            </button>
          </div>
        </div>
        <div className="mt-5 border-b border-line pb-4">
          <div className="eyebrow first-letter:uppercase">{date}</div>
          <h1 className="display-title mt-1 text-[2rem] leading-[1.1]">{title}</h1>
          <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
        </div>
      </header>

      <div className="flex flex-col gap-5 px-4 pt-2 sm:px-6">
        {/* Bloco editorial da sessão diária */}
        <section className="card p-5">
          <div className="flex items-baseline justify-between gap-3">
            <div className="eyebrow">Roteiro diário</div>
            <span className="text-xs font-medium tabular-nums text-muted">
              {plan.steps.filter((s) => s.complete).length} de {plan.steps.length || 1} {plan.steps.length === 1 ? 'etapa' : 'etapas'}
            </span>
          </div>

          <div className="mt-1.5 flex items-baseline justify-between gap-3">
            <span className="font-serif text-[2rem] font-semibold leading-none tabular-nums tracking-[-0.03em] text-ink">{pct}%</span>
            <span className="text-xs text-muted">{plan.complete ? 'Meta cumprida' : `~${left} min restantes`}</span>
          </div>

          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper-deep">
            <div
              className="h-full rounded-full bg-brand transition-[width] duration-700 ease-out"
              style={{ width: `${Math.min(100, pct)}%` }}
            />
          </div>

          <div className="mt-3.5 grid grid-cols-7 gap-1.5" aria-label="Dias de estudo nesta semana">
            {week.map((d, i) => (
              <span
                key={d.day}
                className={`flex h-7 items-center justify-center rounded-lg text-[10.5px] font-semibold transition-colors ${
                  d.active
                    ? 'bg-brand text-[#fcfbf7]'
                    : d.today
                      ? 'border border-brand/60 bg-brand-50/70 text-brand'
                      : d.future
                        ? 'text-faint/60'
                        : 'bg-paper-deep/80 text-faint'
                }`}
              >
                {WEEKDAYS[i]}
              </span>
            ))}
          </div>

          {plan.steps.length > 0 && (
            <ol className="mt-5 flex flex-col">
              {plan.steps.map((s, i) => (
                <StepRow
                  key={s.kind}
                  n={i + 1}
                  step={s}
                  ch={chapter(s.chapterId)}
                  onRun={() => run(s)}
                  current={s === pending}
                  last={i === plan.steps.length - 1}
                />
              ))}
            </ol>
          )}

          {pending ? (
            <button className="btn-primary mt-4 w-full" onClick={() => run(pending)}>
              {plan.progress > 0 ? 'Continuar sessão' : 'Começar sessão'} <IconNext size={16} />
            </button>
          ) : next ? (
            <button className="btn-ghost mt-4 w-full" onClick={() => onOpen(next)}>
              Ler mais uma cena <IconNext size={16} />
            </button>
          ) : null}
        </section>

        {/* Destaque literário do capítulo atual */}
        {next && (
          <div>
            <div className="mb-2 flex items-baseline justify-between px-1">
              <span className="eyebrow">
                {game.progress.current?.chapterId === next.id ? 'Leitura em andamento' : 'Próxima leitura'}
              </span>
              <span className="text-xs font-medium tabular-nums text-muted">
                {next.cefr} · Kapitel {String(next.index + 1).padStart(2, '0')}
              </span>
            </div>
            <button onClick={() => onOpen(next)} className="card-interactive group w-full overflow-hidden text-left">
              <div className="relative">
                <Cover chapter={next} className="aspect-[2.1/1] w-full" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-ink/30 to-transparent" />
              </div>
              <div className="flex items-center gap-4 p-4 sm:p-5">
                <div className="min-w-0 flex-1">
                  <div className="font-serif text-[1.35rem] font-semibold leading-tight tracking-[-0.02em] text-ink">
                    {next.title}
                  </div>
                  <div className="mt-1 text-xs text-muted">
                    {next.new_lemmas.length} palavras novas · {next.scenes.length} {next.scenes.length === 1 ? 'cena' : 'cenas'}
                  </div>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand transition-transform duration-200 group-hover:translate-x-0.5">
                  <IconChevron size={18} />
                </span>
              </div>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function StepRow({
  n, step, ch, onRun, current, last,
}: {
  n: number; step: DailyStep; ch?: Chapter; onRun(): void; current: boolean; last: boolean;
}) {
  const { pack } = useGame();
  const Icon = step.kind === 'review' ? IconCards : step.kind === 'read' ? IconBook : IconMic;
  const npc = ch?.voice_mission ? pack.npcs[ch.voice_mission.npc]?.name : undefined;
  const label = step.kind === 'review' ? 'Revisar palavras'
    : step.kind === 'read' ? `Ler: ${ch?.title ?? 'a história'}`
      : `Conversar com ${npc ?? 'um personagem'}`;
  const detail = step.kind === 'review' ? `${Math.min(step.done, step.target)} de ${step.target} cartões`
    : step.kind === 'read' ? `${Math.min(step.done, step.target)} de ${step.target} ${step.target === 1 ? 'cena' : 'cenas'}${ch ? ` · Kapitel ${ch.index + 1}` : ''}`
      : step.complete ? 'Missão cumprida' : `Missão do Kapitel ${(ch?.index ?? 0) + 1}`;
  const minutes = Math.max(1, Math.round(step.minutes));

  return (
    <li className="relative">
      {!last && (
        <span
          aria-hidden="true"
          className={`absolute left-[13px] top-9 bottom-0 w-px ${step.complete ? 'bg-brand/35' : 'bg-line'}`}
        />
      )}
      <button
        onClick={onRun}
        disabled={!ch && step.kind !== 'review'}
        className={`group flex w-full items-start gap-3.5 rounded-xl px-1.5 py-2.5 text-left transition-colors ${
          current ? 'bg-paper/75' : 'hover:bg-paper/50'
        }`}
      >
        <span
          className={`relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-colors ${
            step.complete
              ? 'bg-brand text-[#fcfbf7]'
              : current
                ? 'border-2 border-sun bg-sun-50 text-sun-ink'
                : 'border border-line-strong bg-card text-muted'
          }`}
        >
          {step.complete ? <IconCheck size={14} strokeWidth={2.3} /> : n}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`flex items-center gap-1.5 text-sm font-semibold ${step.complete ? 'text-muted line-through decoration-line-strong' : 'text-ink'}`}>
            <Icon size={14} className={current ? 'shrink-0 text-sun' : 'shrink-0 text-faint'} />
            <span className="truncate">{label}</span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">{detail}</span>
        </span>
        <span className="mt-0.5 shrink-0 text-[11px] font-medium tabular-nums text-faint">{minutes} min</span>
      </button>
    </li>
  );
}
