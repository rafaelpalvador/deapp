// Como tocar um texto com o áudio embutido. Sem DOM: testável.
import { speechKey, speechWords, splitSentences, type AudioManifest, type VoiceId } from './speechKey';

export interface SpeechStep {
  file: string;
  /** s = fala pré-gerada inteira, w = palavra solta. */
  kind: 's' | 'w';
  /** Última palavra de uma frase (pausa maior depois). */
  end?: boolean;
}

export interface SpeechPlan {
  steps: SpeechStep[];
  /** Palavras sem áudio (puladas). */
  missing: number;
}

/**
 * 1) a fala inteira pré-gerada; 2) frase por frase; 3) palavra por palavra
 * (cobre falas da IA: o linter só deixa passar formas do léxico, e todas têm áudio).
 * Usa a voz pedida; só troca de voz para uma palavra que falte nela.
 * Devolve null se nada puder ser tocado.
 */
export function planSpeech(m: AudioManifest, text: string, voice: VoiceId): SpeechPlan | null {
  const other: VoiceId = voice === 'f' ? 'm' : 'f';
  const whole = m.s[voice][speechKey(text)];
  if (whole) return { steps: [{ file: whole, kind: 's' }], missing: 0 };

  const steps: SpeechStep[] = [];
  let missing = 0;
  for (const sentence of splitSentences(text)) {
    const s = m.s[voice][sentence];
    if (s) {
      steps.push({ file: s, kind: 's' });
      continue;
    }
    const before = steps.length;
    for (const w of speechWords(sentence)) {
      const file = m.w[voice][w] ?? m.w[other][w];
      if (file) steps.push({ file, kind: 'w' });
      else missing++;
    }
    if (steps.length > before) steps[steps.length - 1]!.end = true;
  }
  return steps.length ? { steps, missing } : null;
}
