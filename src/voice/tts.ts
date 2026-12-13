import { Capacitor, registerPlugin } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { GEMINI_TTS_VOICES, PIPER_WEB_VOICES, synthGeminiTTS, synthPiperWeb } from './neural';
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

const STEP_TIMEOUT_MS = 18_000;

// ---------------------------------------------------------------------------
// Player de mídia único e limpo (idêntico à estratégia confiável do Polish-App)

class MediaPlayer {
  private cur: HTMLAudioElement | null = null;
  private cleanupFn: (() => void) | null = null;
  private seq = 0;

  nextSeq(): number {
    this.stop();
    return this.seq;
  }

  currentSeq(): number {
    return this.seq;
  }

  stop() {
    this.seq++;
    this.cleanupFn?.();
    this.cleanupFn = null;
    if (this.cur) {
      try {
        this.cur.pause();
      } catch {
        // ignora
      }
      this.cur = null;
    }
  }

  play(src: string, isBlob: boolean, rate: number, seq: number): Promise<boolean> {
    if (seq !== this.seq) {
      if (isBlob) URL.revokeObjectURL(src);
      return Promise.resolve(false);
    }
    return new Promise<boolean>((resolve) => {
      const a = new Audio(src);
      a.preservesPitch = true;
      a.playbackRate = Math.max(0.5, Math.min(2, rate));
      this.cur = a;
      let settled = false;

      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        a.onended = null;
        a.onerror = null;
        try {
          a.pause();
        } catch {
          // ignora
        }
        if (this.cur === a) this.cur = null;
        if (this.cleanupFn === cancel) this.cleanupFn = null;
        if (isBlob) {
          try {
            URL.revokeObjectURL(src);
          } catch {
            // ignora
          }
        }
        resolve(ok);
      };
      const cancel = () => done(false);
      const timer = setTimeout(() => done(false), STEP_TIMEOUT_MS);
      this.cleanupFn = cancel;

      a.onended = () => done(true);
      a.onerror = () => done(false);
      a.play().catch(() => done(false));
    });
  }

  pause(ms: number, seq: number): Promise<void> {
    if (seq !== this.seq) return Promise.resolve();
    return new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(t);
        if (this.cleanupFn === done) this.cleanupFn = null;
        resolve();
      };
      const t = setTimeout(done, ms);
      this.cleanupFn = done;
    });
  }
}

const player = new MediaPlayer();

// ---------------------------------------------------------------------------
// Voz do navegador (Web Speech API)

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
    return voices.find((v) => v.lang === lang && /google|natural|online/i.test(v.name))
      ?? voices.find((v) => v.lang === lang && v.localService)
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
        // ignora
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
// Android nativo: @capacitor-community/text-to-speech (fallback padrão sólido)
// + EngineTtsPlugin (para selecionar motor específico como Sherpa-ONNX)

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

class CapacitorDeviceTTS implements TTSProvider {
  readonly name = 'Voz do aparelho';
  private seq = 0;

  async available() {
    return Capacitor.isNativePlatform();
  }

  async speak(text: string, opts: SpeakOptions) {
    const seq = ++this.seq;
    try {
      await TextToSpeech.speak({
        text,
        lang: opts.lang ?? 'de-DE',
        rate: Math.max(0.5, Math.min(2, opts.rate)),
        pitch: 1.0,
        volume: 1.0,
        category: 'playback',
      });
    } catch (e: unknown) {
      if (seq === this.seq) lastError = e instanceof Error ? e.message : String(e);
    }
  }

