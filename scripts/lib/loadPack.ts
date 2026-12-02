import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { ChapterSource, GrammarItem, LexEntrySource, MicroSceneSource, Npc, OfflineDialogueSource, PackMeta, PackSource } from '../../src/engine/types';

function readYaml<T>(file: string, fallback?: T): T {
  if (!existsSync(file)) {
    if (fallback !== undefined) return fallback;
    throw new Error(`Arquivo não encontrado: ${file}`);
  }
  return (parse(readFileSync(file, 'utf8')) ?? fallback) as T;
}

/** Lê um pacote-fonte em YAML de um diretório. */
export function loadPackSource(dir: string): PackSource {
  const meta = readYaml<PackMeta>(join(dir, 'pack.yaml'));
  meta.seed ??= [];
  meta.chapters ??= [];
  const chapters = meta.chapters.map((id) => readYaml<ChapterSource>(join(dir, 'chapters', `${id}.yaml`)));
  const dialogDir = join(dir, 'dialogues');
  const dialogues: Record<string, OfflineDialogueSource> = {};
  if (existsSync(dialogDir)) {
    for (const f of readdirSync(dialogDir).filter((x) => x.endsWith('.yaml'))) {
      const d = readYaml<OfflineDialogueSource>(join(dialogDir, f));
      dialogues[d.id] = d;
    }
  }
  const microDir = join(dir, 'micro');
  const micro: MicroSceneSource[] = existsSync(microDir)
    ? readdirSync(microDir).filter((x) => x.endsWith('.yaml')).sort().map((f) => readYaml<MicroSceneSource>(join(microDir, f)))
    : [];
  return {
    meta,
    lexicon: readYaml<LexEntrySource[]>(join(dir, 'lexicon.yaml'), []),
    grammar: readYaml<GrammarItem[]>(join(dir, 'grammar.yaml'), []),
    npcs: readYaml<Npc[]>(join(dir, 'npcs.yaml'), []),
    chapters,
    dialogues,
    micro,
  };
}

/** Diretórios de pacotes (que têm pack.yaml) dentro de uma pasta. */
export function listPackDirs(root: string): string[] {
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .map((d) => join(root, d))
    .filter((d) => statSync(d).isDirectory() && existsSync(join(d, 'pack.yaml')));
}
