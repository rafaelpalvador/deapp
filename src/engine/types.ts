// Tipos centrais do engine. Nada aqui depende de UI, armazenamento ou IA.

export type Cefr = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type Pos =
  | 'noun' | 'verb' | 'adj' | 'adv' | 'pron' | 'art' | 'prep' | 'conj'
  | 'part' | 'num' | 'interj' | 'chunk' | 'other';

export interface Hints {
  /** Toque 1: emoji/ícone ou frase-exemplo. */
  visual?: string;
  /** Toque 2: definição monolíngue (só palavras conhecidas). */
  mono?: string;
  /** Segurar: tradução em pt-BR. */
  native?: string;
}

/** Forma extra no YAML: "Zimmers" ou { f: "den", g: ["akkusativ_artikel"] }. */
export type FormSpec = string | { f: string; g?: string[] };

export interface LexEntrySource {
  lemma: string;
  pos: Pos;
  gender?: 'm' | 'f' | 'n';
  plural?: string | null;
  forms?: FormSpec[];
  /** Desliga a geração automática de formas (plural, terminações de adjetivo). */
  auto?: boolean;
  separable?: { prefix: string; base: string };
  /**
   * Conjugação automática (SPEC §4): 'weak' gera presente, Präteritum, particípio e imperativo
   * de verbos regulares; 'strong' gera só as formas sempre regulares (ich, ihr) e o resto vai em forms.
   */
  conj?: 'weak' | 'strong';
  /** false: o próprio lema não conta como forma no texto (colide com forma de outro lema). */
  lemmaForm?: false;
  /** Só para pos: chunk. Sequência de palavras, ex.: ["es", "gibt"]. */
  pattern?: string[];
  /** Outras ordens do mesmo chunk, ex.: ["gibt", "es"] para "es gibt" (Wo gibt es…?). */
  variants?: string[][];
  parts?: string[];
  /** Itens gramaticais ativados por qualquer forma deste lema (ex.: möchten → modalverben). */
  grammar?: string[];
  hints?: Hints;
  cognate_en?: boolean;
  tags?: string[];
}

export interface LexForm {
  f: string;
  g: string[];
}

export interface LexEntry extends Omit<LexEntrySource, 'forms'> {
  forms: LexForm[];
}

export interface GrammarItem {
  id: string;
  level: Cefr;
  requires?: string[];
  label?: string;
  example?: string;
}

export interface Npc {
  id: string;
  name: string;
  persona: string;
  /** Voz do áudio embutido: f (padrão) ou m. */
  voice?: 'f' | 'm';
}

// ---------------------------------------------------------------------------
// Fonte (YAML)

export interface PackMeta {
  id: string;
  language: string;
  native: string;
  title: string;
  /** Lemas conhecidos desde o início (internacionalismos). */
  seed: string[];
  /** Ids dos capítulos em ordem (nome do arquivo sem extensão). */
  chapters: string[];
  /** Nomes próprios que a IA pode usar sem @ (personagens, cidade). */
  names?: string[];
}

/** Diálogo ramificado pré-escrito: a missão sem internet ou sem IA. */
export interface DialogueNodeSource {
  npc: string;
  options?: { say: string; next: string }[];
  end?: boolean;
}

export interface OfflineDialogueSource {
  id: string;
  start: string;
  /** Fala usada quando a IA falha (sem internet, ou nenhuma resposta passa no linter). */
  fallback: string;
  nodes: Record<string, DialogueNodeSource>;
}

/** Microcena de reciclagem pré-escrita (SPEC §10): micro/*.yaml. */
export interface MicroSceneSource {
  id: string;
  /** Disponível depois deste capítulo (id). Só usa o vocabulário conhecido até ele. */
  after: string;
  /** Lemas que a cena recicla. */
  lemmas: string[];
  paragraphs: string[];
}

export interface ChoiceSource {
  text: string;
  goto: string;
  set?: Record<string, string | number | boolean>;
  affinity?: Record<string, number>;
}

export interface SceneSource {
  id: string;
  image?: string;
  paragraphs: string[];
  next?: string;
  choices?: ChoiceSource[];
}

