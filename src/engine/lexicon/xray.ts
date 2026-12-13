// Análise pedagógica de alemão (pura, sem DOM/React):
// 1) Decomposição de compostos (Komposita): "Bahnhof" → ["Bahn", "Hof"].
// 2) Raio-X de orações: gênero de substantivos (der/die/das), verbos e prefixos separáveis.
import type { CompiledPack, LexEntry, Sentence } from '../types';

export interface CompoundPart {
  text: string;
  lemma?: string;
  gender?: 'm' | 'f' | 'n';
  native?: string;
}

const FUGEN = ['', 's', 'es', 'n', 'en', 'e', 'er'];

function lookupPart(pack: CompiledPack, lower: string): LexEntry | undefined {
  for (const e of Object.values(pack.lexicon)) {
    if (e.pos === 'chunk') continue;
    if (e.lemma.toLowerCase() === lower) return e;
  }
  return undefined;
}

/**
 * Decompõe um composto alemão em partes conhecidas do léxico.
 * Usa `entry.parts` se declarado; caso contrário tenta corte binário com Fugenlaute (-s-, -n-, -en-, -e-).
 */
export function splitCompound(pack: CompiledPack, lemma: string): CompoundPart[] | null {
  const entry = pack.lexicon[lemma];
  if (!entry) return null;

  if (entry.parts && entry.parts.length >= 2) {
    return entry.parts.map((p) => {
      const found = pack.lexicon[p] ?? lookupPart(pack, p.toLowerCase());
      return {
        text: found?.lemma ?? p,
        lemma: found?.lemma,
        gender: found?.pos === 'noun' ? found.gender : undefined,
        native: found?.hints?.native,
      };
    });
  }

  if (entry.pos !== 'noun' || lemma.length < 7) return null;
  const lower = lemma.toLowerCase();

  // Tenta dividir em 2 palavras presentes no léxico (mínimo 3 letras cada)
  for (let i = 3; i <= lower.length - 3; i++) {
    const leftRaw = lower.slice(0, i);
    const left = lookupPart(pack, leftRaw);
    if (!left || left.lemma.length < 3) continue;

    for (const fuge of FUGEN) {
      if (fuge && !lower.startsWith(fuge, i)) continue;
      const rightRaw = lower.slice(i + fuge.length);
      if (rightRaw.length < 3) continue;
      const right = lookupPart(pack, rightRaw);
      if (right && right.pos === 'noun' && right.lemma.toLowerCase() !== lower) {
        return [
          {
            text: left.lemma + (fuge ? `-${fuge}-` : ''),
            lemma: left.lemma,
            gender: left.pos === 'noun' ? left.gender : undefined,
            native: left.hints?.native,
          },
          {
            text: right.lemma,
            lemma: right.lemma,
            gender: right.gender,
            native: right.hints?.native,
          },
        ];
      }
    }
  }
  return null;
}

export type XRayRole = 'noun-m' | 'noun-f' | 'noun-n' | 'verb' | 'verb-sep' | null;

/** Classifica cada token de uma oração para o modo Raio-X do leitor. */
export function sentenceXRay(pack: CompiledPack, s: Sentence): XRayRole[] {
  // Se houver prefixo separável (token tail cujo lema é um verbo separável), marcamos ambos!
  const sepVerbs = new Set<string>();
  for (const t of s.tokens) {
    if (t.k === 'w' && t.l && t.tail && pack.lexicon[t.l]?.separable) {
      sepVerbs.add(t.l);
    }
  }

  return s.tokens.map((t) => {
    if (t.k !== 'w' || !t.l) return null;
    const entry = pack.lexicon[t.l];
    if (!entry) return null;
    if (entry.pos === 'noun' && entry.gender) {
      return entry.gender === 'm' ? 'noun-m' : entry.gender === 'f' ? 'noun-f' : 'noun-n';
    }
    if (entry.pos === 'verb') {
      return sepVerbs.has(t.l) ? 'verb-sep' : 'verb';
    }
    return null;
  });
}

export type DiegeticKind = 'prose' | 'dialogue' | 'sign' | 'message';

/** Detecta se um parágrafo tem caráter diegético (fala direta, placa/aviso ou mensagem curta). */
export function classifyParagraph(text: string): DiegeticKind {
  const t = text.trim();
  if (/^(SMS|E-Mail|Nachricht|WhatsApp|Betreff|Von|An)\s*:/i.test(t)) return 'message';
  if (/^(Gleis|Abfahrt|Ankunft|Achtung|Öffnungszeiten|Speisekarte|Willkommen|Eingang|Ausgang)\b/i.test(t) && t.length <= 95) {
    return 'sign';
  }
  if (/^[„"«–—]/.test(t)) return 'dialogue';
  return 'prose';
}
