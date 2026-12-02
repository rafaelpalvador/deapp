// Reconhecimento de voz, modo "segurar para falar".
// Web: webkitSpeechRecognition (Chrome). Android: plugin nativo com resultados parciais.

import { Capacitor } from '@capacitor/core';

export interface STTSession {
  /** Para de ouvir e devolve a transcrição final (vazia se nada foi ouvido). */
  stop(): Promise<string>;
  /** Descarta sem transcrever. */
  cancel(): Promise<void>;
}

export interface STTProvider {
  readonly name: string;
  available(): Promise<boolean>;
  /** Pede permissão do microfone, se preciso. */
  ensurePermission(): Promise<boolean>;
  start(lang: string, onPartial: (text: string) => void): Promise<STTSession>;
}

// ---------------------------------------------------------------------------
// Web Speech

interface SRResultList { length: number; [i: number]: { isFinal: boolean; 0: { transcript: string } } }
interface SREvent { resultIndex: number; results: SRResultList }
interface SR {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: SREvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void; stop(): void; abort(): void;
}

function srCtor(): (new () => SR) | null {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

class WebSTT implements STTProvider {
  readonly name = 'Web Speech';

  async available() { return typeof window !== 'undefined' && !!srCtor(); }

  async ensurePermission() { return true; }

  async start(lang: string, onPartial: (t: string) => void): Promise<STTSession> {
    const Ctor = srCtor();
    if (!Ctor) throw new Error('Reconhecimento de voz indisponível neste navegador.');
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    let finalText = '';
    let interim = '';
    let ended: () => void = () => {};
    const done = new Promise<void>((r) => { ended = r; });
    rec.onresult = (e) => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!;
        if (r.isFinal) finalText += `${r[0].transcript} `;
        else interim += r[0].transcript;
      }
      onPartial(`${finalText}${interim}`.trim());
    };
    rec.onerror = () => ended();
    rec.onend = () => ended();
    rec.start();
    return {
      stop: async () => {
        rec.stop();
        await Promise.race([done, new Promise((r) => setTimeout(r, 1500))]);
        return `${finalText}${interim}`.trim();
      },
      cancel: async () => { rec.abort(); },
    };
  }
}

// ---------------------------------------------------------------------------
// Android

class NativeSTT implements STTProvider {
  readonly name = 'Android';

  private async plugin() {
    return (await import('@capacitor-community/speech-recognition')).SpeechRecognition;
  }

  async available() {
    try { return (await (await this.plugin()).available()).available; } catch { return false; }
  }

  async ensurePermission() {
    const p = await this.plugin();
    let s = await p.checkPermissions();
    if (s.speechRecognition !== 'granted') s = await p.requestPermissions();
    return s.speechRecognition === 'granted';
  }

  async start(lang: string, onPartial: (t: string) => void): Promise<STTSession> {
    const p = await this.plugin();
    let last = '';
    const handle = await p.addListener('partialResults', (d) => {
      last = d.matches?.[0] ?? last;
      onPartial(last);
    });
    await p.start({ language: lang, maxResults: 1, partialResults: true, popup: false });
    const cleanup = async () => { await p.stop().catch(() => undefined); await handle.remove(); };
    return {
      stop: async () => {
        // o último parcial pode chegar logo depois de soltar o botão
        await new Promise((r) => setTimeout(r, 400));
        await cleanup();
        return last.trim();
      },
      cancel: cleanup,
    };
  }
}

let current: STTProvider | null = null;

export function stt(): STTProvider {
  current ??= Capacitor.isNativePlatform() ? new NativeSTT() : new WebSTT();
  return current;
}
