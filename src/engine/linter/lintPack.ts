import { CEFR, coverageTarget } from '../cefr';
import { annotate, countableWords } from '../lexicon/annotate';
import type { Lexicon } from '../lexicon/lexicon';
import { analyzeGraph } from '../story/graph';
import type { Chapter, CompiledPack, Diagnostic, Profile, Sentence, Where } from '../types';
import { cognateSet, grammarBefore, knownAfter, knownBefore } from './known';
import { lintGenerated } from './lintGenerated';
import { criterionMet, dialoguePaths, missionNames } from '../mission/mission';
import { renderText } from '../lexicon/annotate';

export interface LintOptions {
  profiles?: Profile[];
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

function describePath(path: string[]): string {
  return path.join(' → ');
}

function lintChapter(
  pack: CompiledPack,
  lexicon: Lexicon,
  ch: Chapter,
  profile: Profile,
): Diagnostic[] {
  const out: Diagnostic[] = [];
  const at = (w: Omit<Where, 'chapter'> = {}): Where => ({ chapter: ch.id, ...w });
  const add = (d: Diagnostic) => out.push(d);

  const params = CEFR[ch.cefr];
  const cognates = cognateSet(pack);
  const known0 = knownBefore(pack, ch.index, profile);
  const newSet = new Set(ch.new_lemmas);
  const unlocked = grammarBefore(pack, ch.index);
  const allowedGrammar = new Set([...unlocked, ...ch.new_grammar]);

  // ---- L8: quantidade de lemas novos
  const defaultMax = params.maxNewLemmas;
  const max = ch.limits.max_new ?? defaultMax;
  if (ch.limits.max_new !== undefined && ch.limits.max_new > defaultMax) {
    add({ rule: 'L8', severity: 'warning', where: at(), message: `limits.max_new = ${ch.limits.max_new} sobrescreve o padrão do ${ch.cefr} (${defaultMax}).` });
  }
  if (newSet.size > max) {
    add({ rule: 'L8', severity: 'error', where: at(), message: `${newSet.size} lemas novos; o máximo é ${max}.` });
  }

  // ---- L4b: lema "novo" que já era conhecido
  for (const l of ch.new_lemmas) {
    if (known0.has(l)) {
      add({ rule: 'L4', severity: 'warning', lemma: l, where: at(), message: `"${l}" está em new_lemmas, mas já é conhecido antes deste capítulo.` });
    }
  }

  // ---- L5/L6: dicas dos lemas novos
  const hintVocabulary = new Set([...known0, ...newSet, ...cognates]);
  for (const l of ch.new_lemmas) {
    const entry = pack.lexicon[l];
    if (!entry) continue; // X5 já reportado na compilação
    const h = entry.hints ?? {};
    const missing = (['visual', 'mono', 'native'] as const).filter((k) => !h[k]?.trim());
    if (missing.length) {
      add({ rule: 'L5', severity: 'error', lemma: l, where: at(), message: `"${l}" sem dica: ${missing.join(', ')}.` });
    }
    if (h.mono?.trim()) {
      const { sentences, issues } = annotate(h.mono, lexicon);
      for (const i of issues) {
        add({ rule: 'L6', severity: 'error', lemma: l, where: at(), message: `Dica monolíngue de "${l}": "${i.surface}" não está no léxico ou é ambígua.` });
      }
      const bad = new Set<string>();
      for (const s of sentences) {
        for (const t of countableWords(s)) {
          if (t.l && t.l !== l && !hintVocabulary.has(t.l)) bad.add(t.l);
        }
      }
      if (bad.size) {
        add({ rule: 'L6', severity: 'error', lemma: l, where: at(), message: `Dica monolíngue de "${l}" usa palavras ainda não introduzidas: ${[...bad].join(', ')}.` });
      }
    }
  }

  // ---- L7: gramática declarada
  for (const g of ch.new_grammar) {
    const item = pack.grammar[g];
    if (!item) {
      add({ rule: 'L7', severity: 'error', where: at(), message: `new_grammar: "${g}" não existe em grammar.yaml.` });
      continue;
    }
    if (unlocked.has(g)) {
      add({ rule: 'L7', severity: 'warning', where: at(), message: `new_grammar: "${g}" já foi liberado antes.` });
    }
    const missingReq = (item.requires ?? []).filter((r) => !allowedGrammar.has(r));
    if (missingReq.length) {
      add({ rule: 'L7', severity: 'error', where: at(), message: `"${g}" requer ${missingReq.join(', ')}, ainda não liberado(s).` });
    }
  }

  // ---- L7/L9 por oração (independe do caminho)
  for (const sc of ch.scenes) {
    const blocks = [
      ...sc.paragraphs.map((p) => ({ where: { scene: sc.id, paragraph: p.id }, sentences: p.sentences })),
      ...sc.choices.map((c) => ({ where: { scene: sc.id, choice: c.id }, sentences: c.text })),
    ];
    for (const b of blocks) {
      b.sentences.forEach((s, si) => {
        const bad = s.g.filter((g) => !allowedGrammar.has(g));
        if (bad.length) {
          add({ rule: 'L7', severity: 'error', where: at({ ...b.where, sentence: si }), message: `Gramática não liberada: ${bad.join(', ')}.` });
        }
        const n = countableWords(s).length;
        if (params.maxSentenceWords !== null && n > params.maxSentenceWords) {
          add({ rule: 'L9', severity: 'warning', where: at({ ...b.where, sentence: si }), message: `Oração com ${n} palavras (limite ${params.maxSentenceWords} no ${ch.cefr}).` });
        }
      });
    }
  }

  // ---- S*, L2, L3, L4, L10, L11: por caminho
  const graph = analyzeGraph(ch.id, ch.scenes);
  out.push(...graph.diagnostics);
  const byId = new Map(ch.scenes.map((s) => [s.id, s]));
  const target = ch.limits.min_coverage ?? coverageTarget(ch.cefr, ch.levelIndex);
  if (ch.limits.min_coverage !== undefined && ch.limits.min_coverage < coverageTarget(ch.cefr, ch.levelIndex)) {
    add({ rule: 'L2', severity: 'warning', where: at(), message: `limits.min_coverage = ${pct(ch.limits.min_coverage)} abaixo do padrão (${pct(coverageTarget(ch.cefr, ch.levelIndex))}).` });
  }
  const multi = graph.paths.length > 1;

  for (const path of graph.paths) {
    const known = new Set(known0);
    const counts = new Map<string, { n: number; paras: Set<string> }>();
    let content = 0;
    let firsts = 0;
    const suffix = multi ? ` (caminho ${describePath(path)})` : '';

    for (const sceneId of path) {
      const sc = byId.get(sceneId)!;
      for (const p of sc.paragraphs) {
        p.sentences.forEach((s, si) => {
          for (const t of countableWords(s)) {
            if (!t.l) continue; // X6 já reportado
            content++;
            if (newSet.has(t.l)) {
              const c = counts.get(t.l) ?? { n: 0, paras: new Set<string>() };
              c.n++;
              c.paras.add(p.id);
              counts.set(t.l, c);
            }
            if (known.has(t.l)) continue;
            firsts++;
            known.add(t.l);
            const where = at({ scene: sc.id, paragraph: p.id, sentence: si });
            if (newSet.has(t.l)) {
              if (!graph.mandatory.has(sc.id)) {
                add({ rule: 'L10', severity: 'error', lemma: t.l, where, message: `Lema novo "${t.l}" aparece pela primeira vez num ramo opcional; introduza-o numa cena comum a todos os caminhos.` });
              }
            } else if (profile === 'base' && cognates.has(t.l)) {
              const h = pack.lexicon[t.l]?.hints ?? {};
              if (!h.visual || !h.native) {
                add({ rule: 'L5', severity: 'error', lemma: t.l, where, message: `Cognato "${t.l}" é novo no perfil sem inglês e precisa de dicas (visual e native).` });
              }
            } else {
              add({ rule: 'L4', severity: 'error', lemma: t.l, where, message: `"${t.l}"${t.s !== t.l ? ` ("${t.s}")` : ''} não é conhecido e não está em new_lemmas.` });
            }
          }
        });
      }
      for (const c of sc.choices) {
        const unknown = new Set<string>();
        c.text.forEach((s) => countableWords(s).forEach((t) => {
          if (t.l && !known.has(t.l)) unknown.add(t.l);
        }));
        if (unknown.size) {
          add({ rule: 'L10', severity: 'error', where: at({ scene: sc.id, choice: c.id }), message: `Escolha usa palavras ainda não vistas: ${[...unknown].join(', ')}.` });
        }
      }
    }

    const coverage = content ? 1 - firsts / content : 1;
    if (coverage < target) {
      add({ rule: 'L2', severity: 'error', where: at(), message: `Cobertura ${pct(coverage)} abaixo da meta ${pct(target)} (${firsts} palavras novas em ${content})${suffix}.` });
    }
    for (const l of ch.new_lemmas) {
      const c = counts.get(l);
      const n = c?.n ?? 0;
      const paras = c?.paras.size ?? 0;
      if (n < 3 || paras < 2) {
        add({ rule: 'L3', severity: 'error', lemma: l, where: at(), message: `"${l}" aparece ${n}× em ${paras} parágrafo(s); precisa de ≥ 3× em ≥ 2 parágrafos${suffix}.` });
      }
    }
  }

  // ---- L12: missão
  const m = ch.voice_mission;
  if (m) {
    const knownEnd = new Set([...known0, ...newSet]);
    if (profile === 'base') {
      // cognatos vistos neste capítulo também contam
      ch.scenes.forEach((s) => s.paragraphs.forEach((p) => p.sentences.forEach((x) =>
        countableWords(x).forEach((t) => { if (t.l && cognates.has(t.l)) knownEnd.add(t.l); }))));
    }
    if (!pack.npcs[m.npc]) {
      add({ rule: 'L12', severity: 'error', where: at({ scene: 'voice_mission' }), message: `NPC "${m.npc}" não existe em npcs.yaml.` });
    }
    const unknownHints = new Set<string>();
    m.starter_hints.forEach((h) => h.forEach((s) => countableWords(s).forEach((t) => {
      if (t.l && !knownEnd.has(t.l)) unknownHints.add(t.l);
    })));
    if (unknownHints.size) {
      add({ rule: 'L12', severity: 'error', where: at({ scene: 'voice_mission' }), message: `starter_hints usam palavras não vistas no capítulo: ${[...unknownHints].join(', ')}.` });
    }
    const criteriaLemmas = m.success_criteria.flatMap((c) => [...c.any_lemma, ...(c.and_any ?? [])]);
    for (const l of new Set(criteriaLemmas)) {
      if (!pack.lexicon[l]) {
        add({ rule: 'L12', severity: 'error', lemma: l, where: at({ scene: 'voice_mission' }), message: `success_criteria: "${l}" não existe no léxico.` });
      } else if (!knownEnd.has(l)) {
        add({ rule: 'L12', severity: 'error', lemma: l, where: at({ scene: 'voice_mission' }), message: `success_criteria: "${l}" não é conhecido ao fim do capítulo.` });
      }
    }
    if (!criteriaLemmas.some((l) => newSet.has(l))) {
      add({ rule: 'L12', severity: 'warning', where: at({ scene: 'voice_mission' }), message: 'Nenhum critério da missão usa um lema novo deste capítulo.' });
    }
    // ---- L13: diálogo offline
    const d = m.offline;
    if (d) {
      const w = (paragraph: string) => at({ scene: `dialogue:${d.id}`, paragraph });
      const names = missionNames(pack);
      const check = (sentences: Sentence[], node: string, what: string, maxWords: number | null) => {
        const r = lintGenerated(renderText(sentences), lexicon, { known: knownEnd, grammar: allowedGrammar, maxWords, newWordBudget: 0, names });
        if (!r.ok) add({ rule: 'L13', severity: 'error', where: w(node), message: `${what}: ${r.reasons.join(' ')}` });
      };
      if (!d.nodes[d.start]) add({ rule: 'L13', severity: 'error', where: w(d.start), message: `start "${d.start}" não existe.` });
      check(d.fallback, 'fallback', 'Fala de reserva', params.npcMaxWords);
      if (!d.fallback.length) add({ rule: 'L13', severity: 'error', where: w('fallback'), message: 'Diálogo sem fala de reserva (fallback).' });
      for (const [id, n] of Object.entries(d.nodes)) {
        check(n.npc, id, 'Fala do NPC', params.npcMaxWords);
        n.options.forEach((o, i) => {
          check(o.say, id, `Opção ${i + 1}`, params.maxSentenceWords);
          if (!d.nodes[o.next]) add({ rule: 'L13', severity: 'error', where: w(id), message: `Opção ${i + 1} vai para "${o.next}", que não existe.` });
        });
        if (!n.end && !n.options.length) add({ rule: 'L13', severity: 'error', where: w(id), message: 'Nó sem opções precisa de "end: true".' });
      }
      const paths = d.nodes[d.start] ? dialoguePaths(d) : [];
      if (d.nodes[d.start] && !paths.length) add({ rule: 'L13', severity: 'error', where: w(d.start), message: 'Nenhum caminho do diálogo chega a um final.' });
      // existe um caminho em que as falas do jogador cumprem todos os critérios?
      const solvable = paths.some((path) => {
        const status = m.success_criteria.map(() => false);
        path.forEach((id, i) => {
          const next = path[i + 1];
          d.nodes[id]!.options.filter((o) => o.next === next).forEach((o) => {
            const lemmas = o.say.flatMap((s) => s.tokens.filter((t) => t.l).map((t) => t.l!));
            m.success_criteria.forEach((c, ci) => { if (criterionMet(c, lemmas)) status[ci] = true; });
          });
        });
        return status.every(Boolean);
      });
      if (paths.length && !solvable) {
        add({ rule: 'L13', severity: 'warning', where: w(d.start), message: 'Nenhum caminho do diálogo offline cumpre todos os critérios da missão.' });
      }
    }
    if (params.missionTurns && (m.max_turns < params.missionTurns[0] || m.max_turns > params.missionTurns[1])) {
      add({ rule: 'L12', severity: 'warning', where: at({ scene: 'voice_mission' }), message: `max_turns = ${m.max_turns} fora da faixa do ${ch.cefr} (${params.missionTurns.join('–')}).` });
    }
  }

  return out;
}

/**
 * L14: microcenas de reciclagem. Só vocabulário e gramática conhecidos ao fim do
 * capítulo `after` (perfil en), sem palavras novas; cada lema anunciado aparece no texto.
 */
export function lintMicro(pack: CompiledPack, lexicon: Lexicon): Diagnostic[] {
  const out: Diagnostic[] = [];
  const ids = new Set<string>();
  for (const m of pack.micro) {
    const where: Where = { scene: `micro:${m.id}` };
    if (ids.has(m.id)) out.push({ rule: 'L14', severity: 'error', where, message: `Microcena duplicada: "${m.id}".` });
    ids.add(m.id);
    if (m.after < 0) continue;
    const ch = pack.chapters[m.after]!;
    const ctx = {
      known: knownAfter(pack, m.after, 'en'),
      grammar: grammarBefore(pack, m.after + 1),
      maxWords: null,
      newWordBudget: 0,
      names: missionNames(pack),
    };
    const used = new Set<string>();
    let words = 0;
    for (const p of m.paragraphs) {
      const r = lintGenerated(renderText(p.sentences), lexicon, ctx);
      words += r.wordCount;
      r.sentences.forEach((s) => countableWords(s).forEach((t) => { if (t.l) used.add(t.l); }));
      if (!r.ok) out.push({ rule: 'L14', severity: 'error', where: { ...where, paragraph: p.id }, message: `Microcena (depois de ${ch.id}): ${r.reasons.join(' ')}` });
    }
    const missing = m.lemmas.filter((l) => !used.has(l));
    if (missing.length) out.push({ rule: 'L14', severity: 'error', where, message: `Lemas anunciados que não aparecem no texto: ${missing.join(', ')}.` });
    if (words < 40) out.push({ rule: 'L14', severity: 'warning', where, message: `Microcena curta (${words} palavras; o alvo é cerca de 1 minuto, 60–150).` });
  }
  return out;
}

function keyOf(d: Diagnostic): string {
  return JSON.stringify([d.rule, d.severity, d.message, d.where ?? null, d.lemma ?? null]);
}

/** Roda todas as regras do linter em todos os capítulos e perfis. */
export function lintPack(pack: CompiledPack, lexicon: Lexicon, opts: LintOptions = {}): Diagnostic[] {
  const profiles = opts.profiles ?? ['en', 'base'];
  const perProfile = profiles.map((profile) => {
    const map = new Map<string, Diagnostic>();
    for (const ch of pack.chapters) {
      for (const d of lintChapter(pack, lexicon, ch, profile)) map.set(keyOf(d), d);
    }
    return { profile, map };
  });

  for (const d of lintMicro(pack, lexicon)) perProfile[0]?.map.set(keyOf(d), d);

  const merged = new Map<string, Diagnostic>();
  for (const { profile, map } of perProfile) {
    for (const [k, d] of map) {
      if (merged.has(k)) continue;
      const inAll = perProfile.every((p) => p.map.has(k));
      merged.set(k, inAll || profiles.length === 1 ? d : { ...d, profile });
    }
  }
  return [...merged.values()];
}

export function hasErrors(diags: Diagnostic[]): boolean {
  return diags.some((d) => d.severity === 'error');
}

export function formatDiagnostic(d: Diagnostic): string {
  const w = d.where ?? {};
  const loc = [w.chapter, w.scene, w.paragraph ?? w.choice, w.sentence !== undefined ? `oração ${w.sentence + 1}` : undefined]
    .filter(Boolean)
    .join(' › ');
  const tag = d.severity === 'error' ? 'ERRO ' : 'aviso';
  const prof = d.profile ? ` [perfil ${d.profile}]` : '';
  return `${tag} ${d.rule.padEnd(3)} ${loc ? `${loc}: ` : ''}${d.message}${prof}`;
}
