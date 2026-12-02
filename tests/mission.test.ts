import { describe, expect, it } from 'vitest';
import {
  analyzeUtterance, compilePack, missionEvents, describeCriterion, criterionMet, dialoguePaths, matchOption, missionContext, missionNames, promptVocabulary, annotate,
  offlineFieldNotes, updateCriteria, lintGenerated, renderText, type PackSource,
} from '../src/engine';
import { loadPackSource } from '../scripts/lib/loadPack';
import { check, rules } from './helpers';
import { npcSystemPrompt } from '../src/ai/prompt';

const deSource = (): PackSource => structuredClone(loadPackSource('src/data/packs/de'));
const { pack, lexicon } = compilePack(deSource());
const ch1 = pack.chapters[0]!;
const ch2 = pack.chapters[1]!;

describe('análise da fala', () => {
  it('reconhece lemas, inclusive chunks e formas flexionadas', () => {
    const a = analyzeUtterance('Ich möchte einen Kaffee. Wie viel kostet das?', lexicon);
    expect(a.lemmas).toEqual(expect.arrayContaining(['ich', 'möchten', 'ein', 'Kaffee', 'wie viel', 'kosten']));
    expect(a.unknownForms).toEqual([]);
  });

  it('lista palavras fora do léxico, mas ignora nomes permitidos', () => {
    const names = missionNames(pack);
    const a = analyzeUtterance('Hallo Jonas, ich möchte Motorrad', lexicon, names);
    expect(a.unknownForms).toContain('Motorrad');
    expect(a.unknownForms).not.toContain('Jonas');
  });
});

describe('critérios', () => {
  const [c1, c2] = ch1.voice_mission!.success_criteria;
  it('exige any_lemma e and_any na mesma fala', () => {
    expect(criterionMet(c1!, ['wo', 'Schlüssel'])).toBe(true);
    expect(criterionMet(c1!, ['Schlüssel'])).toBe(false);
    expect(criterionMet(c2!, ['Zimmer', 'klein'])).toBe(true);
  });

  it('critério cumprido continua cumprido', () => {
    const crit = ch1.voice_mission!.success_criteria;
    let s = updateCriteria(crit, [false, false], ['wo', 'sein', 'der', 'Schlüssel']);
    expect(s).toEqual([true, false]);
    s = updateCriteria(crit, s, ['ja']);
    expect(s).toEqual([true, false]);
  });
});

describe('diálogo offline', () => {
  it('os dois capítulos têm diálogo com caminho até o fim', () => {
    for (const ch of [ch1, ch2]) {
      const d = ch.voice_mission!.offline!;
      expect(d).toBeDefined();
      expect(dialoguePaths(d).length).toBeGreaterThan(0);
    }
  });

  it('casa a fala do jogador com a opção certa', () => {
    const d = ch2.voice_mission!.offline!;
    const node = d.nodes[d.start]!;
    const tee = analyzeUtterance('Einen Tee, bitte!', lexicon).lemmas;
    expect(matchOption(node, tee)?.index).toBe(1);
    expect(matchOption(node, ['danke'])).toBeNull();
  });

  it('falas do NPC passam no linter de texto gerado', () => {
    const ctx = missionContext(pack, ch2, 'en');
    for (const n of Object.values(ch2.voice_mission!.offline!.nodes)) {
      const r = lintGenerated(renderText(n.npc), lexicon, { ...ctx, newWordBudget: 0 });
      expect(r.ok, renderText(n.npc)).toBe(true);
    }
  });
});

describe('regra L13', () => {
  const mutate = (fn: (s: PackSource) => void) => { const s = deSource(); fn(s); return check(s); };

  it('diálogo inexistente', () => {
    expect(rules(mutate((s) => { s.chapters[0]!.voice_mission!.offline_dialogue = 'nada'; }))).toContain('L13');
  });

  it('fala do NPC com palavra que o jogador ainda não viu', () => {
    // Kuchen só aparece no capítulo 2
    const d = mutate((s) => { s.dialogues!.ch01_weber!.nodes.ende!.npc = 'Hier ist der Kuchen, @Ana.'; });
    expect(rules(d)).toContain('L13');
  });

  it('opção que aponta para nó inexistente', () => {
    const d = mutate((s) => { s.dialogues!.ch01_weber!.nodes.zimmer!.options![0]!.next = 'fim'; });
    expect(rules(d)).toContain('L13');
  });

  it('diálogo sem final alcançável', () => {
    const d = mutate((s) => {
      const n = s.dialogues!.ch01_weber!.nodes;
      n.schluessel!.options = [{ say: 'Ja, danke!', next: 'bett' }];
    });
    expect(rules(d)).toContain('L13');
  });
});

describe('Caderno de Campo offline', () => {
  it('no máximo 3 anotações, a primeira sobre o objetivo', () => {
    const notes = offlineFieldNotes({
      criteriaStatus: [true, false], recasts: ['Ich möchte einen Kaffee.'], usedLemmas: ['ich'],
      suggestedLemmas: ['kosten', 'zahlen'], notUnderstood: 2, translations: 1,
    });
    expect(notes.length).toBeLessThanOrEqual(3);
    expect(notes[0]!.kind).toBe('goal');
    expect(notes[0]!.text).toContain('1/2');
    expect(notes[1]!.example).toBe('Ich möchte einen Kaffee.');
  });
});

