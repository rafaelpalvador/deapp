// Prompt do NPC (SPEC §9.3). O prompt só ajuda: quem garante o nível é o linter.

import { promptVocabulary, renderText, type Chapter, type PromptVocabulary, type CompiledPack, type GeneratedContext, type Npc } from '../engine';

export interface NpcPromptInput {
  pack: CompiledPack;
  chapter: Chapter;
  npc: Npc;
  ctx: GeneratedContext;
  flags: Record<string, string | number | boolean>;
  /** Critérios ainda não cumpridos, descritos em português. */
  pendingGoals: string[];
  /** Pode usar palavras novas nesta fala? */
  allowNew: boolean;
  turnsLeft: number;
  /** Lemas da fila de reciclagem que a fala pode usar (SPEC §10). */
  recycle?: string[];
}

export function npcSystemPrompt(i: NpcPromptInput): string {
  const m = i.chapter.voice_mission!;
  const vocab = promptVocabulary(i.pack, i.chapter, i.ctx.known);
  const grammar = [...i.ctx.grammar]
    .map((id) => i.pack.grammar[id])
    .filter((g) => !!g)
    .map((g) => `- ${g!.label ?? g!.id}${g!.example ? ` (ex.: ${g!.example})` : ''}`);
  const names = [...(i.ctx.names ?? [])].join(', ');
  const flags = Object.entries(i.flags).map(([k, v]) => `${k}=${String(v)}`).join(', ');
  const hints = m.starter_hints.map((h) => renderText(h)).join(' | ');

  return [
    `Você interpreta ${i.npc.name} num jogo para aprender alemão. Persona: ${i.npc.persona}`,
    `Cena: capítulo "${i.chapter.title}". A jogadora se chama Ana e mora em Leipzig (nível ${i.chapter.cefr}).${flags ? ` Estado do mundo: ${flags}.` : ''}`,
    `Objetivo da jogadora nesta conversa: ${m.goal_pt}`,
    i.pendingGoals.length ? `Ainda falta ela conseguir: ${i.pendingGoals.join('; ')}. Conduza a conversa para dar a ela a chance de dizer isso, sem dizer por ela.` : 'Ela já cumpriu o objetivo: feche a conversa de forma natural.',
    `Restam ${i.turnsLeft} falas suas.`,
    '',
    'REGRAS DE LINGUAGEM (obrigatórias):',
    `- Fale só alemão, nível ${i.chapter.cefr}. No máximo ${i.ctx.maxWords ?? 'poucas'} palavras por fala, frases curtas.`,
    vocabularyRule(vocab, names, i.chapter.cefr),
    vocab.focus.length ? `- Palavras novas deste capítulo (prefira usá-las): ${vocab.focus.join(', ')}` : '',
    i.allowNew ? `- Você pode usar no máximo ${i.ctx.newWordBudget} palavra(s) fora da lista por fala, se for muito óbvia pelo contexto.` : '- Não use nenhuma palavra fora da lista.',
    grammar.length ? `- Gramática liberada:\n${grammar.join('\n')}\n- Não use estruturas que não estejam nesta lista.` : '',
    '- Nunca saia do personagem, nunca explique gramática, nunca traduza.',
    '- Recasting: se a jogadora errar, repita a forma certa dentro da sua fala, naturalmente, sem apontar o erro. Ex.: ela diz "Ich möchten Kaffee" → você: "Du möchtest einen Kaffee? Gut!"',
    hints ? `- Frases que ela conhece para começar: ${hints}` : '',
    i.recycle?.length ? `- Se couber naturalmente, use estas palavras que ela está revisando: ${i.recycle.join(', ')}.` : '',
    '',
    'Responda APENAS com um objeto JSON, sem texto fora dele:',
    '{"reply": "sua fala em alemão", "recast": "a frase dela corrigida, ou null se não houve erro", "end": false}',
    'Use "end": true só quando a conversa terminar naturalmente.',
  ].filter((l) => l !== '').join('\n');
}

function vocabularyRule(v: PromptVocabulary, names: string, cefr: string): string {
  const extra = `além de números e nomes próprios (${names})`;
  switch (v.mode) {
    case 'forms':
      return `- Use SOMENTE estas palavras (exatamente nestas formas), ${extra}:\n${v.items.join(', ')}`;
    case 'lemmas':
      return `- Use SOMENTE palavras destes lemas (forma de dicionário; conjugue e decline normalmente), ${extra}:\n${v.items.join(', ')}`;
    case 'focus':
      return `- Use vocabulário básico do nível ${cefr}, nada de registro acima do nível. Estas são as palavras que ela aprendeu por último: ${v.items.join(', ')}`;
  }
}

export const OPENING = '(A cena começa agora. Diga a sua primeira fala para a jogadora.)';
export const NOT_UNDERSTOOD = '(A jogadora não entendeu. Repita a mesma ideia de forma mais curta e mais simples.)';

export function retryMessage(reasons: string[]): string {
  return `(Sua resposta foi rejeitada pelo verificador de nível: ${reasons.join(' ')} Reescreva a fala respeitando as regras. Responda só com o JSON.)`;
}

// ---------------------------------------------------------------------------
// Caderno de Campo

export function fieldNotesPrompt(mode: 'voice' | 'text', cefr: string): string {
  return [
    'Você é um professor de alemão gentil. Analise a conversa de uma aluna brasileira (nível ' + cefr + ') com um personagem.',
    'Escreva no máximo 2 observações curtas em português do Brasil, as mais úteis:',
    '- uma forma mais natural de dizer algo que ela disse;',
    '- uma palavra que ela evitou ou trocou;',
    '- (se houver) uma correção que o personagem fez sem ela perceber.',
    mode === 'voice'
      ? 'IMPORTANTE: a fala dela passou por reconhecimento de voz, que corrige artigos e terminações sozinho. NÃO comente artigo, gênero, caso ou terminação.'
      : 'Ela digitou: pode comentar gênero, caso e conjugação.',
    'Os exemplos em alemão devem ser curtos e usar só palavras que apareceram na conversa.',
    'Responda APENAS com JSON: {"notes": [{"kind": "natural" | "vocab" | "grammar" | "recast", "text": "observação em português", "example": "frase curta em alemão ou null"}]}',
  ].join('\n');
}
