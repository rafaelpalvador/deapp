// Rascunho de capítulo por IA (SPEC §12, Fase 4):
//   rascunho (modelo 1) → revisão de gramática/naturalidade (modelo 2) →
//   compile → lint → correção com os diagnósticos (até 2×) → lista de revisão.
//
// O resultado vai para <pacote>/drafts/. Nada entra em pack.yaml sozinho:
// um humano revisa e move o capítulo quando o lint-pack estiver sem erros.
//
// Uso:
//   ANTHROPIC_API_KEY=... npx tsx scripts/draft-chapter.ts \
//     --file 06_bahnhof --id de_a1_ch06 --title "Der Bahnhof" \
//     --brief "Ana compra uma passagem para Berlim; missão com o bilheteiro" \
//     [--new "Zug,Bahnhof,fahren"] [--grammar dativ_praepositionen] [--pack src/data/packs/de]
//     [--model claude-opus-5-5] [--review-model claude-opus-5-5]

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { parse } from 'yaml';
import {
  allowedForms, CEFR, compilePack, coverageTarget, formatDiagnostic, grammarBefore, hasErrors, knownAfter, lintPack,
  type ChapterSource, type Diagnostic, type LexEntrySource, type PackSource,
} from '../src/engine';
import { loadPackSource } from './lib/loadPack';

function arg(name: string, fallback?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const v = i >= 0 ? process.argv[i + 1] : undefined;
  if (v === undefined && fallback === undefined) {
    console.error(`Falta --${name}. Veja o cabeçalho de scripts/draft-chapter.ts.`);
    process.exit(2);
  }
  return v ?? fallback!;
}

const packDir = arg('pack', 'src/data/packs/de');
const file = arg('file');
const id = arg('id');
const title = arg('title');
const brief = arg('brief');
const wantedNew = arg('new', '').split(',').map((s) => s.trim()).filter(Boolean);
const wantedGrammar = arg('grammar', '').split(',').map((s) => s.trim()).filter(Boolean);
const model = arg('model', 'claude-opus-5-5');
const reviewModel = arg('review-model', model);

const client = new Anthropic();

async function ask(system: string, user: string, which: string): Promise<string> {
  const msg = await client.messages
    .stream({
      model: which,
      max_tokens: 32000,
      thinking: { type: 'adaptive' },
      system,
      messages: [{ role: 'user', content: user }],
    })
    .finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('O modelo recusou o pedido.');
  return msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
}

function json<T>(raw: string): T {
  const a = raw.indexOf('{');
  const b = raw.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error(`Resposta sem JSON:\n${raw.slice(0, 500)}`);
  return JSON.parse(raw.slice(a, b + 1)) as T;
}

interface Draft {
  chapter_yaml: string;
  lexicon_yaml: string;
}

// ---------------------------------------------------------------------------
// Contexto do pacote

const base = loadPackSource(packDir);
const compiled = compilePack(base);
if (hasErrors(compiled.diagnostics)) {
  console.error('O pacote atual tem erros; corrija antes de gerar rascunhos.');
  process.exit(1);
}
const { pack } = compiled;
const last = pack.chapters.length - 1;
const known = knownAfter(pack, last, 'en');
const grammar = grammarBefore(pack, last + 1);
const cefr = pack.chapters[last]?.cefr ?? 'A1';
const params = CEFR[cefr];
const levelIndex = pack.chapters.filter((c) => c.cefr === cefr).length;
const target = coverageTarget(cefr, levelIndex);
const lastFile = base.meta.chapters[base.meta.chapters.length - 1];
const example = lastFile ? readFileSync(join(packDir, 'chapters', `${lastFile}.yaml`), 'utf8') : '';
const lexExample = readFileSync(join(packDir, 'lexicon.yaml'), 'utf8').split('\n').slice(-40).join('\n');
const grammarList = Object.values(pack.grammar)
  .filter((g) => g.level === cefr)
  .map((g) => `${g.id}${grammar.has(g.id) ? ' (já liberado)' : ''}: ${g.label ?? ''}`)
  .join('\n');

const SYSTEM_DRAFT = `Você escreve capítulos de leitura graduada em alemão (Nature Method) para um jogo.
O jogador é brasileiro, sabe inglês e está no nível ${cefr}. O texto é 100% em alemão.

REGRAS (o linter reprova se não forem cumpridas):
- Só use as palavras já conhecidas (lista abaixo, exatamente nestas formas) + no máximo ${params.maxNewLemmas} lemas novos.
- Cada lema novo aparece pelo menos 3 vezes, em pelo menos 2 parágrafos, e a primeira vez numa cena por onde passam todos os caminhos.
- Cobertura ≥ ${Math.round(target * 100)}%: para cada lema novo, escreva umas ${Math.ceil(1 / (1 - target))} palavras conhecidas.
- Frases com no máximo ${params.maxSentenceWords ?? 20} palavras. Nomes próprios com @ (ex.: @Ana, @Leipzig).
- Gramática: só os itens liberados + os de new_grammar do capítulo.
- Texto das escolhas só com palavras já vistas. Ramos se reencontram (diamante). 3 a 5 cenas, 300 a 600 palavras.
- Todo lema novo precisa de uma entrada no léxico com todas as formas usadas e as três dicas:
  visual (emoji), mono (definição em alemão só com palavras conhecidas ou emoji) e native (tradução pt-BR).
- Missão de conversa (voice_mission) com success_criteria, max_turns ${params.missionTurns?.join('–') ?? '4'} e starter_hints.

Itens gramaticais do nível:
${grammarList}

Palavras conhecidas:
${allowedForms(pack, known).join(', ')}

Formato do capítulo (exemplo, o capítulo anterior):
${example}

Formato do léxico (exemplo):
${lexExample}

Responda APENAS com JSON: {"chapter_yaml": "...", "lexicon_yaml": "... só as entradas novas ..."}`;

