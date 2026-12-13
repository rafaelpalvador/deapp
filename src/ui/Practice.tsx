import { useMemo, useState } from 'react';
import { npcPortraitUrl } from '../art/portrait';
import { knownAfter, type Chapter } from '../engine';
import type { BlitzMode } from './Blitz';
import { useGame } from './game';
import { IconCards, IconCheck, IconChevron, IconMic, IconNext, IconRepeat, IconSparkle, IconSpeaker, IconText, IconUser } from './Icons';
import { MICRO_MIN_QUEUE, microQueue } from './Micro';
import { useDaily } from './useDaily';

interface Props {
  onReview(): void;
  onMission(ch: Chapter): void;
  onMicro(ch: Chapter): void;
  onBlitz(mode: BlitzMode): void;
  onCharacters(): void;
}

/** Aba Praticar: Blitz-Training 60s, flashcards, reciclagem, personagens e conversas. */
export function Practice({ onReview, onMission, onMicro, onBlitz, onCharacters }: Props) {
  const game = useGame();
  const { due, next } = useDaily();
  const known = useMemo(
    () => (next && next.index > 0 ? knownAfter(game.pack, next.index - 1, game.profile) : null),
    [game.pack, next, game.profile],
  );
  const recycle = useMemo(() => (known ? microQueue(game.memories.values(), known) : []), [game.memories, known]);
  const missions = game.pack.chapters
    .filter((c) => c.voice_mission && game.isCompleted(c))
    .sort((a, b) => Number(game.isMissionDone(a)) - Number(game.isMissionDone(b)) || b.index - a.index);
  const [all, setAll] = useState(false);
  const pendingCount = missions.filter((c) => !game.isMissionDone(c)).length;
  const shown = all ? missions : missions.slice(0, pendingCount + 4);

  return (
    <div className="screen pad-tabs page-in">
      <header className="masthead">
        <div className="pb-4">
          <div className="eyebrow">Treino ativo · Alemão vivo</div>
          <h1 className="display-title mt-1 text-[2rem] leading-[1.1]">Praticar</h1>
          <p className="mt-1.5 text-sm text-muted">Desafios rápidos de 60s, memória espaçada e conversas em Leipzig</p>
        </div>
        <div className="bauhaus-rule" aria-hidden="true"><span /><span /><span /><span /></div>
      </header>

      <div className="flex flex-col gap-5 px-4 pt-2 sm:px-6">
        {/* Blitz-Training (60s) */}
        <section>
          <div className="mb-2.5 flex items-baseline justify-between px-1">
            <span className="eyebrow flex items-center gap-1.5 text-sun-ink">
              <IconSparkle size={12} className="text-sun" /> Blitz-Training · 60s
            </span>
            <span className="text-xs text-muted">Ritmo rápido</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              onClick={() => onBlitz('gender')}
              className="card-interactive flex items-center gap-3 p-4 text-left sm:flex-col sm:items-start"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-paper-deep">
                <span className="flex gap-1">
                  <span className="h-2 w-2 rounded-full bg-masc" />
                  <span className="h-2 w-2 rounded-full bg-crimson" />
                  <span className="h-2 w-2 rounded-full bg-brand" />
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-serif text-base font-semibold text-ink">Der · Die · Das</span>
                <span className="mt-0.5 block text-xs text-muted">Gênero com áudio e combo</span>
              </span>
              <IconChevron size={16} className="shrink-0 text-faint sm:hidden" />
            </button>

            <button
              onClick={() => onBlitz('sentence')}
              className="card-interactive flex items-center gap-3 p-4 text-left sm:flex-col sm:items-start"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sun-50 text-sun-ink">
                <IconText size={19} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-serif text-base font-semibold text-ink">Satzbau</span>
                <span className="mt-0.5 block text-xs text-muted">Ordem das palavras alemã</span>
              </span>
              <IconChevron size={16} className="shrink-0 text-faint sm:hidden" />
            </button>

            <button
              onClick={() => onBlitz('listening')}
              className="card-interactive flex items-center gap-3 p-4 text-left sm:flex-col sm:items-start"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-masc-50 text-masc">
                <IconSpeaker size={19} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-serif text-base font-semibold text-ink">Hör-Blitz</span>
                <span className="mt-0.5 block text-xs text-muted">Escuta ativa das cenas</span>
              </span>
              <IconChevron size={16} className="shrink-0 text-faint sm:hidden" />
            </button>
          </div>
        </section>

        {/* Revisão de Flashcards */}
        <section className="card overflow-hidden p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="eyebrow flex items-center gap-1.5 text-brand">
                <IconCards size={13} /> Revisão espaçada
              </div>
              <h2 className="mt-1 font-serif text-[1.35rem] font-semibold leading-tight tracking-[-0.02em] text-ink">
                {due > 0 ? `${due} ${due === 1 ? 'palavra para revisar' : 'palavras para revisar'}` : 'Memória em dia'}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {due > 0
                  ? 'Frases reais dos capítulos que você já leu.'
                  : 'Os cartões retornam automaticamente quando a retenção começar a cair.'}
              </p>
            </div>
            {due > 0 && (
              <span className="flex h-11 min-w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 px-2.5 font-serif text-xl font-semibold tabular-nums text-brand">
                {due}
              </span>
            )}
          </div>
          <button
            onClick={onReview}
            disabled={game.memories.size === 0}
            className={`${due > 0 ? 'btn-primary' : 'btn-ghost'} mt-4 w-full`}
          >
            {due > 0 ? 'Abrir flashcards' : 'Ver fila de revisão'} <IconNext size={16} />
          </button>
        </section>

        {/* Microcena de reciclagem */}
        {next && next.index > 0 && (
          <section className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="eyebrow flex items-center gap-1.5 text-sun-ink">
                  <IconRepeat size={13} className="text-sun" /> Reciclagem em contexto
                </div>
                <h2 className="mt-1 font-serif text-lg font-semibold leading-snug text-ink">Microcena rápida</h2>
                <p className="mt-0.5 text-sm text-muted">
                  {recycle.length >= MICRO_MIN_QUEUE
                    ? `Leitura de 1 minuto trazendo de volta ${recycle.length} palavras que estão escapando.`
                    : 'Fica disponível quando pelo menos 5 palavras precisarem de reforço.'}
                </p>
              </div>
              {recycle.length >= MICRO_MIN_QUEUE && (
                <button onClick={() => onMicro(next)} className="btn-ochre shrink-0 px-4 text-xs">
                  Ler
                </button>
              )}
            </div>
            {recycle.length > 0 && (
              <ul className="mt-3.5 flex flex-wrap gap-1.5 border-t border-line/80 pt-3">
                {recycle.slice(0, 10).map((q) => (
                  <li key={q.id} className="rounded-lg border border-sun/30 bg-sun-50/80 px-2.5 py-0.5 font-serif text-sm text-ink">
                    {q.id}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Dossiê de Personagens */}
        <button onClick={onCharacters} className="card-interactive flex items-center gap-3.5 p-4 text-left">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand">
            <IconUser size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">Leipziger Gesichter</span>
            <span className="block truncate text-xs text-muted">Dossiê dos personagens, afinidade Sie → du e Kaffeepause</span>
          </span>
          <IconChevron size={17} className="shrink-0 text-faint" />
        </button>

        {/* Conversas com personagens */}
        <section>
          <div className="mb-2.5 flex items-baseline justify-between px-1">
            <h2 className="font-serif text-xl font-semibold tracking-[-0.015em] text-ink">Conversas</h2>
            {missions.length > 0 && (
              <span className="text-xs font-medium tabular-nums text-muted">
                {missions.length - pendingCount}/{missions.length} concluídas
              </span>
            )}
          </div>

          {missions.length === 0 ? (
            <div className="panel p-5 text-sm text-muted">
              Cada capítulo concluído desbloqueia uma conversa prática com um personagem da história.
            </div>
          ) : (
            <ul className="panel divide-y divide-line/80">
              {shown.map((ch) => {
                const ok = game.isMissionDone(ch);
                const npc = game.pack.npcs[ch.voice_mission!.npc];
                const npcName = npc?.name ?? ch.voice_mission!.npc;
                return (
                  <li key={ch.id}>
                    <button
                      onClick={() => onMission(ch)}
                      className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-paper/55"
                    >
                      {npc ? (
                        <img src={npcPortraitUrl(npc)} alt="" className="h-10 w-10 shrink-0 rounded-xl ring-1 ring-line" />
                      ) : (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 font-serif text-sm font-semibold text-brand">
                          {npcName.slice(0, 1)}
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-ink">{npcName}</span>
                          {ok ? (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-brand">
                              <IconCheck size={12} /> cumprida
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sun-ink">
                              <IconMic size={11} /> pendente
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted">
                          Kapitel {String(ch.index + 1).padStart(2, '0')} · {ch.title}
                        </span>
                      </span>
                      <IconChevron size={17} className="shrink-0 text-faint" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {shown.length < missions.length && (
            <div className="mt-3 flex justify-center">
              <button className="btn-ghost text-xs" onClick={() => setAll(true)}>
                Mostrar todas as {missions.length} conversas
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
