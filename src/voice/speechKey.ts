// Chaves do áudio embutido (SPEC §8.1). Sem DOM: usado pelo app e por scripts/gen-audio.ts.

/** f = voz feminina (Kerstin: narração e NPCs mulheres), m = voz masculina (Thorsten). */
export type VoiceId = 'f' | 'm';

export const VOICES: VoiceId[] = ['f', 'm'];

/**
 * manifest.json gerado no build:
 * s = falas inteiras (texto normalizado → arquivo), w = palavras soltas (minúsculas → arquivo).
 * As palavras cobrem todas as formas do léxico, então qualquer fala que passou no linter
 * (inclusive as da IA) pode ser lida palavra por palavra.
 */
export interface AudioManifest {
  v: 1;
  s: Record<VoiceId, Record<string, string>>;
  w: Record<VoiceId, Record<string, string>>;
}

/** Frase do botão "Testar voz" nos Ajustes (também é pré-gerada). */
export const TEST_PHRASE = 'Hallo! Ich bin Frau Weber. Das Zimmer ist hier.';

export function speechKey(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Divide em frases depois de . ! ? … (seguidos de espaço). */
export function splitSentences(text: string): string[] {
  return speechKey(text)
    .split(/(?<=[.!?…]["»“”]?)\s+/u)
    .filter(Boolean);
}

/** Palavras e números de uma fala, em minúsculas, na ordem. */
export function speechWords(text: string): string[] {
  return (speechKey(text).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).map((w) => w.toLowerCase());
}
