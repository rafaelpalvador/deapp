import type { Chapter, DailyStep } from '../engine';
import { Cover } from './Cover';
import { useGame } from './game';
import { IconBook, IconCards, IconCheck, IconChevron, IconFlame, IconMic } from './Icons';
import { useDaily } from './useDaily';

interface Props {
  onOpen(ch: Chapter): void;
  onMission(ch: Chapter): void;
  onReview(): void;
}

const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

/** Aba Hoje: um botão só. O app monta a sessão do dia e retoma de onde parou. */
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

  const title = !plan.steps.length ? 'Tudo em dia'
    : plan.complete ? 'Sessão completa!'
      : plan.progress > 0 ? 'Sessão em andamento' : 'Sua sessão de hoje';
  const subtitle = !plan.steps.length ? 'Nada vence hoje. Volte amanhã.'
    : plan.complete ? 'As palavras de hoje voltam na hora certa.'
      : `${plan.progress > 0 ? 'Faltam' : 'Cerca de'} ${left} min`;

  return (
    <div className="screen pad-tabs">
      <header className="px-5 pb-1" style={{ paddingTop: 'calc(var(--sat) + 1.25rem)' }}>
        <h1 className="font-serif text-[1.9rem] font-semibold leading-tight">Hoje</h1>
        <p className="text-sm text-muted first-letter:uppercase">{date}</p>
      </header>

      <div className="flex flex-col gap-4 px-4 pt-3 sm:px-5">
        <section className="card p-4">
          <div className="flex items-center gap-4">
            <Ring value={plan.steps.length ? plan.progress : 1} label={`${Math.round((plan.steps.length ? plan.progress : 1) * 100)}%`} />
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-xl font-semibold leading-tight">{title}</h2>
              <p className="text-sm text-muted">{subtitle}</p>
              <div className="mt-2.5 flex items-center gap-1.5" aria-label="Dias de estudo nesta semana">
                {week.map((d, i) => (
                  <span
                    key={d.day}
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold ${
                      d.active ? 'bg-brand text-white' : d.today ? 'border-2 border-brand/50 text-brand' : d.future ? 'text-faint/60' : 'bg-line/70 text-faint'
                    }`}
                  >
                    {WEEKDAYS[i]}
                  </span>
                ))}
                {streak > 1 && (
                  <span className="ml-1 inline-flex items-center gap-0.5 text-xs font-semibold text-amber-700">
                    <IconFlame size={14} /> {streak}
                  </span>
                )}
              </div>
            </div>
          </div>

          {plan.steps.length > 0 && (
            <ol className="mt-4 flex flex-col divide-y divide-line border-t border-line">
              {plan.steps.map((s, i) => (
                <StepRow key={s.kind} n={i + 1} step={s} ch={chapter(s.chapterId)} onRun={() => run(s)} current={s === pending} />
              ))}
            </ol>
          )}

          {pending ? (
            <button className="btn-primary mt-3 w-full" onClick={() => run(pending)}>
              {plan.progress > 0 ? 'Continuar sessão' : 'Começar'} <IconChevron size={16} />
            </button>
          ) : next ? (
            <button className="btn-ghost mt-3 w-full" onClick={() => onOpen(next)}>Ler mais uma cena</button>
          ) : null}
        </section>

        {next && (
          <button onClick={() => onOpen(next)} className="card group overflow-hidden text-left">
            <Cover chapter={next} className="aspect-[2/1] w-full" />
            <div className="flex items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="eyebrow">
                  {game.progress.current?.chapterId === next.id ? 'Em andamento' : 'Próximo capítulo'} · {next.cefr} · Kapitel {next.index + 1}
                </div>
                <div className="font-serif text-xl font-semibold leading-tight">{next.title}</div>
                <div className="text-sm text-muted">{next.new_lemmas.length} palavras novas</div>
              </div>
              <IconChevron className="text-faint" />
            </div>
          </button>
        )}
      </div>
    </div>
  );
}

function StepRow({ n, step, ch, onRun, current }: { n: number; step: DailyStep; ch?: Chapter; onRun(): void; current: boolean }) {
  const { pack } = useGame();
  const Icon = step.kind === 'review' ? IconCards : step.kind === 'read' ? IconBook : IconMic;
  const npc = ch?.voice_mission ? pack.npcs[ch.voice_mission.npc]?.name : undefined;
  const label = step.kind === 'review' ? 'Revisar palavras'
    : step.kind === 'read' ? `Ler: ${ch?.title ?? 'a história'}`
      : `Conversar com ${npc ?? 'um personagem'}`;
  const detail = step.kind === 'review' ? `${Math.min(step.done, step.target)} de ${step.target} cartões`
    : step.kind === 'read' ? `${Math.min(step.done, step.target)} de ${step.target} ${step.target === 1 ? 'cena' : 'cenas'}${ch ? ` · Kapitel ${ch.index + 1}` : ''}`
      : step.complete ? 'missão cumprida' : `missão do Kapitel ${(ch?.index ?? 0) + 1}`;
  const minutes = Math.max(1, Math.round(step.minutes));

  return (
    <li>
      <button onClick={onRun} className="flex w-full items-center gap-3 py-3 text-left" disabled={!ch && step.kind !== 'review'}>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
            step.complete ? 'bg-brand text-white' : current ? 'bg-sun text-white' : 'bg-line/70 text-muted'
          }`}
        >
          {step.complete ? <IconCheck size={16} /> : n}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`flex items-center gap-1.5 truncate text-sm font-semibold ${step.complete ? 'text-muted' : ''}`}>
            <Icon size={15} className="shrink-0 text-faint" /> <span className="truncate">{label}</span>
          </span>
          <span className="block truncate text-xs text-muted">{detail}</span>
        </span>
        <span className="shrink-0 text-xs tabular-nums text-faint">{minutes} min</span>
      </button>
    </li>
  );
}

function Ring({ value, label }: { value: number; label: string }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" className="stroke-line" />
        <circle
          cx="32" cy="32" r={r} fill="none" strokeWidth="7" strokeLinecap="round"
          className="stroke-brand transition-[stroke-dashoffset] duration-700"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, value))}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums">{label}</span>
    </div>
  );
}
