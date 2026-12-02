import { Capacitor } from '@capacitor/core';
import { planSpeech, type SpeechStep } from './plan';
import type { AudioManifest, VoiceId } from './speechKey';

export interface SpeakOptions {
  /** 1 = velocidade normal. */
  rate: number;
  lang?: string;
  /** Voz do áudio embutido (f = padrão: narração e NPCs mulheres). */
  voice?: VoiceId;
}

export interface TTSProvider {
  readonly name: string;
  available(): Promise<boolean>;
  speak(text: string, opts: SpeakOptions): Promise<void>;
  stop(): Promise<void>;
}

/** Web Speech API (navegador e desktop). */
class WebSpeechTTS implements TTSProvider {
  readonly name = 'Web Speech';

  async available() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  private voice(lang: string): SpeechSynthesisVoice | undefined {
    const voices = window.speechSynthesis.getVoices();
    const base = lang.slice(0, 2);
    return voices.find((v) => v.lang === lang && v.localService)
      ?? voices.find((v) => v.lang === lang)
      ?? voices.find((v) => v.lang.startsWith(base));
  }

  speak(text: string, opts: SpeakOptions) {
    return new Promise<void>((resolve) => {
      const lang = opts.lang ?? 'de-DE';
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      u.rate = opts.rate;
      const v = this.voice(lang);
      if (v) u.voice = v;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      window.speechSynthesis.speak(u);
    });
  }

  async stop() {
    window.speechSynthesis.cancel();
  }
}

/** TTS nativo do Android (WebView não tem speechSynthesis confiável). */
class NativeTTS implements TTSProvider {
  readonly name = 'Android TTS';

  private async plugin() {
    return (await import('@capacitor-community/text-to-speech')).TextToSpeech;
  }

  async available() {
    try {
      const { languages } = await (await this.plugin()).getSupportedLanguages();
      return languages.some((l) => l.toLowerCase().startsWith('de'));
    } catch {
      return false;
    }
  }

  async speak(text: string, opts: SpeakOptions) {
    try {
      await (await this.plugin()).speak({ text, lang: opts.lang ?? 'de-DE', rate: opts.rate, category: 'playback' });
    } catch {
      // interrompido por stop() ou sem voz instalada
    }
  }

  async stop() {
    await (await this.plugin()).stop().catch(() => undefined);
  }
}

/**
 * Áudio embutido no app (SPEC §8.1): falas e palavras pré-geradas no build com o
 * Piper (vozes livres, CC0). Toca arquivos locais, sem rede e sem voz do Google.
 * O que não foi pré-gerado (falas da IA) é lido palavra por palavra; a voz do
 * sistema só entra se o jogador ligar a opção nos Ajustes.
 */
class EmbeddedTTS implements TTSProvider {
  readonly name = 'Voz embutida (Piper)';
  /** Voz do sistema para o que faltar; null = nunca usar. */
  fallback: TTSProvider | null = null;
  private manifest: Promise<AudioManifest | null> | null = null;
  private current: HTMLAudioElement | null = null;
  private finish: (() => void) | null = null;
  private seq = 0;

  constructor(private readonly system: TTSProvider, private readonly base = `${import.meta.env.BASE_URL}audio/de/`) {}

  setSystemFallback(on: boolean) {
    this.fallback = on ? this.system : null;
  }

  private load() {
    this.manifest ??= fetch(`${this.base}manifest.json`)
      .then((r) => (r.ok ? (r.json() as Promise<AudioManifest>) : null))
      .catch(() => null);
    return this.manifest;
  }

  async available() {
    return (await this.load()) !== null || this.system.available();
  }

  async speak(text: string, opts: SpeakOptions) {
    await this.stop();
    const seq = this.seq;
    const m = await this.load();
    // Sem manifest = build sem áudio (prévia web): aí só existe a voz do sistema.
    if (!m) return this.system.speak(text, opts);
    const plan = planSpeech(m, text, opts.voice ?? 'f');
    if (!plan || (plan.missing > 0 && this.fallback)) {
      if (this.fallback) await this.fallback.speak(text, opts);
      return;
    }
    for (let i = 0; i < plan.steps.length && seq === this.seq; i++) {
      const step = plan.steps[i]!;
      await this.play(step, opts.rate, seq);
      const next = plan.steps[i + 1];
      if (next && seq === this.seq) await this.pause(gapMs(step, next) / opts.rate, seq);
    }
  }

  private play(step: SpeechStep, rate: number, seq: number) {
    return new Promise<void>((resolve) => {
      if (seq !== this.seq) return resolve();
      const a = new Audio(`${this.base}${step.file}.ogg`);
      a.preservesPitch = true;
      a.playbackRate = rate;
      this.current = a;
      this.finish = resolve;
      a.onended = a.onerror = () => resolve();
      a.play().catch(() => resolve());
    });
  }

  private pause(ms: number, seq: number) {
    return new Promise<void>((resolve) => {
      const t = setTimeout(resolve, ms);
      this.finish = () => {
        clearTimeout(t);
        resolve();
      };
      if (seq !== this.seq) this.finish();
    });
  }

  async stop() {
    this.seq++;
    this.current?.pause();
    this.current = null;
    this.finish?.();
    this.finish = null;
    if (this.fallback || !(await this.load())) await this.system.stop();
  }
}

/** Pausa entre trechos: menor entre palavras soltas, maior entre frases. */
function gapMs(a: SpeechStep, b: SpeechStep): number {
  return a.kind === 'w' && b.kind === 'w' ? (a.end ? 280 : 60) : 300;
}

let current: EmbeddedTTS | null = null;

export function tts(): TTSProvider {
  current ??= new EmbeddedTTS(Capacitor.isNativePlatform() ? new NativeTTS() : new WebSpeechTTS());
  return current;
}

/** Ajustes: usar a voz do sistema (Google/Android, navegador) quando faltar áudio embutido. */
export function setSystemVoiceFallback(on: boolean) {
  (tts() as EmbeddedTTS).setSystemFallback(on);
}