describe('memória da missão', () => {
  it('ouvir = passagem, tocar = dica, não entendi = dica leve, dizer = spoken_ok', () => {
    const ev = missionEvents('c1', {
      playerLemmas: ['Schlüssel', 'wo', 'Schlüssel'],
      heardLemmas: ['hier', 'sein', 'Bett'],
      hints: new Map([['Bett', 3]]),
      notUnderstood: ['Lampe'],
    });
    const by = (l: string) => ev.filter((e) => e.lemma === l).map((e) => e.event);
    expect(by('hier')).toEqual([{ type: 'pass', ctx: 'c1/mission' }]);
    expect(by('Bett')).toEqual([{ type: 'hint', level: 3, ctx: 'c1/mission' }]);
    expect(by('Lampe')).toEqual([{ type: 'hint', level: 1, ctx: 'c1/mission' }]);
    expect(by('Schlüssel')).toEqual([{ type: 'spoken_ok', ctx: 'c1/mission' }]);
  });

  it('descreve critérios em português', () => {
    expect(describeCriterion({ any_lemma: ['Schlüssel'], and_any: ['wo'] })).toBe('dizer "Schlüssel" junto com "wo"');
  });
});

describe('missões do A2, B1 e B2', () => {
  const byId = (id: string) => pack.chapters.find((c) => c.id === id)!;

  it('reconhece Perfekt, verbos separáveis e chunks nas falas do A2', () => {
    const a = analyzeUtterance('Eine Fahrkarte nach Berlin, hin und zurück. Wann fährt der Zug ab?', lexicon, missionNames(pack));
    expect(a.lemmas).toEqual(expect.arrayContaining(['Fahrkarte', 'nach', 'hin und zurück', 'wann', 'Zug']));
    expect(a.unknownForms).toEqual([]);
    const crit = byId('de_a2_ch07').voice_mission!.success_criteria;
    expect(updateCriteria(crit, [false, false], a.lemmas)).toEqual([true, true]);
  });

  it('a missão com a médica aceita sintomas no plural e dativo', () => {
    const a = analyzeUtterance('Es geht mir nicht gut. Ich habe Kopfschmerzen. Wann nehme ich die Tablette?', lexicon, missionNames(pack));
    expect(a.unknownForms).toEqual([]);
    const crit = byId('de_a2_ch08').voice_mission!.success_criteria;
    expect(updateCriteria(crit, [false, false], a.lemmas)).toEqual([true, true]);
  });

  it('todo diálogo offline do A2 tem caminho até o fim', () => {
    for (const id of ['de_a2_ch06', 'de_a2_ch07', 'de_a2_ch08', 'de_a2_ch09', 'de_a2_ch10', 'de_a2_ch11', 'de_a2_ch12', 'de_b1_ch13', 'de_b1_ch14', 'de_b1_ch15', 'de_b1_ch16', 'de_b1_ch17', 'de_b1_ch18', 'de_b1_ch19', 'de_b1_ch20', 'de_b2_ch21', 'de_b2_ch22', 'de_b2_ch23', 'de_b2_ch24', 'de_b2_ch25', 'de_b2_ch26']) {
      const d = byId(id).voice_mission!.offline!;
      expect(dialoguePaths(d).length).toBeGreaterThan(0);
    }
  });

  it.each([
    ['de_a2_ch09', 'Die Wohnung beim Park ist heller als die Wohnung beim Bahnhof. Wann ist ein Termin frei?'],
    ['de_a2_ch10', 'Leider kann ich nicht kommen, weil ich lernen muss.'],
    ['de_a2_ch11', 'Ich habe Erfahrung, und ich spreche Englisch und Portugiesisch.'],
    ['de_a2_ch12', 'Ich werde dich vermissen. Ich besuche dich in Warschau.'],
    ['de_b1_ch13', 'Montag kann ich arbeiten. Gestern war das Café voll, und ein Kunde war laut.'],
    ['de_b1_ch14', 'Die Gitarre ist in der Nacht laut. Wenn Sie bis 22 Uhr üben, kann ich schlafen.'],
    ['de_b1_ch15', 'Ich möchte die Anmeldung machen. Brauchen Sie den Pass und den Mietvertrag?'],
    ['de_b1_ch16', 'Entschuldigung, wo ist der Bahnhof? An der Ampel links oder rechts?'],
    ['de_b1_ch17', 'Wir könnten am Samstag einen Ausflug in die Altstadt machen, wenn das Wetter gut ist.'],
    ['de_b1_ch18', 'Ich bin zuverlässig und pünktlich. Deshalb möchte ich die Stelle.'],
    ['de_b1_ch19', 'Ich fühle mich einsam, weil ich Heimweh habe.'],
    ['de_b1_ch20', 'Nächstes Jahr werde ich die Prüfung machen.'],
    ['de_b2_ch21', 'Zuerst wird der Text übersetzt, dann wird er geprüft.'],
    ['de_b2_ch22', 'Im Park wurden 2 Kinder von der Feuerwehr gerettet.'],
    ['de_b2_ch23', 'Ich hatte schon viel gearbeitet, nachdem ich den Auftrag bekommen hatte.'],
    ['de_b2_ch24', 'Es tut mir leid. Ich hätte dich anrufen können.'],
    ['de_b2_ch25', 'Nein danke, ich möchte nichts mehr. Das Essen war wirklich lecker.'],
    ['de_b2_ch26', 'Ich glaube, dass die neuen Leute die Regeln für den Müll nicht kennen.'],
  ])('a missão de %s aceita uma resposta típica', (id, utterance) => {
    const a = analyzeUtterance(utterance, lexicon, missionNames(pack));
    expect(a.unknownForms).toEqual([]);
    const crit = byId(id).voice_mission!.success_criteria;
    expect(updateCriteria(crit, crit.map(() => false), a.lemmas).every(Boolean)).toBe(true);
  });
});