  async stop() {
    this.seq++;
    await TextToSpeech.stop().catch(() => undefined);
  }
}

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
    });
  }

  async stop() {
    this.seq++;
    await EngineTts.stop().catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------
// Áudio embutido no app (Piper Kerstin & Thorsten Medium pré-gerados no APK)

class EmbeddedTTS implements TTSProvider {
  private manifest: Promise<AudioManifest | null> | null = null;

  constructor(
    private readonly system: TTSProvider,
    private readonly hybrid: boolean,
    private readonly base = `${import.meta.env.BASE_URL}audio/de/`,
  ) {}

  get name() {
    return this.hybrid ? 'Vozes do app (Kerstin e Thorsten)' : 'Somente embutidas (offline)';
  }

  load() {
    this.manifest ??= fetch(`${this.base}manifest.json`)
      .then((r) => (r.ok ? (r.json() as Promise<AudioManifest>) : null))
      .catch(() => null);
    return this.manifest;
  }

  async available() {
    return (await this.load()) !== null;
  }

  async warmUp() {
    void this.load();
    if (this.hybrid) void this.system.warmUp?.();
  }

  preload(texts: string[], voice: VoiceId = 'f') {
    void this.load().then((m) => {
      if (!m) return;
      for (const t of texts.slice(0, 3)) {
        const plan = planSpeech(m, t, voice);
        if (plan && plan.steps.length === 1) {
          // Preload leve pelo cache HTTP/WebView do navegador sem criar blobs
          const a = new Audio();
          a.preload = 'auto';
          a.src = `${this.base}${plan.steps[0]!.file}.ogg`;
        }
      }
    });
  }

  async speak(text: string, opts: SpeakOptions) {
    const seq = player.nextSeq();
    void this.system.stop();

    const m = await this.load();
    if (seq !== player.currentSeq()) return;

    if (!m) {
      await this.system.speak(text, opts);
      return;
    }

    const plan = planSpeech(m, text, opts.voice ?? 'f');
    const isDynamicMultiWord = !plan || (plan.steps.length > 1 && plan.steps.some((s) => s.kind === 'w'));
    if (this.hybrid && isDynamicMultiWord) {
      lastError = '';
      await this.system.speak(text, opts);
      if (seq !== player.currentSeq() || !lastError || !plan) return;
      lastError = '';
    }

    if (!plan) {
      await this.system.speak(text, opts);
      return;
    }

    let anyPlayed = false;
    for (let i = 0; i < plan.steps.length && seq === player.currentSeq(); i++) {
      const step = plan.steps[i]!;
      const ok = await player.play(`${this.base}${step.file}.ogg`, false, opts.rate, seq);
      if (ok) anyPlayed = true;
      const next = plan.steps[i + 1];
      if (ok && next && seq === player.currentSeq()) {
        await player.pause(gapMs(step, next) / Math.max(0.5, opts.rate), seq);
      }
    }

    // Se nenhum arquivo .ogg tocou (ex.: erro de codec/WebView), faz fallback limpo para a voz do aparelho
    if (!anyPlayed && seq === player.currentSeq()) {
      await this.system.speak(text, opts);
    }
  }

  async stop() {
    player.stop();
    await this.system.stop();
  }
}

// ---------------------------------------------------------------------------
// Voz Piper baixada e instalada direto no app (@mintplex-labs/piper-tts-web)
// e Gemini Neural TTS (com cache permanente em IndexedDB + fallback automático)

class PiperWebTTS implements TTSProvider {
  readonly name: string;

  constructor(
    private readonly voiceId: string,
    private readonly fallback: TTSProvider,
  ) {
    this.name = PIPER_WEB_VOICES.find((v) => v.id === voiceId)?.label ?? `Piper (${voiceId})`;
  }

  async available() {
    return true;
  }

  async speak(text: string, opts: SpeakOptions) {
    void this.fallback.stop();
    const seq = player.nextSeq();
    try {
      const blob = await synthPiperWeb(text, this.voiceId);
      if (seq !== player.currentSeq()) return;
      const ok = await player.play(URL.createObjectURL(blob), true, opts.rate, seq);
      if (!ok && seq === player.currentSeq()) {
        await this.fallback.speak(text, opts);
      }
    } catch (e: unknown) {
      lastError = e instanceof Error ? e.message : 'Falha na voz Piper baixada.';
      if (seq === player.currentSeq()) await this.fallback.speak(text, opts);
    }
  }

  async stop() {
    player.stop();
    await this.fallback.stop();
  }
}

class GeminiCloudTTS implements TTSProvider {
  readonly name: string;

  constructor(
    private readonly voiceName: string,
    private readonly fallback: TTSProvider,
  ) {
    this.name = GEMINI_TTS_VOICES.find((v) => v.id === voiceName)?.label ?? `Gemini (${voiceName})`;
  }

  async available() {
    return !!geminiKey;
  }

  async speak(text: string, opts: SpeakOptions) {
    void this.fallback.stop();
    const seq = player.nextSeq();
    try {
      const blob = await synthGeminiTTS(text, this.voiceName, geminiKey);
      if (seq !== player.currentSeq()) return;
      const ok = await player.play(URL.createObjectURL(blob), true, opts.rate, seq);
      if (!ok && seq === player.currentSeq()) {
        await this.fallback.speak(text, opts);
      }
    } catch (e: unknown) {
      lastError = e instanceof Error ? e.message : 'Falha na voz do Gemini.';
      if (seq === player.currentSeq()) await this.fallback.speak(text, opts);
    }
  }

  async stop() {
    player.stop();
    await this.fallback.stop();
  }
}

/** Pausa entre trechos: menor entre palavras soltas, maior entre frases. */
function gapMs(a: SpeechStep, b: SpeechStep): number {
  return a.kind === 'w' && b.kind === 'w' ? (a.end ? 260 : 45) : 260;
}

// ---------------------------------------------------------------------------
// Escolha do motor (Ajustes)

/** 'hybrid' | 'embedded' | 'piper:<id>' | 'gemini:<voice>' | 'device' | 'browser' | 'engine:<pkg>' */
export type VoiceChoice = string;

export interface VoiceOption {
  id: VoiceChoice;
  label: string;
  hint?: string;
  group: 'app' | 'piper' | 'gemini' | 'device';
  sizeHint?: string;
}

let lastError = '';
let geminiKey = '';
let choice: VoiceChoice = 'hybrid';
let hybridProvider: EmbeddedTTS | null = null;
let embeddedOnly: EmbeddedTTS | null = null;
let chosen: TTSProvider | null = null;

const native = () => Capacitor.isNativePlatform();

function deviceFallback(): TTSProvider {
  return native() ? new CapacitorDeviceTTS() : new WebSpeechTTS();
}

function getHybrid(): EmbeddedTTS {
  return (hybridProvider ??= new EmbeddedTTS(deviceFallback(), true));
}

function provider(): TTSProvider {
  if (choice === 'hybrid') return getHybrid();
  if (choice === 'embedded') return (embeddedOnly ??= new EmbeddedTTS(deviceFallback(), false));
  if (!chosen) {
    if (choice.startsWith('piper:')) chosen = new PiperWebTTS(choice.slice(6), getHybrid());
    else if (choice.startsWith('gemini:')) chosen = new GeminiCloudTTS(choice.slice(7), getHybrid());
    else if (choice === 'device') chosen = deviceFallback();
    else if (choice === 'browser') chosen = new WebSpeechTTS();
    else if (choice.startsWith('engine:') && native()) chosen = new AndroidEngineTTS(choice.slice(7), choice.slice(7) || 'Motor do Android');
    else return getHybrid();
  }
  return chosen;
}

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

export function setGeminiTtsKey(key: string | undefined) {
  geminiKey = (key ?? '').trim();
}

export function voiceError(): string {
  return lastError;
}

export async function voiceOptions(): Promise<VoiceOption[]> {
  const opts: VoiceOption[] = [
    {
      id: 'hybrid',
      group: 'app',
      label: 'Vozes do app (Kerstin & Thorsten Medium)',
      hint: 'Incluídas no APK (22 kHz, offline). Frases livres da IA usam a voz do aparelho.',
    },
    {
      id: 'embedded',
      group: 'app',
      label: 'Somente embutidas (100% offline)',
      hint: 'Usa apenas os áudios do app, nunca recorre ao motor do sistema.',
    },
  ];

  for (const v of PIPER_WEB_VOICES) {
    opts.push({
      id: `piper:${v.id}`,
      group: 'piper',
      label: v.label,
      hint: v.hint,
      sizeHint: v.sizeHint,
    });
  }

  for (const g of GEMINI_TTS_VOICES) {
    opts.push({
      id: `gemini:${g.id}`,
      group: 'gemini',
      label: g.label,
      hint: geminiKey ? g.hint : 'Configure a chave do Gemini abaixo em IA da conversa.',
    });
  }

  if (native()) {
    opts.push({
      id: 'device',
      group: 'device',
      label: 'Voz padrão do Android',
      hint: 'Usa o TTS configurado no Android (Google, Samsung, etc.).',
    });
    try {
      const { engines, default: def } = await EngineTts.getEngines();
      for (const e of engines) {
        const sherpa = /sherpa/i.test(e.id) || /sherpa/i.test(e.label);
        opts.push({
          id: `engine:${e.id}`,
          group: 'device',
          label: e.label,
          hint: [sherpa ? 'Vozes neurais, offline' : '', e.id === def ? 'padrão do sistema' : ''].filter(Boolean).join(' · ') || undefined,
        });
      }
    } catch {
      // plugin indisponível
    }
  } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    opts.push({ id: 'browser', group: 'device', label: 'Voz do navegador' });
  }

  return opts;
}

export async function openVoiceSettings(): Promise<boolean> {
  if (!native()) return false;
  return EngineTts.openSettings().then(() => true, () => false);
}
