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
    <aside className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-xl rounded-t-2xl border border-stone-200 bg-white px-5 pb-6 pt-4 shadow-2xl">
      <div className="flex items-start gap-3">
        <div className="text-5xl leading-none">{hints.visual ?? '·'}</div>
        <div className="flex-1">
          <div className="font-serif text-xl">{selection.surface}</div>
          {selection.level === 2 && (
            <div className={`text-sm ${gender ? GENDER_COLOR[gender] : 'text-stone-500'}`}>
              {selection.surface.toLowerCase() !== headword.toLowerCase() ? headword : gender ? ARTICLE[gender] : ''}
            </div>
          )}
        </div>
        <button className="rounded-full px-2 text-stone-400" onClick={() => onSpeak(entry?.pos === 'chunk' ? selection.lemma : selection.surface)} aria-label="Ouvir">🔊</button>
        <button className="rounded-full px-2 text-stone-400" onClick={onClose} aria-label="Fechar">✕</button>
      </div>
      {selection.level === 2 ? (
        <p className="mt-3 font-serif text-lg text-stone-700">{hints.mono ? plain(hints.mono) : '—'}</p>
      ) : (
        <p className="mt-3 text-sm text-stone-400">Toque de novo para uma explicação em alemão. Segure a palavra para ver a tradução.</p>
      )}
    </aside>
  );
}