export interface SuccessCriterion {
  any_lemma: string[];
  and_any?: string[];
}

export interface MissionSource {
  npc: string;
  goal_pt: string;
  success_criteria: SuccessCriterion[];
  max_turns: number;
  starter_hints?: string[];
  offline_dialogue?: string;
}

export interface ChapterLimits {
  max_new?: number;
  min_coverage?: number;
}

export interface ChapterSource {
  id: string;
  cefr: Cefr;
  title: string;
  new_lemmas: string[];
  new_grammar?: string[];
  limits?: ChapterLimits;
  scenes: SceneSource[];
  voice_mission?: MissionSource;
}

export interface PackSource {
  meta: PackMeta;
  lexicon: LexEntrySource[];
  grammar: GrammarItem[];
  npcs: Npc[];
  chapters: ChapterSource[];
  dialogues?: Record<string, OfflineDialogueSource>;
  micro?: MicroSceneSource[];
}

// ---------------------------------------------------------------------------
// Compilado

/** w = palavra, n = nome próprio, # = número, p = pontuação */
export type TokenKind = 'w' | 'n' | '#' | 'p';

export interface Token {
  s: string;
  k: TokenKind;
  /** Lema resolvido (null = desconhecido). Só para k = 'w'. */
  l?: string | null;
  /** Itens gramaticais ativados por este token. */
  g?: string[];
  /** Parte não-inicial de um chunk ou partícula de verbo separável: não conta de novo. */
  tail?: true;
  /** Seguido de espaço. */
  ws: boolean;
}

export interface Sentence {
  tokens: Token[];
  /** União da gramática dos tokens + marcações [[g:...]]. */
  g: string[];
}

export interface Paragraph {
  id: string;
  sentences: Sentence[];
}

export interface Choice {
  id: string;
  text: Sentence[];
  goto: string;
  set?: Record<string, string | number | boolean>;
  affinity?: Record<string, number>;
}

export interface Scene {
  id: string;
  image?: string;
  paragraphs: Paragraph[];
  next?: string;
  choices: Choice[];
}

export interface DialogueNode {
  npc: Sentence[];
  options: { say: Sentence[]; next: string }[];
  end: boolean;
}

export interface OfflineDialogue {
  id: string;
  start: string;
  fallback: Sentence[];
  nodes: Record<string, DialogueNode>;
}

export interface MicroScene {
  id: string;
  /** Índice do capítulo depois do qual a cena fica disponível. */
  after: number;
  lemmas: string[];
  paragraphs: Paragraph[];
}

export interface Mission extends Omit<MissionSource, 'starter_hints'> {
  starter_hints: Sentence[][];
  offline?: OfflineDialogue;
}

export interface Chapter {
  id: string;
  /** Posição no pacote (0-based). */
  index: number;
  /** Posição dentro do nível CEFR (0-based). */
  levelIndex: number;
  cefr: Cefr;
  title: string;
  new_lemmas: string[];
  new_grammar: string[];
  limits: ChapterLimits;
  start: string;
  scenes: Scene[];
  voice_mission?: Mission;
}

export interface CompiledPack {
  id: string;
  language: string;
  native: string;
  title: string;
  seed: string[];
  names: string[];
  lexicon: Record<string, LexEntry>;
  grammar: Record<string, GrammarItem>;
  npcs: Record<string, Npc>;
  chapters: Chapter[];
  micro: MicroScene[];
}

// ---------------------------------------------------------------------------
// Diagnósticos

export type Severity = 'error' | 'warning';

/** Perfil do jogador para o linter: en = sabe inglês (cognatos conhecidos). */
export type Profile = 'en' | 'base';

export interface Where {
  chapter?: string;
  scene?: string;
  paragraph?: string;
  sentence?: number;
  choice?: string;
}

export interface Diagnostic {
  rule: string;
  severity: Severity;
  message: string;
  where?: Where;
  lemma?: string;
  /** Presente quando o problema só acontece em um perfil. */
  profile?: Profile;
}
