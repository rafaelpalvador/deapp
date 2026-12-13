import { useMemo } from 'react';
import { npcPortraitUrl } from '../art/portrait';
import type { Chapter } from '../engine';
import { useGame } from './game';
import { IconBack, IconCheck, IconMic } from './Icons';

interface Props {
  onBack(): void;
  onMission(ch: Chapter): void;
}

/** Dossiê de personagens encontrados em Leipzig (afinidade Sie → du e atalho para conversar). */
export function Characters({ onBack, onMission }: Props) {
  const game = useGame();

  const entries = useMemo(() => {
    const unlockedIds = new Set(
      game.pack.chapters.filter((c) => game.isUnlocked(c) || game.isCompleted(c)).map((c) => c.id),
    );
    const byNpc = new Map<string, Chapter[]>();
    for (const ch of game.pack.chapters) {
      if (!ch.voice_mission) continue;
      if (!unlockedIds.has(ch.id)) continue;
      const list = byNpc.get(ch.voice_mission.npc) ?? [];
      list.push(ch);
      byNpc.set(ch.voice_mission.npc, list);
    }
    return Object.values(game.pack.npcs)
      .filter((npc) => byNpc.has(npc.id))
      .map((npc) => {
        const chapters = byNpc.get(npc.id)!;
        const doneCount = chapters.filter((c) => game.isMissionDone(c)).length;
        const aff = (game.progress.affinity?.[npc.id] ?? 0) + doneCount;
        const latestCompleted = [...chapters].reverse().find((c) => game.isCompleted(c));
        return { npc, chapters, doneCount, aff, latestCompleted, portrait: npcPortraitUrl(npc) };
      });
  }, [game]);

  return (
    <div className="screen page-in">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="Voltar"><IconBack size={21} /></button>
        <div className="min-w-0 flex-1">
          <div className="eyebrow">Leipziger Gesichter</div>
          <h1 className="font-serif text-[1.05rem] font-semibold leading-tight text-ink">Personagens</h1>
        </div>
        <span className="text-xs font-semibold tabular-nums text-muted">{entries.length}</span>
      </header>

      <main className="pad-bottom flex flex-col gap-3.5 px-4 pt-5 sm:px-6">
        <p className="px-1 text-sm text-muted">
          Quem você conhece em Leipzig ao longo da história. Conclua capítulos e conversas para aumentar a proximidade (<span className="font-serif italic">Sie → du</span>).
        </p>

        {entries.length === 0 ? (
          <div className="card p-5 text-sm text-muted">
            Leia o primeiro capítulo para começar a conhecer os moradores de Leipzig.
          </div>
        ) : (
          entries.map(({ npc, chapters, doneCount, aff, latestCompleted, portrait }) => {
            const register = aff >= 3 ? 'du · próximo' : aff >= 1 ? 'Sie · amigável' : 'Sie · formal';
            const fill = Math.min(100, Math.round((aff / 4) * 100));
            return (
              <section key={npc.id} className="card p-4">
                <div className="flex items-start gap-3.5">
                  <img src={portrait} alt="" className="h-14 w-14 shrink-0 rounded-2xl ring-1 ring-line" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="truncate font-serif text-lg font-semibold text-ink">{npc.name}</h2>
                      <span className="shrink-0 rounded-md bg-paper-deep px-2 py-0.5 text-[10.5px] font-semibold text-muted">
                        {register}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">{npc.persona}</p>
                    <div className="mt-2.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-deep">
                        <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${Math.max(12, fill)}%` }} />
                      </div>
                      <span className="text-[11px] tabular-nums text-faint">
                        {doneCount}/{chapters.length} {chapters.length === 1 ? 'conversa' : 'conversas'}
                      </span>
                    </div>
                  </div>
                </div>

                {latestCompleted && (
                  <div className="mt-3.5 flex items-center justify-between border-t border-line/80 pt-3">
                    <span className="text-xs text-muted">
                      Kapitel {String(latestCompleted.index + 1).padStart(2, '0')} · {latestCompleted.title}
                    </span>
                    <button
                      onClick={() => onMission(latestCompleted)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand transition-colors hover:bg-brand-100"
                    >
                      {game.isMissionDone(latestCompleted) ? <IconCheck size={13} /> : <IconMic size={13} />}
                      Kaffeepause
                    </button>
                  </div>
                )}
              </section>
            );
          })
        )}
      </main>
    </div>
  );
}