describe('vocabulário do prompt (SPEC §9.3)', () => {
  const byId = (id: string) => pack.chapters.find((c) => c.id === id)!;
  const promptFor = (id: string) => {
    const chapter = byId(id);
    const ctx = missionContext(pack, chapter, 'base');
    const npc = pack.npcs[chapter.voice_mission!.npc]!;
    return npcSystemPrompt({ pack, chapter, npc, ctx, flags: {}, pendingGoals: [], allowNew: true, turnsLeft: 4 });
  };

  it('A1 e A2 recebem todas as formas, mesmo passando de 800', () => {
    const ch12 = byId('de_a2_ch12');
    const v = promptVocabulary(pack, ch12, missionContext(pack, ch12, 'base').known);
    expect(v.mode).toBe('forms');
    expect(v.items.length).toBeGreaterThan(800);
    expect(v.items).toContain('werde');
  });

  it('B1 recebe a lista de lemas e as palavras novas do capítulo', () => {
    const ch19 = byId('de_b1_ch19');
    const ctx = missionContext(pack, ch19, 'base');
    const v = promptVocabulary(pack, ch19, ctx.known);
    expect(v.mode).toBe('lemmas');
    expect(v.items).toContain('Heimweh');
    expect(v.items).not.toContain('Zukunft');
    expect(v.focus).toEqual(expect.arrayContaining(['Heimweh', 'sich']));
    expect(v.items.every((l) => ctx.known.has(l))).toBe(true);
  });

  it('o prompt do B1 traz os lemas, sem dicas vazias e sem dizer que ela acabou de chegar', () => {
    const p = promptFor('de_b1_ch20');
    expect(p).toContain('Use SOMENTE palavras destes lemas');
    expect(p).toContain('Zukunft');
    expect(p).not.toContain('acabou de chegar');
    expect(p).not.toContain('Frases que ela conhece para começar');
    expect(p).not.toContain('nada de passado');
  });

  it('o prompt do A1 continua com a lista de formas e as frases iniciais', () => {
    const p = promptFor('de_a1_ch01');
    expect(p).toContain('exatamente nestas formas');
    expect(p).toContain('Frases que ela conhece para começar');
  });
});

describe('tempos compostos (werden, hatte, hätte)', () => {
  const g = (text: string) => annotate(text, lexicon).sentences.flatMap((x) => x.g);

  it.each([
    ['Ich werde morgen nach Leipzig fahren.', 'futur1'],
    ['Wir werden die Prüfung bestehen.', 'futur1'],
    ['Ich lerne, weil ich die Prüfung machen werde.', 'futur1'],
    ['Das Formular wird hier gemacht.', 'passiv_praesens'],
    ['Das Formular muss heute gemacht werden.', 'passiv_praesens'],
    ['Der Brief wurde gestern geschrieben.', 'passiv_praeteritum'],
    ['Ich hatte schon gegessen.', 'plusquamperfekt'],
    ['Der Zug war schon gefahren.', 'plusquamperfekt'],
    ['Ich wäre gern gekommen.', 'konjunktiv2_vergangenheit'],
    ['Ich hätte das gern gemacht.', 'konjunktiv2_vergangenheit'],
  ])('"%s" → %s', (text, id) => {
    expect(g(text)).toContain(id);
  });

  it.each([
    'Es wird dunkel, und wir gehen nach Hause.',
    'Ich werde müde.',
    'Ich würde gern fahren.',
    'Ich habe gestern gearbeitet.',
    'Es wurde kalt.',
    'Ich hatte keine Zeit.',
  ])('"%s" não é futuro nem passiva', (text) => {
    const out = g(text);
    expect(out).not.toContain('futur1');
    expect(out).not.toContain('passiv_praesens');
    expect(out).not.toContain('passiv_praeteritum');
    expect(out).not.toContain('plusquamperfekt');
    expect(out).not.toContain('konjunktiv2_vergangenheit');
  });
});
