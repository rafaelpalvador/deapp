import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { ChapterSource, GrammarItem, LexEntrySource, Npc, PackMeta, PackSource } from '../../src/engine/types';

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
  return {
    meta,
    lexicon: readYaml<LexEntrySource[]>(join(dir, 'lexicon.yaml'), []),
    grammar: readYaml<GrammarItem[]>(join(dir, 'grammar.yaml'), []),
    npcs: readYaml<Npc[]>(join(dir, 'npcs.yaml'), []),
    chapters,
  };
}

/** Diretórios de pacotes (que têm pack.yaml) dentro de uma pasta. */
export function listPackDirs(root: string): string[] {
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .map((d) => join(root, d))
    .filter((d) => statSync(d).isDirectory() && existsSync(join(d, 'pack.yaml')));
}
