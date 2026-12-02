import { Capacitor } from '@capacitor/core';

export interface SpeakOptions {
  /** 1 = velocidade normal. */
  rate: number;
  lang?: string;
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

let current: TTSProvider | null = null;

export function tts(): TTSProvider {
  current ??= Capacitor.isNativePlatform() ? new NativeTTS() : new WebSpeechTTS();
  return current;
}
