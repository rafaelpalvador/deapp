import { annotate, type AnnotateIssue } from '../lexicon/annotate';
import { buildLexicon, type Lexicon } from '../lexicon/lexicon';
import type {
  Chapter, ChapterSource, CompiledPack, Diagnostic, DialogueNode, GrammarItem, MicroScene, Mission,
  OfflineDialogue, OfflineDialogueSource, PackSource, Paragraph, Scene, Sentence, Where,
} from '../types';

export interface CompileResult {
  pack: CompiledPack;
  lexicon: Lexicon;
  diagnostics: Diagnostic[];
}

function issueToDiagnostic(issue: AnnotateIssue, where: Where): Diagnostic {
  const w = { ...where, sentence: issue.sentence };
  switch (issue.kind) {
    case 'unknown':
      return {
        rule: 'X6', severity: 'error', where: w,
        message: `Forma "${issue.surface}" não está no léxico. Adicione-a a lexicon.yaml (ou marque nome próprio com @).`,
      };
    case 'ambiguous':
      return {
        rule: 'X6', severity: 'error', where: w,
        message: `Forma "${issue.surface}" é ambígua (${issue.lemmas!.join(', ')}); use {${issue.surface}|lema}.`,
      };
    case 'forced_missing':
      return {
        rule: 'X6', severity: 'error', where: w,
        message: `{${issue.surface}|${issue.lemmas![0]}}: o lema "${issue.lemmas![0]}" não está no léxico.`,
      };
  }
}

export function annotateWithDiagnostics(
  text: string,
  lexicon: Lexicon,
  where: Where,
  diagnostics: Diagnostic[],
): Sentence[] {
  const { sentences, issues } = annotate(text, lexicon);
  issues.forEach((i) => diagnostics.push(issueToDiagnostic(i, where)));
  return sentences;
}

function compileDialogue(
  src: OfflineDialogueSource,
  chapter: string,
  lexicon: Lexicon,
  diagnostics: Diagnostic[],
): OfflineDialogue {
  const at = (node: string): Where => ({ chapter, scene: `dialogue:${src.id}`, paragraph: node });
  const nodes: Record<string, DialogueNode> = {};
  for (const [id, n] of Object.entries(src.nodes ?? {})) {
    nodes[id] = {
      npc: annotateWithDiagnostics(n.npc, lexicon, at(id), diagnostics),
      options: (n.options ?? []).map((o) => ({
        say: annotateWithDiagnostics(o.say, lexicon, at(id), diagnostics),
        next: o.next,
      })),
      end: !!n.end,
    };
  }
  return {
    id: src.id,
    start: src.start,
    fallback: annotateWithDiagnostics(src.fallback ?? '', lexicon, at('fallback'), diagnostics),
    nodes,
  };
}

