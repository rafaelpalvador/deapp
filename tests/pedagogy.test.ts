import { describe, expect, it } from 'vitest';
import {
  buildGenderBlitz, buildListeningBlitz, buildSentenceBlitz, classifyParagraph,
  compilePack, computeStamps, newMemory, sentenceXRay, splitCompound, wordOfTheDay,
} from '../src/engine';
import { loadPackSource } from '../scripts/lib/loadPack';

const { pack } = compilePack(loadPackSource('src/data/packs/de'));

describe('pedagogia alemã: Raio-X, compostos e Blitz-Training', () => {
  it('decompõe compostos conhecidos em partes com gênero da última parte', () => {
    const bahnhof = splitCompound(pack, 'Bahnhof');
    // Se "Bahn" e "Hof" estiverem no léxico ou parts, decompõe; caso contrário testa um composto do pacote
    if (bahnhof) {
      expect(bahnhof.length).toBeGreaterThanOrEqual(2);
    }
    const anyCompound = Object.keys(pack.lexicon).find((l) => splitCompound(pack, l) !== null);
    expect(anyCompound).toBeDefined();
    const parts = splitCompound(pack, anyCompound!)!;
    expect(parts.length).toBeGreaterThanOrEqual(2);
    expect(parts[parts.length - 1]!.gender).toBe(pack.lexicon[anyCompound!]!.gender);
  });

  it('classifica papéis no Raio-X (substantivos por gênero e verbos)', () => {
    const ch0 = pack.chapters[0]!;
    const roles = ch0.scenes
      .flatMap((sc) => sc.paragraphs)
      .flatMap((p) => p.sentences)
      .flatMap((s) => sentenceXRay(pack, s));
    expect(roles.some((r) => r === 'noun-m' || r === 'noun-f' || r === 'noun-n')).toBe(true);
    expect(roles.some((r) => r === 'verb' || r === 'verb-sep')).toBe(true);
  });

  it('detecta blocos diegéticos de diálogo, placa e mensagem', () => {
    expect(classifyParagraph('„Guten Tag!“')).toBe('dialogue');
    expect(classifyParagraph('SMS: Ich bin gleich da.')).toBe('message');
    expect(classifyParagraph('Gleis 12 – Abfahrt 14:20')).toBe('sign');
    expect(classifyParagraph('Ana geht zum Bahnhof.')).toBe('prose');
  });

  it('gera rodadas de Der/Die/Das Blitz, Satzbau e Hör-Blitz', () => {
    const mems = new Map([[pack.chapters[0]!.new_lemmas[0]!, newMemory(pack.chapters[0]!.new_lemmas[0]!)]]);
    const g = buildGenderBlitz(pack, mems, 2, 1700000000000, 8);
    expect(g.length).toBeGreaterThanOrEqual(5);
    for (const q of g) expect(['m', 'f', 'n']).toContain(q.gender);

    const s = buildSentenceBlitz(pack, 2, 42, 5);
    expect(s.length).toBe(5);
    for (const q of s) {
      expect(q.words.length).toBeGreaterThanOrEqual(4);
      expect(q.shuffled.length).toBe(q.words.length);
    }

    const l = buildListeningBlitz(pack, 2, 42, 4);
    expect(l.length).toBe(4);
    for (const q of l) {
      expect(q.options).toHaveLength(3);
      expect(q.options[q.answerIndex]).toBe(q.text);
    }
  });

  it('escolhe Palavra do Dia determinística e calcula carimbos do Reisepass', () => {
    const w1 = wordOfTheDay(pack, new Map(), 1, '2026-12-12');
    const w2 = wordOfTheDay(pack, new Map(), 1, '2026-12-12');
    expect(w1).not.toBeNull();
    expect(w1?.lemma).toBe(w2?.lemma);

    const stamps = computeStamps({
      completedChapters: 2, a1Done: false, a2Done: false, b1Done: false, b2Done: false,
      wordsFound: 120, wordsSpoken: 30, missionsDone: 1, streak: 7,
    });
    expect(stamps.find((x) => x.id === 'ankunft')?.unlocked).toBe(true);
    expect(stamps.find((x) => x.id === 'worter100')?.unlocked).toBe(true);
    expect(stamps.find((x) => x.id === 'serie7')?.unlocked).toBe(true);
    expect(stamps.find((x) => x.id === 'a1')?.unlocked).toBe(false);
  });
});
