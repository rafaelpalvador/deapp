// Missão de conversa (SPEC §9): análise determinística da fala do jogador,
// critérios de sucesso, diálogo offline e anotações do Caderno de Campo.
// Nada de IA aqui: a camada /src/ai usa estas funções.

import { CEFR } from '../cefr';
import { annotate, countableWords, renderText } from '../lexicon/annotate';
import type { Lexicon } from '../lexicon/lexicon';
import { grammarBefore, knownAfter } from '../linter/known';
import type { HintLevel, MemoryEvent } from '../progress/memory';
import type { Chapter, CompiledPack, DialogueNode, OfflineDialogue, Profile, Sentence, SuccessCriterion } from '../types';
import type { GeneratedContext } from '../linter/lintGenerated';

export interface UtteranceAnalysis {
  sentences: Sentence[];
  /** Lemas reconhecidos (sem repetição, na ordem). */
  lemmas: string[];
  /** Palavras que não existem no léxico do pacote. */
  unknownForms: string[];
  wordCount: number;
}

/** Analisa uma fala do jogador (transcrição do STT ou texto digitado). */
export function analyzeUtterance(text: string, lexicon: Lexicon, names: Set<string> = new Set()): UtteranceAnalysis {
  const { sentences, issues } = annotate(text, lexicon);
  const lemmas: string[] = [];
  let wordCount = 0;
  for (const s of sentences) {
    for (const t of countableWords(s)) {
      wordCount++;
      if (t.l && !lemmas.includes(t.l)) lemmas.push(t.l);
    }
  }
  const unknownForms = [...new Set(issues.map((i) => i.surface))].filter((f) => !names.has(f));
  return { sentences, lemmas, unknownForms, wordCount };
}

/** Um critério é cumprido quando UMA mesma fala satisfaz any_lemma (e and_any, se houver). */
export function criterionMet(c: SuccessCriterion, utteranceLemmas: Iterable<string>): boolean {
  const set = new Set(utteranceLemmas);
  const any = c.any_lemma.some((l) => set.has(l));
  const and = !c.and_any?.length || c.and_any.some((l) => set.has(l));
  return any && and;
}

/** Atualiza o estado dos critérios com uma nova fala (critério cumprido continua cumprido). */
export function updateCriteria(criteria: SuccessCriterion[], status: boolean[], utteranceLemmas: string[]): boolean[] {
  return criteria.map((c, i) => status[i] || criterionMet(c, utteranceLemmas));
}

/** Contexto de validação das falas do NPC: o que o jogador conhece ao fim do capítulo. */
export function missionContext(pack: CompiledPack, chapter: Chapter, profile: Profile): GeneratedContext {
  const p = CEFR[chapter.cefr];
  return {
    known: knownAfter(pack, chapter.index, profile),
    grammar: grammarBefore(pack, chapter.index + 1),
    maxWords: p.npcMaxWords,
    newWordBudget: p.npcNewPerReply,
    names: missionNames(pack),
  };
}

/** Nomes próprios permitidos (pack.names + palavras dos nomes dos NPCs). */
export function missionNames(pack: CompiledPack): Set<string> {
  const out = new Set(pack.names);
  for (const npc of Object.values(pack.npcs)) {
    for (const part of npc.name.split(/\s+/)) if (!pack.lexicon[part]) out.add(part);
  }
  return out;
}

/** Todas as formas dos lemas conhecidos (para o prompt: a IA vê exatamente o que pode escrever). */
export function allowedForms(pack: CompiledPack, known: Set<string>): string[] {
  const out = new Set<string>();
  for (const l of known) {
    const e = pack.lexicon[l];
    if (!e) continue;
    if (e.pos === 'chunk') out.add(e.lemma);
    else e.forms.forEach((f) => out.add(f.f));
  }
  return [...out].sort((a, b) => a.localeCompare(b, 'de'));
}

