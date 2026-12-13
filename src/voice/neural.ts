// Vozes neurais baixadas e instaladas direto no app (Piper Web ONNX, igual ao Polish-App)
// + Gemini Neural TTS opcional + cache permanente em IndexedDB (funciona 100% offline).

export interface PiperVoiceSpec {
  id: string;
  label: string;
  hint: string;
  sizeHint: string;
}

/** Vozes alemãs disponíveis para baixar e instalar diretamente dentro do app (100% offline). */
export const PIPER_WEB_VOICES: PiperVoiceSpec[] = [
  {
    id: 'de_DE-thorsten-medium',
    label: 'Piper · Thorsten (masculina, recomendada)',
    hint: 'Natural, clara e rápida — 100% offline após baixar.',
    sizeHint: '~63 MB',
  },
  {
    id: 'de_DE-thorsten-high',
    label: 'Piper · Thorsten High (máxima qualidade)',
    hint: 'Mais expressiva e detalhada — 100% offline após baixar.',
    sizeHint: '~110 MB',
  },
  {
    id: 'de_DE-kerstin-low',
    label: 'Piper · Kerstin (feminina)',
    hint: 'Voz feminina alemã — 100% offline após baixar.',
    sizeHint: '~60 MB',
  },
  {
    id: 'de_DE-ramona-low',
    label: 'Piper · Ramona (feminina)',
    hint: 'Alternativa feminina suave — 100% offline após baixar.',
    sizeHint: '~60 MB',
  },
];

export const GEMINI_TTS_VOICES = [
  { id: 'Kore', label: 'Gemini · feminina (Kore)', hint: 'Voz de estúdio; cada frase fica salva no aparelho.' },
  { id: 'Charon', label: 'Gemini · masculina (Charon)', hint: 'Voz de estúdio; cada frase fica salva no aparelho.' },
] as const;

// ---------------------------------------------------------------------------
// Cache permanente de clipes de áudio em IndexedDB

const DB_NAME = 'wortweg-audio-cache';
const STORE = 'clips';
let dbPromise: Promise<IDBDatabase> | null = null;

function openCacheDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function getCachedClip(key: string): Promise<Blob | null> {
  try {
    const db = await openCacheDb();
    return await new Promise<Blob | null>((resolve) => {
      const q = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      q.onsuccess = () => resolve((q.result as Blob | undefined) ?? null);
      q.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function putCachedClip(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignora quota cheia ou modo privado
  }
}

// ---------------------------------------------------------------------------
// Piper Web ONNX (@mintplex-labs/piper-tts-web@1.0.4 — igual ao Polish-App)

interface PiperWebLib {
  stored(): Promise<string[]>;
  download(voiceId: string, cb?: (p: { loaded: number; total: number }) => void): Promise<void>;
  remove?(voiceId: string): Promise<void>;
  predict(opts: { text: string; voiceId: string }): Promise<Blob>;
}

const PIPER_CDN = 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.4/+esm';
let piperLibPromise: Promise<PiperWebLib> | null = null;

async function loadPiperLib(): Promise<PiperWebLib> {
  if (!piperLibPromise) {
    piperLibPromise = (import(/* @vite-ignore */ PIPER_CDN) as Promise<PiperWebLib>).catch((e) => {
      piperLibPromise = null;
      throw e;
    });
  }
  return piperLibPromise;
}

/** Lista os IDs de vozes Piper já baixadas e instaladas localmente no aparelho. */
export async function storedPiperVoices(): Promise<string[]> {
  try {
    const lib = await loadPiperLib();
    return await lib.stored();
  } catch {
    return [];
  }
}

/** Baixa e instala uma voz Piper direto no app com progresso (0–100). */
export async function downloadPiperVoice(voiceId: string, onProgress?: (pct: number) => void): Promise<void> {
  const lib = await loadPiperLib();
  const have: string[] = await lib.stored().catch((): string[] => []);
  if (have.includes(voiceId)) {
    onProgress?.(100);
    return;
  }
  await lib.download(voiceId, (p) => {
    if (p && p.total > 0) onProgress?.(Math.min(100, Math.round((p.loaded / p.total) * 100)));
  });
  onProgress?.(100);
}

/** Remove uma voz Piper instalada para liberar espaço no aparelho. */
export async function removePiperVoice(voiceId: string): Promise<void> {
  try {
    const lib = await loadPiperLib();
    await lib.remove?.(voiceId);
  } catch {
    // ignora
  }
}

/** Sintetiza texto em alemão com a voz Piper instalada (e guarda o clipe no cache offline). */
export async function synthPiperWeb(text: string, voiceId: string, onProgress?: (pct: number) => void): Promise<Blob> {
  const key = `piper:${voiceId}|${text}`;
  const cached = await getCachedClip(key);
  if (cached) return cached;

  const lib = await loadPiperLib();
  const have: string[] = await lib.stored().catch((): string[] => []);
  if (!have.includes(voiceId)) {
    await lib.download(voiceId, (p) => {
      if (p && p.total > 0) onProgress?.(Math.min(100, Math.round((p.loaded / p.total) * 100)));
    });
  }
  const blob = await lib.predict({ text, voiceId });
  void putCachedClip(key, blob);
  return blob;
}

// ---------------------------------------------------------------------------
// Gemini Neural TTS (PCM → WAV + cache permanente em IndexedDB)

function pcmToWav(pcm: Uint8Array, sampleRate: number): Blob {
  const h = new ArrayBuffer(44);
  const d = new DataView(h);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  d.setUint32(4, 36 + pcm.length, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  d.setUint32(16, 16, true);
  d.setUint16(20, 1, true);
  d.setUint16(22, 1, true);
  d.setUint32(24, sampleRate, true);
  d.setUint32(28, sampleRate * 2, true);
  d.setUint16(32, 2, true);
  d.setUint16(34, 16, true);
  w(36, 'data');
  d.setUint32(40, pcm.length, true);
  const wavBytes = new Uint8Array(44 + pcm.length);
  wavBytes.set(new Uint8Array(h), 0);
  wavBytes.set(pcm, 44);
  return new Blob([wavBytes], { type: 'audio/wav' });
}

interface InlineAudio {
  data: string;
  mimeType?: string;
  mime_type?: string;
}

export async function synthGeminiTTS(text: string, voiceName: string, apiKey: string): Promise<Blob> {
  const key = `gemini:${voiceName}|${text}`;
  const cached = await getCachedClip(key);
  if (cached) return cached;
  if (!apiKey) throw new Error('Configure sua chave do Gemini em IA da conversa para usar esta voz.');

  const body = {
    contents: [{ parts: [{ text: `Say in German, with clear, natural pronunciation: ${text}` }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
    },
  };

  let lastErr: Error = new Error('Falha na voz do Gemini.');
  for (const model of ['gemini-2.5-flash-preview-tts', 'gemini-3.1-flash-tts-preview']) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    );
    if (!res.ok) {
      lastErr = new Error(res.status === 429 ? 'Limite gratuito do Gemini atingido por agora.' : `Gemini HTTP ${res.status}`);
      if (res.status !== 404 && res.status !== 400) break;
      continue;
    }
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { inlineData?: InlineAudio; inline_data?: InlineAudio }[] } }[];
    };
    const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData || p.inline_data);
    const inl = part?.inlineData ?? part?.inline_data;
    if (!inl?.data) {
      lastErr = new Error('Resposta do Gemini sem áudio.');
      continue;
    }
    const bin = atob(inl.data);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const mime = inl.mimeType ?? inl.mime_type ?? '';
    const rate = Number(mime.match(/rate=(\d+)/)?.[1] ?? 24000);
    const blob = pcmToWav(u8, rate);
    void putCachedClip(key, blob);
    return blob;
  }
  throw lastErr;
}
