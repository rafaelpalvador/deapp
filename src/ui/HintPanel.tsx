import { IconClose, IconSpeaker } from './Icons';
import { useGame } from './game';

export interface Selection {
  key: string;
  lemma: string;
  surface: string;
  level: 1 | 2;
}

const ARTICLE = { m: 'der', f: 'die', n: 'das' } as const;
const GENDER_COLOR = { m: 'text-sky-700', f: 'text-rose-700', n: 'text-emerald-700' } as const;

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

/** "Margem" da escada de dedução: toque 1 = pista visual, toque 2 = definição em alemão. */
export function HintPanel({ selection, onClose, onSpeak }: Props) {
  const { pack } = useGame();
  const entry = pack.lexicon[selection.lemma];
  const hints = entry?.hints ?? {};
  const gender = entry?.pos === 'noun' ? entry.gender : undefined;
  const headword = gender ? `${ARTICLE[gender]} ${entry!.lemma}` : selection.lemma;

  return (
    <aside
      className="sheet-in fixed inset-x-0 bottom-0 z-20 mx-auto max-w-2xl rounded-t-3xl border border-line bg-card px-5 pt-2 shadow-[0_-8px_30px_rgba(31,27,22,0.12)]"
      style={{ paddingBottom: 'calc(var(--sab) + 1.25rem)' }}
    >
      <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
      <div className="flex items-center gap-3">
        <div className="flex h-14 min-w-14 shrink-0 items-center justify-center whitespace-nowrap rounded-2xl bg-paper px-2 text-3xl leading-none">{hints.visual ?? '·'}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-serif text-2xl font-medium">{selection.surface}</div>
          {selection.level === 2 && (
            <div className={`text-sm font-medium ${gender ? GENDER_COLOR[gender] : 'text-muted'}`}>
              {selection.surface.toLowerCase() !== headword.toLowerCase() ? headword : gender ? ARTICLE[gender] : ''}
            </div>
          )}
        </div>
        <button className="icon-btn bg-brand-50 text-brand" onClick={() => onSpeak(entry?.pos === 'chunk' ? selection.lemma : selection.surface)} aria-label="Ouvir"><IconSpeaker /></button>
        <button className="icon-btn" onClick={onClose} aria-label="Fechar"><IconClose /></button>
      </div>
      {selection.level === 2 ? (
        <p className="mt-3 font-serif text-lg leading-relaxed text-ink">{hints.mono ? plain(hints.mono) : '—'}</p>
      ) : (
        <p className="mt-3 text-sm text-muted">Toque de novo para uma explicação em alemão. Segure a palavra para ver a tradução.</p>
      )}
    </aside>
  );
}