/** Até quantos lemas a lista inteira (só lemas, sem formas) ainda cabe no prompt. */
export const PROMPT_LEMMA_LIMIT = 1500;
/** Quantos capítulos anteriores entram no foco quando a lista inteira não cabe mais. */
const FOCUS_CHAPTERS = 4;

export type PromptVocabulary =
  /** A1–A2: todas as formas, exatamente como a IA pode escrever. */
  | { mode: 'forms'; items: string[]; focus: string[] }
  /** B1–B2 enquanto couber: todos os lemas conhecidos (a IA flexiona). */
  | { mode: 'lemmas'; items: string[]; focus: string[] }
  /** Acima do limite: só os lemas recentes; o resto fica por conta do linter. */
  | { mode: 'focus'; items: string[]; focus: string[] };

/**
 * Vocabulário do prompt do NPC (SPEC §9.3, §11). `focus` são os lemas novos do
 * capítulo, que a conversa deve preferir. O linter continua sendo a garantia.
 */
export function promptVocabulary(pack: CompiledPack, chapter: Chapter, known: Set<string>): PromptVocabulary {
  const focus = chapter.new_lemmas.filter((l) => known.has(l));
  if (CEFR[chapter.cefr].fullWhitelistInPrompt) return { mode: 'forms', items: allowedForms(pack, known), focus };
  const lemmas = [...known].filter((l) => pack.lexicon[l]).sort((a, b) => a.localeCompare(b, 'de'));
  if (lemmas.length <= PROMPT_LEMMA_LIMIT) return { mode: 'lemmas', items: lemmas, focus };
  const recent = new Set<string>();
  for (const ch of pack.chapters.slice(Math.max(0, chapter.index - FOCUS_CHAPTERS), chapter.index + 1)) {
    ch.new_lemmas.forEach((l) => known.has(l) && recent.add(l));
  }
  return { mode: 'focus', items: [...recent].sort((a, b) => a.localeCompare(b, 'de')), focus };
}

// ---------------------------------------------------------------------------
// Diálogo offline

export function dialogueNode(d: OfflineDialogue, id: string): DialogueNode {
  const n = d.nodes[id];
  if (!n) throw new Error(`Nó "${id}" não existe no diálogo ${d.id}`);
  return n;
}

function lemmaSet(sentences: Sentence[]): Set<string> {
  const out = new Set<string>();
  sentences.forEach((s) => countableWords(s).forEach((t) => { if (t.l) out.add(t.l); }));
  return out;
}

/**
 * Qual opção do nó o jogador disse? Pontua pela fração dos lemas da opção
 * presentes na fala. Devolve o índice da melhor opção com score ≥ minScore.
 */
export function matchOption(node: DialogueNode, utteranceLemmas: string[], minScore = 0.6): { index: number; score: number } | null {
  const said = new Set(utteranceLemmas);
  let best: { index: number; score: number } | null = null;
  node.options.forEach((o, index) => {
    const want = lemmaSet(o.say);
    if (!want.size) return;
    let hit = 0;
    want.forEach((l) => { if (said.has(l)) hit++; });
    const score = hit / want.size;
    if (score >= minScore && (!best || score > best.score)) best = { index, score };
  });
  return best;
}

export function optionText(node: DialogueNode, index: number): string {
  return renderText(node.options[index]!.say);
}

/** Caminhos do início a um final (para lint e testes). */
export function dialoguePaths(d: OfflineDialogue, max = 200): string[][] {
  const out: string[][] = [];
  const walk = (id: string, acc: string[]) => {
    if (out.length >= max || acc.includes(id)) return;
    const n = d.nodes[id];
    if (!n) return;
    const path = [...acc, id];
    if (n.end || !n.options.length) out.push(path);
    else n.options.forEach((o) => walk(o.next, path));
  };
  walk(d.start, []);
  return out;
}

// ---------------------------------------------------------------------------
// Caderno de Campo (versão offline, determinística)

