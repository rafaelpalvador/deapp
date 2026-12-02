import { Capacitor, registerPlugin } from '@capacitor/core';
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
  readonly name = 'Voz do navegador';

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

// ---------------------------------------------------------------------------
// Motores de TTS do Android (plugin nativo EngineTts: MainActivity registra)

interface EngineInfo {
  id: string;
  label: string;
}

interface EngineTtsPlugin {
  getEngines(): Promise<{ engines: EngineInfo[]; default: string }>;
  speak(o: { text: string; engine: string; rate: number; lang: string }): Promise<void>;
  stop(): Promise<void>;
  openSettings(): Promise<void>;
}

const EngineTts = registerPlugin<EngineTtsPlugin>('EngineTts');

/** Um motor instalado no Android: Sherpa-ONNX, RHVoice, Google... ('' = padrão do sistema). */
class AndroidEngineTTS implements TTSProvider {
  constructor(readonly engine: string, readonly name: string) {}

  async available() {
    return true;
  }

  async speak(text: string, opts: SpeakOptions) {
    // a velocidade do nível foi calibrada para vozes lentas; motores neurais já falam claro
    await EngineTts.speak({ text, engine: this.engine, rate: opts.rate, lang: opts.lang ?? 'de-DE' }).catch((e: unknown) => {
      lastError = e instanceof Error ? e.message : String(e);
    });
  }

  async stop() {
    await EngineTts.stop().catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------

/**
 * Áudio embutido no app (SPEC §8.1): falas e palavras pré-geradas no build com o
 * Piper (vozes livres, CC0). Toca arquivos locais, sem rede. O que não foi
 * pré-gerado (falas da IA) é lido palavra por palavra.
 */
class EmbeddedTTS implements TTSProvider {
  readonly name = 'Vozes embutidas (Piper)';
  private manifest: Promise<AudioManifest | null> | null = null;
  private current: HTMLAudioElement | null = null;
  private finish: (() => void) | null = null;
  private seq = 0;

  constructor(private readonly system: TTSProvider, private readonly base = `${import.meta.env.BASE_URL}audio/de/`) {}

  load() {
    this.manifest ??= fetch(`${this.base}manifest.json`)
      .then((r) => (r.ok ? (r.json() as Promise<AudioManifest>) : null))
      .catch(() => null);
    return this.manifest;
  }

  async available() {
    return (await this.load()) !== null;
  }

  async speak(text: string, opts: SpeakOptions) {
    await this.stop();
    const seq = this.seq;
    const m = await this.load();
    // Sem manifest = build sem áudio (prévia web): só existe a voz do sistema.
    if (!m) return this.system.speak(text, opts);
    const plan = planSpeech(m, text, opts.voice ?? 'f');
    if (!plan) return;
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
    if (!(await this.load())) await this.system.stop();
  }
}

/** Pausa entre trechos: menor entre palavras soltas, maior entre frases. */
function gapMs(a: SpeechStep, b: SpeechStep): number {
  return a.kind === 'w' && b.kind === 'w' ? (a.end ? 280 : 60) : 300;
}

// ---------------------------------------------------------------------------
// Escolha do motor (Ajustes)

/** 'embedded' | 'browser' | 'engine:<pacote>' ('engine:' = motor padrão do Android). */
export type VoiceChoice = string;

export interface VoiceOption {
  id: VoiceChoice;
  label: string;
  hint?: string;
}

let lastError = '';
let choice: VoiceChoice = 'embedded';
let embedded: EmbeddedTTS | null = null;
let chosen: TTSProvider | null = null;

const native = () => Capacitor.isNativePlatform();

function systemDefault(): TTSProvider {
  return native() ? new AndroidEngineTTS('', 'Voz padrão do Android') : new WebSpeechTTS();
}

function provider(): TTSProvider {
  if (choice === 'embedded') return (embedded ??= new EmbeddedTTS(systemDefault()));
  if (!chosen) {
    if (choice === 'browser') chosen = new WebSpeechTTS();
    else if (choice.startsWith('engine:') && native()) chosen = new AndroidEngineTTS(choice.slice(7), choice.slice(7) || 'Padrão do Android');
    else return (embedded ??= new EmbeddedTTS(systemDefault()));
  }
  return chosen;
}

/** Fachada: tudo no app fala por aqui; o motor muda conforme os Ajustes. */
const facade: TTSProvider = {
  get name() {
    return provider().name;
  },
  available: () => provider().available(),
  speak: (text, opts) => {
    lastError = '';
    return provider().speak(text, opts);
  },
  stop: () => provider().stop(),
};

export function tts(): TTSProvider {
  return facade;
}

export function setVoiceChoice(c: VoiceChoice | undefined) {
  const next = c || 'embedded';
  if (next === choice) return;
  void provider().stop();
  choice = next;
  chosen = null;
}

/** Último erro do motor escolhido (ex.: "Este motor não tem voz em alemão."). */
export function voiceError(): string {
  return lastError;
}

/** Opções para os Ajustes: vozes embutidas + motores instalados (ou a voz do navegador). */
export async function voiceOptions(): Promise<VoiceOption[]> {
  const opts: VoiceOption[] = [
    { id: 'embedded', label: 'Vozes embutidas (Piper)', hint: 'Já vêm no app, sem internet. Qualidade simples.' },
  ];
  if (native()) {
    try {
      const { engines, default: def } = await EngineTts.getEngines();
      for (const e of engines) {
        const sherpa = /sherpa/i.test(e.id) || /sherpa/i.test(e.label);
        opts.push({
          id: `engine:${e.id}`,
          label: e.label,
          hint: [sherpa ? 'Vozes neurais, offline' : '', e.id === def ? 'padrão do sistema' : ''].filter(Boolean).join(' · ') || undefined,
        });
      }
    } catch {
      // plugin indisponível
    }
  } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    opts.push({ id: 'browser', label: 'Voz do navegador' });
  }
  return opts;
}

/** Abre os ajustes de "Saída de texto em voz" do Android. */
export async function openVoiceSettings(): Promise<boolean> {
  if (!native()) return false;
  return EngineTts.openSettings().then(() => true, () => false);
}
