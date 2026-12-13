import type { Progression } from '../engine';
import { IconSparkle } from './Icons';

interface Props {
  progression: Progression;
  onDismiss(): void;
}

/** Celebração discreta e editorial quando o jogador sobe de Stufe. */
export function LevelUpModal({ progression, onDismiss }: Props) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Stufe ${progression.level} alcançado`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-5 backdrop-blur-xs"
      onClick={onDismiss}
    >
      <div
        className="sheet-in card w-full max-w-sm overflow-hidden p-6 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bauhaus-rule mb-5" aria-hidden="true"><span /><span /><span /><span /></div>

        <div className="mx-auto flex h-16 w-16 flex-col items-center justify-center rounded-2xl bg-brand text-[#fcfbf7] shadow-lg">
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] opacity-80">Stufe</span>
          <span className="font-serif text-3xl font-semibold leading-none tabular-nums">{progression.level}</span>
        </div>

        <div className="eyebrow mt-4 flex items-center justify-center gap-1.5 text-sun-ink">
          <IconSparkle size={12} className="text-sun" /> Stufe aufgestiegen!
        </div>
        <h2 className="display-title mt-1 text-2xl">{progression.rank.titleDe}</h2>
        <p className="mt-1 text-sm text-muted">{progression.rank.subtitlePt}</p>

        <div className="mt-4 flex items-center justify-center gap-2 text-xs font-semibold">
          <span className="rounded-lg bg-brand-50 px-2.5 py-1 text-brand tabular-nums">{progression.xp} XP</span>
          <span className="rounded-lg bg-paper-deep px-2.5 py-1 text-ink-soft">{progression.cefrTag}</span>
        </div>

        <button className="btn-primary mt-6 w-full" onClick={onDismiss}>
          Weiter lernen
        </button>
      </div>
    </div>
  );
}
