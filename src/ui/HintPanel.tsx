import { IconClose, IconSpeaker } from './Icons';
import { useGame } from './game';

export interface Selection {
  key: string;
  lemma: string;
  surface: string;
  level: 1 | 2;
}

const ARTICLE = { m: 'der', f: 'die', n: 'das' } as const;
const GENDER_BADGE = {
  m: 'bg-[#e6eef4] text-[#1f5578]',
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
}

/** Nota de margem / glossário editorial: toque 1 = pista visual, toque 2 = definição em alemão. */
export function HintPanel({ selection, onClose, onSpeak }: Props) {
  const { pack } = useGame();
  const entry = pack.lexicon[selection.lemma];
  const hints = entry?.hints ?? {};
  const gender = entry?.pos === 'noun' ? entry.gender : undefined;
  const headword = gender ? `${ARTICLE[gender]} ${entry!.lemma}` : selection.lemma;

  return (
    <aside
      className="sheet-in fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[42rem] rounded-t-3xl border-t border-x border-line-strong/80 bg-card px-5 pt-2.5 shadow-[0_-14px_40px_-14px_rgba(24,22,20,0.2)]"
      style={{ paddingBottom: 'calc(var(--sab) + 1.35rem)' }}
    >
      <div className="mx-auto mb-3.5 h-1 w-9 rounded-full bg-line-strong/80" />
      <div className="flex items-center gap-3.5">
        <div className="flex h-13 min-w-13 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-line bg-paper px-2 text-2xl leading-none">
          {hints.visual ?? '·'}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="truncate font-serif text-[1.5rem] font-semibold leading-tight tracking-[-0.02em] text-ink">
              {selection.surface}
            </span>
            {selection.level === 2 && gender && (
              <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${GENDER_BADGE[gender]}`}>
                {ARTICLE[gender]}
              </span>
            )}
          </div>
          {selection.level === 2 && selection.surface.toLowerCase() !== headword.toLowerCase() && (
            <div className="mt-0.5 text-xs font-medium text-muted">
              {headword}
            </div>
          )}
        </div>
        <button
          className="icon-btn bg-brand-50 text-brand hover:bg-brand-100"
          onClick={() => onSpeak(entry?.pos === 'chunk' ? selection.lemma : selection.surface)}
          aria-label="Ouvir"
        >
          <IconSpeaker size={19} />
        </button>
        <button className="icon-btn" onClick={onClose} aria-label="Fechar">
          <IconClose size={19} />
        </button>
      </div>

      {selection.level === 2 ? (
        <p className="editorial-prose mt-3.5 border-t border-line/80 pt-3 text-[1.12rem] leading-relaxed text-ink">
          {hints.mono ? plain(hints.mono) : '—'}
        </p>
      ) : (
        <p className="mt-3.5 border-t border-line/80 pt-3 text-xs leading-relaxed text-muted">
          Toque de novo na palavra para ler a explicação em alemão, ou <span className="font-medium text-ink-soft">segure</span> para ver a tradução.
        </p>
      )}
    </aside>
  );
}