function compileChapter(
  src: ChapterSource,
  index: number,
  levelIndex: number,
  lexicon: Lexicon,
  diagnostics: Diagnostic[],
  dialogues: Record<string, OfflineDialogueSource>,
): Chapter {
  const chapter = src.id;
  const scenes: Scene[] = src.scenes.map((sc) => {
    const paragraphs: Paragraph[] = sc.paragraphs.map((text, pi) => {
      const id = `${sc.id}.p${pi + 1}`;
      return { id, sentences: annotateWithDiagnostics(text, lexicon, { chapter, scene: sc.id, paragraph: id }, diagnostics) };
    });
    const choices = (sc.choices ?? []).map((c, ci) => {
      const id = `${sc.id}.c${ci + 1}`;
      return {
        id,
        text: annotateWithDiagnostics(c.text, lexicon, { chapter, scene: sc.id, choice: id }, diagnostics),
        goto: c.goto,
        ...(c.set ? { set: c.set } : {}),
        ...(c.affinity ? { affinity: c.affinity } : {}),
      };
    });
    return {
      id: sc.id,
      ...(sc.image ? { image: sc.image } : {}),
      paragraphs,
      ...(sc.next ? { next: sc.next } : {}),
      choices,
    };
  });

  let voice_mission: Mission | undefined;
  if (src.voice_mission) {
    const m = src.voice_mission;
    voice_mission = {
      npc: m.npc,
      goal_pt: m.goal_pt,
      success_criteria: m.success_criteria,
      max_turns: m.max_turns,
      ...(m.offline_dialogue ? { offline_dialogue: m.offline_dialogue } : {}),
      starter_hints: (m.starter_hints ?? []).map((h) =>
        annotateWithDiagnostics(h, lexicon, { chapter, scene: 'voice_mission' }, diagnostics)),
    };
    if (m.offline_dialogue) {
      const d = dialogues[m.offline_dialogue];
      if (!d) {
        diagnostics.push({
          rule: 'L13', severity: 'error', where: { chapter, scene: 'voice_mission' },
          message: `offline_dialogue "${m.offline_dialogue}" não existe em dialogues/.`,
        });
      } else {
        voice_mission.offline = compileDialogue(d, chapter, lexicon, diagnostics);
      }
    }
  }

  for (const lemma of src.new_lemmas) {
    if (!lexicon.entries[lemma]) {
      diagnostics.push({
        rule: 'X5', severity: 'error', lemma, where: { chapter },
        message: `"${lemma}" está em new_lemmas mas não existe no léxico.`,
      });
    }
  }

  return {
    id: src.id,
    index,
    levelIndex,
    cefr: src.cefr,
    title: src.title,
    new_lemmas: [...src.new_lemmas],
    new_grammar: [...(src.new_grammar ?? [])],
    limits: { ...(src.limits ?? {}) },
    start: src.scenes[0]?.id ?? '',
    scenes,
    ...(voice_mission ? { voice_mission } : {}),
  };
}

/** Compila um pacote-fonte: indexa o léxico e anota todo o texto. Não faz I/O. */
export function compilePack(src: PackSource): CompileResult {
  const diagnostics: Diagnostic[] = [];

  const grammar: Record<string, GrammarItem> = {};
  for (const g of src.grammar) {
    if (grammar[g.id]) {
      diagnostics.push({ rule: 'X4', severity: 'error', message: `Item gramatical duplicado: "${g.id}".` });
    }
    grammar[g.id] = g;
  }
  for (const g of src.grammar) {
    for (const r of g.requires ?? []) {
      if (!grammar[r]) {
        diagnostics.push({ rule: 'X4', severity: 'error', message: `"${g.id}" requer "${r}", que não existe.` });
      }
    }
  }

  const { lexicon, diagnostics: lexDiag } = buildLexicon(src.lexicon, new Set(Object.keys(grammar)));
  diagnostics.push(...lexDiag);

  for (const lemma of src.meta.seed) {
    if (!lexicon.entries[lemma]) {
      diagnostics.push({ rule: 'X5', severity: 'error', lemma, message: `Seed "${lemma}" não existe no léxico.` });
    }
  }

  const levelCount: Record<string, number> = {};
  const chapters = src.chapters.map((c, i) => {
    const li = levelCount[c.cefr] ?? 0;
    levelCount[c.cefr] = li + 1;
    return compileChapter(c, i, li, lexicon, diagnostics, src.dialogues ?? {});
  });

  const npcs = Object.fromEntries(src.npcs.map((n) => [n.id, n]));

  const micro: MicroScene[] = (src.micro ?? []).map((m) => {
    const after = src.chapters.findIndex((c) => c.id === m.after);
    if (after < 0) {
      diagnostics.push({ rule: 'L14', severity: 'error', where: { scene: `micro:${m.id}` }, message: `Microcena "${m.id}": capítulo "${m.after}" não existe.` });
    }
    return {
      id: m.id,
      after,
      lemmas: [...(m.lemmas ?? [])],
      paragraphs: (m.paragraphs ?? []).map((text, pi) => {
        const id = `${m.id}.p${pi + 1}`;
        return { id, sentences: annotateWithDiagnostics(text, lexicon, { scene: `micro:${m.id}`, paragraph: id }, diagnostics) };
      }),
    };
  });

  return {
    pack: {
      id: src.meta.id,
      language: src.meta.language,
      native: src.meta.native,
      title: src.meta.title,
      seed: [...src.meta.seed],
      names: [...(src.meta.names ?? [])],
      lexicon: lexicon.entries,
      grammar,
      npcs,
      chapters,
      micro,
    },
    lexicon,
    diagnostics,
  };
}