export interface FieldNote {
  kind: 'goal' | 'recast' | 'vocab' | 'help' | 'natural' | 'grammar';
  text: string;
  /** Exemplo em alemão (já validado pelo linter quando vem da IA). */
  example?: string;
}

export interface MissionSummaryInput {
  criteriaStatus: boolean[];
  /** Correções que o NPC embutiu nas falas (recasts), em alemão. */
  recasts: string[];
  /** Lemas que o jogador usou. */
  usedLemmas: string[];
  /** Lemas dos starter_hints e critérios que o jogador não usou. */
  suggestedLemmas: string[];
  notUnderstood: number;
  translations: number;
}

/** Até 3 anotações objetivas, sem IA (SPEC §9.5). */
export function offlineFieldNotes(input: MissionSummaryInput): FieldNote[] {
  const notes: FieldNote[] = [];
  const done = input.criteriaStatus.filter(Boolean).length;
  const total = input.criteriaStatus.length;
  notes.push({
    kind: 'goal',
    text: done === total
      ? 'Objetivo cumprido: você disse tudo o que a cena pedia.'
      : `Objetivo ${done}/${total}: faltou uma parte da missão. Tente de novo usando as frases de apoio.`,
  });
  if (input.recasts.length) {
    notes.push({ kind: 'recast', text: 'O NPC repetiu uma frase sua do jeito natural:', example: input.recasts[0] });
  }
  const unused = input.suggestedLemmas.filter((l) => !input.usedLemmas.includes(l));
  if (notes.length < 3 && unused.length) {
    notes.push({ kind: 'vocab', text: `Palavras da cena que você ainda pode usar: ${unused.slice(0, 4).join(', ')}.` });
  }
  if (notes.length < 3 && (input.notUnderstood > 0 || input.translations > 0)) {
    notes.push({
      kind: 'help',
      text: `Você pediu ajuda ${input.notUnderstood + input.translations}× (repetições e traduções). Essas palavras voltam nas próximas cenas.`,
    });
  }
  return notes.slice(0, 3);
}

// ---------------------------------------------------------------------------
// Memória

export interface MissionLog {
  /** Lemas que o jogador disse (reconhecidos no léxico). */
  playerLemmas: string[];
  /** Lemas das falas do NPC que o jogador ouviu/leu. */
  heardLemmas: string[];
  /** Maior nível de dica por lema (toques nas falas do NPC). */
  hints: Map<string, HintLevel>;
  /** Lemas das falas em que o jogador apertou "Não entendi". */
  notUnderstood: string[];
}

/**
 * Eventos de memória de uma missão (SPEC §9.5): ouvir = passagem, dica = dica,
 * "Não entendi" = fricção leve (dica nível 1), dizer = spoken_ok.
 */
export function missionEvents(chapterId: string, log: MissionLog): { lemma: string; event: MemoryEvent }[] {
  const ctx = `${chapterId}/mission`;
  const out: { lemma: string; event: MemoryEvent }[] = [];
  const nu = new Set(log.notUnderstood);
  const heard = new Set([...log.heardLemmas, ...log.notUnderstood, ...log.hints.keys()]);
  for (const lemma of heard) {
    const level = log.hints.get(lemma) ?? (nu.has(lemma) ? 1 : 0);
    out.push({ lemma, event: level ? { type: 'hint', level, ctx } : { type: 'pass', ctx } });
  }
  for (const lemma of new Set(log.playerLemmas)) out.push({ lemma, event: { type: 'spoken_ok', ctx } });
  return out;
}

/** Descrição de um critério em português (para o prompt e o Caderno de Campo). */
export function describeCriterion(c: SuccessCriterion): string {
  const any = c.any_lemma.map((l) => `"${l}"`).join(' ou ');
  return c.and_any?.length ? `dizer ${any} junto com ${c.and_any.map((l) => `"${l}"`).join(' ou ')}` : `dizer ${any}`;
}
