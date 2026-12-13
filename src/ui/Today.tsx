import { useMemo } from 'react';
import { dayKey, wordOfTheDay, type Chapter, type DailyStep } from '../engine';
import { tts } from '../voice/tts';
import type { BlitzMode } from './Blitz';
import { Cover } from './Cover';
import { useGame } from './game';
import { IconBook, IconCards, IconCheck, IconChevron, IconFlame, IconMic, IconMoon, IconNext, IconSparkle, IconSpeaker, IconSun, Wordmark } from './Icons';
import { resolveTheme } from './theme';
import { useDaily } from './useDaily';
import { useProgression } from './useProgression';

interface Props {
  onOpen(ch: Chapter): void;
  onMission(ch: Chapter): void;
  onReview(): void;
  onBlitz(mode: BlitzMode): void;
}

const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const GENDER_TEXT = { m: 'text-masc', f: 'text-crimson', n: 'text-brand' } as const;

/** Aba Hoje: edição do dia com nível (Stufe), roteiro, Palavra do Dia, Blitz 60s e próxima leitura. */
export function Today({ onOpen, onMission, onReview, onBlitz }: Props) {
  const game = useGame();
  const { plan, next, streak, week } = useDaily();
  const { progression } = useProgression();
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

  const upTo = useMemo(() => {
    const ids = new Set([...(game.progress.completed ?? []), game.progress.current?.chapterId]);
    return Math.max(0, ...game.pack.chapters.filter((c) => ids.has(c.id)).map((c) => c.index));
  }, [game.progress, game.pack]);

  const wod = useMemo(
    () => wordOfTheDay(game.pack, game.memories, upTo, dayKey(Date.now())),
    [game.pack, game.memories, upTo],
  );

  const title = !plan.steps.length ? 'Alles erledigt'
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
        <div className="mt-5 pb-4">
          <div className="eyebrow first-letter:uppercase">{date}</div>
          <h1 className="display-title mt-1 text-[2rem] leading-[1.1]">{title}</h1>
          <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
        </div>
        <div className="bauhaus-rule" aria-hidden="true"><span /><span /><span /><span /></div>
      </header>

      <div className="flex flex-col gap-5 px-4 pt-2 sm:px-6">
        {/* Faixa compacta de Nível (Stufe & XP) */}
        <section className="card flex items-center gap-3.5 px-4 py-3">
          <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-brand text-[#fcfbf7]">
            <span className="text-[8px] font-bold uppercase tracking-[0.14em] opacity-80">Stufe</span>
            <span className="font-serif text-base font-semibold leading-none tabular-nums">{progression.level}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="truncate font-semibold text-ink">
                {progression.rank.titleDe} <span className="font-normal text-muted">· {progression.cefrTag}</span>
              </span>
              <span className="shrink-0 tabular-nums text-muted">+{progression.xpNeededForNext} XP</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper-deep">
              <div
                className="h-full rounded-full bg-brand transition-[width] duration-700 ease-out"
                style={{ width: `${Math.max(4, progression.levelProgress * 100)}%` }}
              />
            </div>
          </div>
        </section>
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

        {/* Atalho rápido de dopamina saudável: 60s Der·Die·Das Blitz */}
        <button
          onClick={() => onBlitz('gender')}
          className="card-interactive flex items-center gap-3.5 p-4 text-left"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-paper-deep">
            <span className="flex gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-masc" />
              <span className="h-2.5 w-2.5 rounded-full bg-crimson" />
              <span className="h-2.5 w-2.5 rounded-full bg-brand" />
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="eyebrow flex items-center gap-1 text-sun-ink"><IconSparkle size={11} className="text-sun" /> Treino rápido · 60s</span>
            <span className="mt-0.5 block font-serif text-base font-semibold text-ink">Der · Die · Das Blitz</span>
            <span className="block truncate text-xs text-muted">10 substantivos da sua leitura para fixar gênero</span>
          </span>
          <IconChevron size={17} className="shrink-0 text-faint" />
        </button>

        {/* Wort des Tages — Palavra do Dia */}
        {wod && (
          <section className="card p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="eyebrow">Wort des Tages</div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-serif text-[1.45rem] font-semibold leading-tight tracking-[-0.02em] text-ink">
                    {wod.article && wod.gender && (
                      <span className={`mr-1.5 font-normal ${GENDER_TEXT[wod.gender]}`}>{wod.article}</span>
                    )}
                    {wod.lemma}
                  </span>
                  {wod.visual && <span className="text-lg">{wod.visual}</span>}
                </div>
                {wod.native && <div className="mt-0.5 text-sm text-muted">{wod.native}</div>}
              </div>
              <button
                className="icon-btn bg-brand-50 text-brand hover:bg-brand-100"
                onClick={() => void tts().speak(wod.article ? `${wod.article} ${wod.lemma}` : wod.lemma, { rate: 0.92 })}
                aria-label="Ouvir palavra do dia"
              >
                <IconSpeaker size={18} />
              </button>
            </div>
            {wod.example && (
              <button
                onClick={() => void tts().speak(wod.example!, { rate: 0.92 })}
                className="mt-3 block w-full rounded-xl bg-paper/80 px-3.5 py-2.5 text-left font-serif text-sm leading-relaxed text-ink-soft transition-colors hover:bg-paper-deep/70"
              >
                „{wod.example}“
              </button>
            )}
          </section>
        )}

        {/* Destaque literário do capítulo atual */}
        {next && (
          <div>
            <div className="mb-2 flex items-baseline justify-between px-1">
              <span className="eyebrow">
                {game.progress.current?.chapterId === next.id ? 'Leitura em andamento' : 'Próxima estação'}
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
