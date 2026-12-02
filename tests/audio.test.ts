import { describe, expect, it } from 'vitest';
import { compilePack, renderText } from '../src/engine';
import { loadPackSource } from '../scripts/lib/loadPack';
import { planSpeech } from '../src/voice/plan';
import { speechWords, splitSentences, TEST_PHRASE, type AudioManifest } from '../src/voice/speechKey';
import { collectAudio } from '../scripts/lib/audioJobs';

const M: AudioManifest = {
  v: 1,
  s: { f: { 'Guten Tag!': 's1', 'Wie geht es?': 's2' }, m: { 'Guten Tag!': 's3' } },
  w: { f: { ich: 'w1', bin: 'w2', müde: 'w3' }, m: { ich: 'w4', bin: 'w5' } },
};

describe('áudio embutido: plano de fala', () => {
  it('usa a fala inteira quando existe, na voz pedida', () => {
    expect(planSpeech(M, ' Guten  Tag! ', 'f')).toEqual({ steps: [{ file: 's1', kind: 's' }], missing: 0 });
    expect(planSpeech(M, 'Guten Tag!', 'm')!.steps[0]!.file).toBe('s3');
  });

  it('junta frases pré-geradas e lê o resto palavra por palavra', () => {
    const p = planSpeech(M, 'Guten Tag! Ich bin müde. Wie geht es?', 'f')!;
    expect(p.steps.map((s) => s.file)).toEqual(['s1', 'w1', 'w2', 'w3', 's2']);
    expect(p.steps[3]!.end).toBe(true);
    expect(p.missing).toBe(0);
  });

  it('só troca de voz para a palavra que falta', () => {
    const p = planSpeech(M, 'Ich bin müde, Anton.', 'm')!;
    expect(p.steps.map((s) => s.file)).toEqual(['w4', 'w5', 'w3']);
    expect(p.missing).toBe(1);
  });

  it('null quando nada tem áudio', () => {
    expect(planSpeech(M, 'Xyz.', 'f')).toBeNull();
  });

  it('divide frases e palavras', () => {
    expect(splitSentences('Ja. Nein! Was? „Gut.“ Ende')).toEqual(['Ja.', 'Nein!', 'Was?', '„Gut.“', 'Ende']);
    expect(speechWords('Um 14 Uhr – im Café „Sonnenschein“.')).toEqual(['um', '14', 'uhr', 'im', 'café', 'sonnenschein']);
  });
});

describe('áudio embutido: cobertura do pacote', () => {
  const { pack } = compilePack(loadPackSource('src/data/packs/de'));
  const { manifest, jobs } = collectAudio(pack);

  it('toda oração dos capítulos e fala offline tem áudio inteiro, na voz do NPC', () => {
    for (const ch of pack.chapters) {
      for (const sc of ch.scenes) for (const p of sc.paragraphs) for (const s of p.sentences) {
        const t = renderText([s]);
        if (/\p{L}/u.test(t)) expect(planSpeech(manifest, t, 'f')!.steps).toHaveLength(1);
      }
      const m = ch.voice_mission;
      if (!m?.offline) continue;
      const v = pack.npcs[m.npc]!.voice ?? 'f';
      for (const n of Object.values(m.offline.nodes)) expect(manifest.s[v][renderText(n.npc)], `${ch.id} ${m.npc}`).toBeDefined();
    }
    expect(manifest.s.f[TEST_PHRASE]).toBeDefined();
  });

  it('toda forma do léxico tem áudio nas duas vozes (falas da IA)', () => {
    for (const e of Object.values(pack.lexicon)) {
      if (e.pos === 'chunk') continue;
      for (const f of e.forms) for (const w of speechWords(f.f)) {
        expect(manifest.w.f[w], w).toBeDefined();
        expect(manifest.w.m[w], w).toBeDefined();
      }
    }
  });

  it('nomes de arquivo únicos', () => {
    expect(new Set(jobs.map((j) => j.id)).size).toBe(jobs.length);
  });
});
