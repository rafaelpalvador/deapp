import { useMemo } from 'react';
import { splitCompound } from '../engine';
import { IconClose, IconSpeaker } from './Icons';
import { useGame } from './game';

export interface Selection {
  key: string;
  lemma: string;
  surface: string;
  level: 1 | 2 | 3;
}

const ARTICLE = { m: 'der', f: 'die', n: 'das' } as const;
const GENDER_BADGE = {
  m: 'bg-masc-50 text-masc',
  f: 'bg-crimson-50 text-crimson',
  n: 'bg-brand-50 text-brand',
} as const;

/** Tira as marcações do texto-fonte (@Nome, {forma|lema}, [[g:...]]). */
export function plain(text: string): string {
  return text
    .replace(/\[\[g:[^\]]+\]\]/g, '')
    .replace(/\{([^|{}]+)\|[^{}]+\}/g, '$1')
    .replace(/@([\p{L}\p{N}_-]+)/gu, (_, n: string) => n.replace(/_/g, ' '))
    .trim();
}

interface Props {
  selection: Selection;
  onClose(): void;
  onSpeak(text: string): void;
  onReveal?(level: 2 | 3): void;
}

/**
 * Nota de margem / glossário editorial:
 * Toque 1 = pista visual; Toque 2 = artigo + composto + definição em alemão; Nível 3 = tradução em pt-BR.
 */
export function HintPanel({ selection, onClose, onSpeak, onReveal }: Props) {
  const { pack } = useGame();
  const entry = pack.lexicon[selection.lemma];
  const hints = entry?.hints ?? {};
  const gender = entry?.pos === 'noun' ? entry.gender : undefined;
  const headword = gender ? `${ARTICLE[gender]} ${entry!.lemma}` : selection.lemma;
  const parts = useMemo(() => splitCompound(pack, selection.lemma), [pack, selection.lemma]);
  const speakText = gender ? headword : entry?.pos === 'chunk' ? selection.lemma : selection.surface;

  return (
    <aside
      className="sheet-in fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[42rem] rounded-t-3xl border-t border-x border-line-strong/80 bg-card px-5 pt-2.5 shadow-[0_-14px_40px_-14px_rgba(24,22,20,0.28)]"
      style={{ paddingBottom: 'calc(var(--sab) + 1.35rem)' }}
    >
      <div className="mx-auto mb-3.5 h-1 w-9 rounded-full bg-line-strong/80" />
      <div className="flex items-center gap-3.5">
        <div className="flex h-13 min-w-13 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-line bg-paper px-2 text-2xl leading-none">
          {hints.visual ?? '·'}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="truncate font-serif text-[1.48rem] font-semibold leading-tight tracking-[-0.02em] text-ink">
              {selection.surface}
            </span>
            {selection.level >= 2 && gender && (
              <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${GENDER_BADGE[gender]}`}>
                {ARTICLE[gender]}
              </span>
            )}
          </div>
          {selection.level >= 2 && (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
              {selection.surface.toLowerCase() !== headword.toLowerCase() && (
                <span className="font-medium text-ink-soft">{headword}</span>
              )}
              {entry?.pos === 'noun' && entry.plural && <span>Pl. die {entry.plural}</span>}
              {entry?.separable && (
                <span className="rounded bg-sun-50 px-1.5 py-0.5 font-medium text-sun-ink">
                  {entry.separable.prefix}·{entry.separable.base}
                </span>
              )}
            </div>
          )}
        </div>
        <button
          className="icon-btn bg-brand-50 text-brand hover:bg-brand-100"
          onClick={() => onSpeak(speakText)}
          aria-label="Ouvir"
        >
          <IconSpeaker size={19} />
        </button>
        <button className="icon-btn" onClick={onClose} aria-label="Fechar">
          <IconClose size={19} />
        </button>
      </div>

      {/* Decomposição de compostos alemães (Komposita) */}
      {selection.level >= 2 && parts && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl bg-paper/80 px-3 py-2 text-xs">
          <span className="eyebrow mr-1">Composto</span>
          {parts.map((p, i) => (
            <span key={i} className="inline-flex items-center gap-1">
              {i > 0 && <span className="text-faint">+</span>}
              <span className={`rounded-md px-2 py-0.5 font-serif text-sm font-medium ${
                i === parts.length - 1 && p.gender ? GENDER_BADGE[p.gender] : 'bg-card text-ink border border-line'
              }`}>
                {p.text}
              </span>
            </span>
          ))}
        </div>
      )}

      {selection.level >= 2 ? (
        <div className="mt-3 border-t border-line/80 pt-3">
          {hints.mono && <p className="editorial-prose text-[1.1rem] leading-relaxed text-ink">{plain(hints.mono)}</p>}
          {selection.level === 3 && hints.native && (
            <p className="mt-2 rounded-xl bg-sun-50/80 px-3 py-2 text-sm font-semibold text-sun-ink">
              {hints.native}
            </p>
          )}
          {selection.level === 2 && hints.native && onReveal && (
            <button
              onClick={() => onReveal(3)}
              className="mt-2.5 text-xs font-semibold text-muted underline decoration-line-strong underline-offset-4 hover:text-ink"
            >
              Ver tradução em português
            </button>
          )}
        </div>
      ) : (
        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-line/80 pt-3">
          {onReveal ? (
            <>
              <button onClick={() => onReveal(2)} className="chip border-brand/35 bg-brand-50 text-brand">
                Explicação em alemão
              </button>
              {hints.native && (
                <button onClick={() => onReveal(3)} className="chip">
                  Ver tradução
                </button>
              )}
            </>
          ) : (
            <p className="text-xs leading-relaxed text-muted">
              Toque de novo na palavra para ler em alemão, ou <span className="font-medium text-ink-soft">segure</span> para ver a tradução.
            </p>
          )}
        </div>
      )}
    </aside>
  );
}