const SYSTEM_REVIEW = `Você é um revisor nativo de alemão e professor de ${cefr}. Revise um capítulo de leitura graduada.
Procure: erros de gramática (gênero, caso, conjugação, ordem V2, verbos separáveis), frases artificiais,
formas no léxico que não existem em alemão, dicas "mono" que usam palavras fora da lista, traduções erradas.
NÃO introduza palavras novas: corrija usando só as palavras que já estão no texto ou no léxico do capítulo.
Responda APENAS com JSON:
{"issues": [{"where": "cena/parágrafo", "problem": "em português", "fix": "o que mudou"}],
 "chapter_yaml": "capítulo corrigido", "lexicon_yaml": "léxico corrigido"}`;

// ---------------------------------------------------------------------------

function lintDraft(d: Draft): { diagnostics: Diagnostic[]; ok: boolean } {
  const chapter = parse(d.chapter_yaml) as ChapterSource;
  const entries = (parse(d.lexicon_yaml) ?? []) as LexEntrySource[];
  const src: PackSource = structuredClone(base);
  src.lexicon.push(...entries);
  src.chapters.push(chapter);
  const { pack: p, lexicon, diagnostics } = compilePack(src);
  const all = [...diagnostics, ...(hasErrors(diagnostics) ? [] : lintPack(p, lexicon))]
    .filter((x) => !x.where?.chapter || x.where.chapter === chapter.id);
  return { diagnostics: all, ok: !hasErrors(all) };
}

async function main() {
  const out = join(packDir, 'drafts');
  mkdirSync(out, { recursive: true });

  console.log(`▸ Rascunho de ${id} ("${title}") com ${model}…`);
  let draft = json<Draft>(await ask(SYSTEM_DRAFT, [
    `Capítulo ${pack.chapters.length + 1}: id "${id}", título "${title}".`,
    `Enredo: ${brief}`,
    wantedNew.length ? `Lemas novos desejados: ${wantedNew.join(', ')}.` : '',
    wantedGrammar.length ? `new_grammar: ${wantedGrammar.join(', ')}.` : '',
  ].filter(Boolean).join('\n'), model));

  console.log(`▸ Revisão com ${reviewModel}…`);
  const review = json<Draft & { issues: { where: string; problem: string; fix: string }[] }>(
    await ask(SYSTEM_REVIEW, `CAPÍTULO:\n${draft.chapter_yaml}\n\nLÉXICO:\n${draft.lexicon_yaml}`, reviewModel),
  );
  draft = { chapter_yaml: review.chapter_yaml || draft.chapter_yaml, lexicon_yaml: review.lexicon_yaml || draft.lexicon_yaml };

  let result = lintDraft(draft);
  for (let round = 1; round <= 2 && !result.ok; round++) {
    console.log(`▸ Correção ${round}: ${result.diagnostics.filter((x) => x.severity === 'error').length} erro(s) do linter…`);
    draft = json<Draft>(await ask(SYSTEM_DRAFT, [
      'Corrija o capítulo abaixo para que passe no linter. Erros:',
      ...result.diagnostics.filter((x) => x.severity === 'error').map(formatDiagnostic),
      `\nCAPÍTULO:\n${draft.chapter_yaml}\n\nLÉXICO:\n${draft.lexicon_yaml}`,
    ].join('\n'), model));
    result = lintDraft(draft);
  }

  writeFileSync(join(out, `${file}.yaml`), draft.chapter_yaml);
  writeFileSync(join(out, `${file}.lexicon.yaml`), draft.lexicon_yaml);
  const md = [
    `# Revisão: ${title} (${id})`,
    '',
    `Status do linter: ${result.ok ? '✅ sem erros' : '❌ com erros'}`,
    '',
    '## Correções do revisor',
    ...(review.issues?.length ? review.issues.map((x) => `- **${x.where}**: ${x.problem} → ${x.fix}`) : ['- (nenhuma)']),
    '',
    '## Diagnósticos',
    ...(result.diagnostics.length ? result.diagnostics.map((x) => `- ${formatDiagnostic(x)}`) : ['- (nenhum)']),
    '',
    '## Para publicar',
    `1. Leia o texto e confira as dicas em ${file}.lexicon.yaml.`,
    `2. Mova as entradas para lexicon.yaml e o capítulo para chapters/${file}.yaml.`,
    `3. Adicione "${file}" em pack.yaml e rode npm run check.`,
  ].join('\n');
  writeFileSync(join(out, `${file}.review.md`), md);
  console.log(`\n${md}\n\nArquivos em ${out}/`);
  process.exit(result.ok ? 0 : 1);
}

main().catch((e: unknown) => {
  if (e instanceof Anthropic.AuthenticationError) console.error('ANTHROPIC_API_KEY ausente ou inválida.');
  else console.error(e);
  process.exit(1);
});
