// Lista tudo o que o app pode falar com áudio pré-gerado (SPEC §8.1), usando
// exatamente o mesmo texto que a UI passa para tts().speak().
import { createHash } from 'node:crypto';
import { renderText, type CompiledPack } from '../../src/engine';
import { speechKey, TEST_PHRASE, VOICES, type AudioManifest, type VoiceId } from '../../src/voice/speechKey';

export interface AudioJob {
  /** Nome do arquivo sem extensão. */
  id: string;
  voice: VoiceId;
  text: string;
  /** Palavra solta: o silêncio das pontas é cortado (para ler palavra por palavra). */
  word: boolean;
}

function fileId(voice: VoiceId, kind: 's' | 'w', text: string): string {
  return createHash('sha1').update(`${voice}|${kind}|${text}`).digest('hex').slice(0, 16);
}

export function npcVoice(pack: CompiledPack, npcId: string): VoiceId {
  return pack.npcs[npcId]?.voice === 'm' ? 'm' : 'f';
}

export function collectAudio(pack: CompiledPack): { manifest: AudioManifest; jobs: AudioJob[] } {
  const manifest: AudioManifest = { v: 1, s: { f: {}, m: {} }, w: { f: {}, m: {} } };
  const jobs: AudioJob[] = [];

  const phrase = (voice: VoiceId, raw: string) => {
    const text = speechKey(raw);
    if (!/\p{L}/u.test(text) || manifest.s[voice][text]) return;
    const id = fileId(voice, 's', text);
    manifest.s[voice][text] = id;
    jobs.push({ id, voice, text, word: false });
  };
  const words = new Set<string>();
  const addWord = (w: string) => {
    const t = w.toLowerCase();
    if (/[\p{L}\p{N}]/u.test(t) && !/\s/.test(t)) words.add(t);
  };

  // Leitura: uma fala por oração (Reader).
  for (const ch of pack.chapters) {
    for (const sc of ch.scenes) {
      for (const p of sc.paragraphs) for (const s of p.sentences) phrase('f', renderText([s]));
      for (const c of sc.choices) for (const s of c.text) for (const t of s.tokens) if (t.k !== 'p') addWord(t.s);
      for (const p of sc.paragraphs) for (const s of p.sentences) for (const t of s.tokens) if (t.k !== 'p') addWord(t.s);
    }
    // Missão offline: cada fala do NPC inteira, na voz do NPC.
    const m = ch.voice_mission;
    if (m?.offline) {
      const v = npcVoice(pack, m.npc);
      phrase(v, renderText(m.offline.fallback));
      for (const n of Object.values(m.offline.nodes)) {
        phrase(v, renderText(n.npc));
        for (const o of n.options) for (const s of o.say) for (const t of s.tokens) if (t.k !== 'p') addWord(t.s);
      }
    }
  }
  // Microcenas: um parágrafo por vez.
  for (const ms of pack.micro) {
    for (const p of ms.paragraphs) {
      phrase('f', renderText(p.sentences));
      for (const s of p.sentences) for (const t of s.tokens) if (t.k !== 'p') addWord(t.s);
    }
  }
  phrase('f', TEST_PHRASE);

  // Palavras: todas as formas do léxico (o que a IA pode usar), nomes e números.
  const ARTICLE = { m: 'der', f: 'die', n: 'das' } as const;
  for (const e of Object.values(pack.lexicon)) {
    if (e.pos === 'chunk') {
      phrase('f', e.lemma); // o painel de dicas fala o lema do chunk
      continue;
    }
    if (e.pos === 'noun' && e.gender) {
      // Substantivo com artigo em faixa única (flashcards, glossário e Der/Die/Das Blitz).
      phrase('f', `${ARTICLE[e.gender]} ${e.lemma}`);
    }
    for (const f of e.forms) addWord(f.f);
  }
  for (const n of pack.names) addWord(n);
  for (let i = 0; i <= 100; i++) addWord(String(i));

  for (const voice of VOICES) {
    for (const w of [...words].sort()) {
      // Com ponto final o Piper termina a palavra com queda natural (sem ele, corta o fim).
      const text = `${w}.`;
      const id = fileId(voice, 'w', text);
      manifest.w[voice][w] = id;
      jobs.push({ id, voice, text, word: true });
    }
  }
  return { manifest, jobs };
}
