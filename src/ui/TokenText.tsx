import type { Sentence } from '../engine';
import { Word } from './Word';

interface Props {
  sentences: Sentence[];
  /** Prefixo das chaves de ocorrência (único por bloco de texto). */
  prefix: string;
  selectedKey?: string | null;
  /** Sublinhar esta ocorrência? */
  underline?(lemma: string, key: string): boolean;
  highlightSentence?: number | null;
  onTap(key: string, lemma: string, surface: string): void;
  onHoldStart(lemma: string, x: number, y: number): void;
  onHoldEnd(): void;
}

/** Texto anotado com palavras clicáveis (toque = dica, segurar = tradução). */
export function TokenText({ sentences, prefix, selectedKey, underline, highlightSentence, onTap, onHoldStart, onHoldEnd }: Props) {
  return (
    <>
      {sentences.map((s, si) => (
        <span key={si} className={highlightSentence === si ? 'rounded-md bg-brand-50/95 px-0.5' : ''}>
          {s.tokens.map((t, ti) => {
            const space = t.ws ? ' ' : '';
            if (t.k !== 'w' || !t.l) return <span key={ti}>{t.s}{space}</span>;
            const key = `${prefix}:${si}:${ti}`;
            const lemma = t.l;
            const cls = [
              selectedKey === key ? 'rounded bg-sun/25 px-0.5 text-ink' : 'hover:bg-paper-deep/70',
              underline?.(lemma, key) ? 'underline decoration-dotted decoration-sun/80 decoration-[1.5px] underline-offset-[5px]' : '',
            ].join(' ');
            return (
              <span key={ti}>
                <Word
                  text={t.s}
                  className={cls}
                  onTap={() => onTap(key, lemma, t.s)}
                  onHoldStart={(x, y) => onHoldStart(lemma, x, y)}
                  onHoldEnd={onHoldEnd}
                />
                {space}
              </span>
            );
          })}
        </span>
      ))}
    </>
  );
}
