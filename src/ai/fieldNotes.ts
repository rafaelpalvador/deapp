// Caderno de Campo com IA (SPEC §9.5). Os exemplos em alemão passam pelo
// linter; nota cujo exemplo reprova é descartada.

import { lintGenerated, offlineFieldNotes, type FieldNote, type GeneratedContext, type Lexicon, type MissionSummaryInput } from '../engine';
import type { AIConfig } from './config';
import { parseJsonObject, str } from './json';
import { fieldNotesPrompt } from './prompt';
import { chat } from './providers';

export interface TranscriptLine {
  who: 'npc' | 'player';
  text: string;
}

const KINDS: FieldNote['kind'][] = ['natural', 'vocab', 'grammar', 'recast'];

export async function aiFieldNotes(
  config: AIConfig,
  transcript: TranscriptLine[],
  mode: 'voice' | 'text',
  cefr: string,
  lexicon: Lexicon,
  ctx: GeneratedContext,
  summary: MissionSummaryInput,
): Promise<FieldNote[]> {
  const base = offlineFieldNotes(summary);
  const goal = base[0]!;
  try {
    const raw = await chat(config, {
      system: fieldNotesPrompt(mode, cefr),
      messages: [{
        role: 'user',
        content: transcript.map((l) => `${l.who === 'npc' ? 'Personagem' : 'Aluna'}: ${l.text}`).join('\n'),
      }],
      json: true,
    });
    const list = parseJsonObject(raw)?.notes;
    if (!Array.isArray(list)) return base;
    const notes: FieldNote[] = [];
    for (const n of list as Record<string, unknown>[]) {
      const text = str(n.text);
      if (!text) continue;
      const kind = KINDS.includes(n.kind as FieldNote['kind']) ? (n.kind as FieldNote['kind']) : 'natural';
      if (mode === 'voice' && kind === 'grammar') continue;
      const example = str(n.example);
      if (example) {
        // o exemplo usa palavras que o jogador conhece (até 1 nova, que vira clicável)
        if (!lintGenerated(example, lexicon, { ...ctx, newWordBudget: 1 }).ok) continue;
        notes.push({ kind, text, example });
      } else {
        notes.push({ kind, text });
      }
      if (notes.length >= 2) break;
    }
    return notes.length ? [goal, ...notes] : base;
  } catch {
    return base;
  }
}
