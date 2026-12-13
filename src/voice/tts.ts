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
  preload?(texts: string[], voice?: VoiceId): void;
  warmUp?(): Promise<void>;
}

const STEP_TIMEOUT_MS = 15_000;
const CACHE_MAX = 48;

/** Web Speech API (navegador e desktop) com timeout de segurança e fila síncrona. */
class WebSpeechTTS implements TTSProvider {
  readonly name = 'Voz do navegador';
  private seq = 0;
  private finish: (() => void) | null = null;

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
    this.stopSync();
    const seq = this.seq;
    return new Promise<void>((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return resolve();
      const lang = opts.lang ?? 'de-DE';
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      u.rate = opts.rate;
      const v = this.voice(lang);
      if (v) u.voice = v;

      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (this.finish === done) this.finish = null;
        resolve();
      };
      const timer = setTimeout(done, STEP_TIMEOUT_MS);
      this.finish = done;
      u.onend = done;
      u.onerror = done;

      if (seq !== this.seq) return done();
      window.speechSynthesis.speak(u);
    });
  }

  private stopSync() {
    this.seq++;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignora erro de engine do navegador
      }
    }
    this.finish?.();
    this.finish = null;
  }

  async stop() {
    this.stopSync();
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
  warmUp(o: { engine: string; lang: string }): Promise<void>;
  speak(o: { text: string; engine: string; rate: number; lang: string }): Promise<void>;
  stop(): Promise<void>;
  openSettings(): Promise<void>;
}

const EngineTts = registerPlugin<EngineTtsPlugin>('EngineTts');

/** Um motor instalado no Android: Sherpa-ONNX, RHVoice, Google... ('' = padrão do sistema). */
class AndroidEngineTTS implements TTSProvider {
  private seq = 0;

  constructor(readonly engine: string, readonly name: string) {}

  async available() {
    return true;
  }

  async warmUp() {
    await EngineTts.warmUp({ engine: this.engine, lang: 'de-DE' }).catch(() => undefined);
  }

  async speak(text: string, opts: SpeakOptions) {
    const seq = ++this.seq;
    await EngineTts.speak({
      text,
      engine: this.engine,
      rate: opts.rate,
      lang: opts.lang ?? 'de-DE',
    }).catch((e: unknown) => {
      if (seq === this.seq) lastError = e instanceof Error ? e.message : String(e);
      throw e;
    }).catch(() => undefined);
  }

  async stop() {
    this.seq++;
    await EngineTts.stop().catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------

/**
 * Áudio embutido (Piper CC0) com:
 * - Contador síncrono `seq` (zero sobreposição mesmo em toques rápidos);
 * - Um único `HTMLAudioElement` reutilizado (preserva audio focus no Android WebView);
 * - Cache LRU de blobs com `preload()` da próxima frase/cartão;
 * - Modo híbrido opcional: usa áudio embutido para frases prontas e palavras soltas,
 *   e motor neural do aparelho para frases dinâmicas da IA (sem voz picotada).
 */
class EmbeddedTTS implements TTSProvider {
  private manifest: Promise<AudioManifest | null> | null = null;
  private manifestResolved: AudioManifest | null | undefined = undefined;
  private audio: HTMLAudioElement | null = null;
  private finish: (() => void) | null = null;
  private seq = 0;
  private blobCache = new Map<string, string>();
  private inFlight = new Map<string, Promise<string | null>>();

  constructor(
    private readonly system: TTSProvider,
    private readonly hybrid: boolean,
    private readonly base = `${import.meta.env.BASE_URL}audio/de/`,
  ) {}

  get name() {
    return this.hybrid ? 'Híbrido (Piper + voz do aparelho)' : 'Vozes embutidas (Piper)';
  }

  load() {
    this.manifest ??= fetch(`${this.base}manifest.json`)
      .then((r) => (r.ok ? (r.json() as Promise<AudioManifest>) : null))
      .catch(() => null)
      .then((m) => {
        this.manifestResolved = m;
        return m;
      });
    return this.manifest;
  }

  async available() {
    return (await this.load()) !== null;
  }

  async warmUp() {
    void this.load();
    if (this.hybrid) void this.system.warmUp?.();
  }

  private getAudio(): HTMLAudioElement {
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.preload = 'auto';
    }
    return this.audio;
  }

  private fetchBlob(file: string): Promise<string | null> {
    const cached = this.blobCache.get(file);
    if (cached) {
      // Atualiza posição LRU
      this.blobCache.delete(file);
      this.blobCache.set(file, cached);
      return Promise.resolve(cached);
    }
    const existing = this.inFlight.get(file);
    if (existing) return existing;

    const p = fetch(`${this.base}${file}.ogg`)
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => {
        if (!b) return null;
        const url = URL.createObjectURL(b);
        this.blobCache.set(file, url);
        if (this.blobCache.size > CACHE_MAX) {
          const oldestKey = this.blobCache.keys().next().value;
          if (oldestKey) {
            const oldestUrl = this.blobCache.get(oldestKey);
            this.blobCache.delete(oldestKey);
            if (oldestUrl) URL.revokeObjectURL(oldestUrl);
          }
        }
        return url;
      })
      .catch(() => null)
      .finally(() => {
        this.inFlight.delete(file);
      });
    this.inFlight.set(file, p);
    return p;
  }

  preload(texts: string[], voice: VoiceId = 'f') {
    const run = (m: AudioManifest | null) => {
      if (!m) return;
      for (const text of texts) {
        const plan = planSpeech(m, text, voice);
        if (plan && plan.steps.length === 1) {
          void this.fetchBlob(plan.steps[0]!.file);
        }
      }
    };
    if (this.manifestResolved !== undefined) run(this.manifestResolved);
    else void this.load().then(run);
  }

  private stopSync() {
    this.seq++;
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch {
        // ignora estado intermediário
      }
    }
    this.finish?.();
    this.finish = null;
  }

  async speak(text: string, opts: SpeakOptions) {
    this.stopSync();
    const seq = this.seq;
    void this.system.stop();

    const m = await this.load();
    if (seq !== this.seq) return;

    // Sem manifest (build web sem arquivos .ogg): usa a voz do sistema.
    if (!m) return this.system.speak(text, opts);

    const plan = planSpeech(m, text, opts.voice ?? 'f');
    // Modo híbrido: se não houver frase inteira pré-gerada (ex.: fala dinâmica da IA)
    // e houver várias palavras, prefere o motor neural do sistema para fluidez natural.
    const isDynamicMultiWord = !plan || (plan.steps.length > 1 && plan.steps.some((s) => s.kind === 'w'));
    if (this.hybrid && isDynamicMultiWord) {
      lastError = '';
      await this.system.speak(text, opts);
      if (seq !== this.seq || !lastError || !plan) return;
      // Se o motor do sistema falhou (ex.: sem voz alemã), cai para o Piper embutido.
      lastError = '';
    }

    if (!plan) return;
    for (let i = 0; i < plan.steps.length && seq === this.seq; i++) {
      const step = plan.steps[i]!;
      const next = plan.steps[i + 1];
      if (next) void this.fetchBlob(next.file);
      await this.play(step, opts.rate, seq);
      if (next && seq === this.seq) await this.pause(gapMs(step, next) / Math.max(0.5, opts.rate), seq);
    }
  }

  private async play(step: SpeechStep, rate: number, seq: number): Promise<void> {
    if (seq !== this.seq) return;
    const blobUrl = await this.fetchBlob(step.file);
    if (seq !== this.seq) return;

    const src = blobUrl ?? `${this.base}${step.file}.ogg`;
    return new Promise<void>((resolve) => {
      if (seq !== this.seq) return resolve();
      const a = this.getAudio();
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        a.onended = null;
        a.onerror = null;
        if (this.finish === done) this.finish = null;
        resolve();
      };
      const timer = setTimeout(done, STEP_TIMEOUT_MS);
      this.finish = done;

      a.onended = done;
      a.onerror = done;
      a.src = src;
      a.preservesPitch = true;
      a.playbackRate = Math.max(0.5, Math.min(2, rate));
      a.play().catch(done);
    });
  }

  private pause(ms: number, seq: number) {
    return new Promise<void>((resolve) => {
      if (seq !== this.seq) return resolve();
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(t);
        if (this.finish === done) this.finish = null;
        resolve();
      };
      const t = setTimeout(done, ms);
      this.finish = done;
    });
  }

  async stop() {
    this.stopSync();
    await this.system.stop();
  }
}

/** Pausa entre trechos: menor entre palavras soltas, maior entre frases. */
function gapMs(a: SpeechStep, b: SpeechStep): number {
  return a.kind === 'w' && b.kind === 'w' ? (a.end ? 260 : 45) : 260;
}

// ---------------------------------------------------------------------------
// Escolha do motor (Ajustes)

/** 'hybrid' | 'embedded' | 'browser' | 'engine:<pacote>' ('engine:' = motor padrão do Android). */
export type VoiceChoice = string;

export interface VoiceOption {
  id: VoiceChoice;
  label: string;
  hint?: string;
}

let lastError = '';
let choice: VoiceChoice = 'hybrid';
let hybridProvider: EmbeddedTTS | null = null;
let embeddedOnly: EmbeddedTTS | null = null;
let chosen: TTSProvider | null = null;

const native = () => Capacitor.isNativePlatform();

function systemDefault(): TTSProvider {
  return native() ? new AndroidEngineTTS('', 'Voz padrão do Android') : new WebSpeechTTS();
}

function provider(): TTSProvider {
  if (choice === 'hybrid') return (hybridProvider ??= new EmbeddedTTS(systemDefault(), true));
  if (choice === 'embedded') return (embeddedOnly ??= new EmbeddedTTS(systemDefault(), false));
  if (!chosen) {
    if (choice === 'browser') chosen = new WebSpeechTTS();
    else if (choice.startsWith('engine:') && native()) chosen = new AndroidEngineTTS(choice.slice(7), choice.slice(7) || 'Padrão do Android');
    else return (hybridProvider ??= new EmbeddedTTS(systemDefault(), true));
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
  preload: (texts, voice) => provider().preload?.(texts, voice),
  warmUp: () => provider().warmUp?.() ?? Promise.resolve(),
};

export function tts(): TTSProvider {
  return facade;
}

export function setVoiceChoice(c: VoiceChoice | undefined) {
  const next = c || 'hybrid';
  if (next === choice) return;
  void provider().stop();
  choice = next;
  chosen = null;
  void provider().warmUp?.();
}

/** Último erro do motor escolhido (ex.: "Este motor não tem voz em alemão."). */
export function voiceError(): string {
  return lastError;
}

/** Opções para os Ajustes: híbrido (recomendado), Piper embutido + motores instalados. */
export async function voiceOptions(): Promise<VoiceOption[]> {
  const opts: VoiceOption[] = [
    {
      id: 'hybrid',
      label: 'Híbrido (recomendado)',
      hint: 'Áudio instantâneo na leitura e palavras; voz do aparelho nas falas da IA.',
    },
    {
      id: 'embedded',
      label: 'Somente embutidas (Piper)',
      hint: '100% offline, não depende do motor de voz do aparelho.',
    },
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
