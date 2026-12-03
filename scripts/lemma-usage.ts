// Uso: npm run lemma-usage -- [--max 2] [--from 49]
// Mostra os lemas que quase não voltam depois do capítulo em que são ensinados
// (reciclagem, SPEC §10). Conta ocorrências nos capítulos seguintes e nas microcenas.
import { compilePack } from '../src/engine';
import type { Paragraph } from '../src/engine/types';
import { loadPackSource } from './lib/loadPack';

const args = process.argv.slice(2);
const opt = (name: string, def: number) => {
  const i = args.indexOf(name);
  return i >= 0 ? Number(args[i + 1]) : def;
};
const max = opt('--max', 0);
const from = opt('--from', 1);

const { pack } = compilePack(loadPackSource('src/data/packs/de'));

const count = (paras: Paragraph[], into: Map<string, number>) => {
  for (const p of paras)
    for (const s of p.sentences)
      for (const t of s.tokens)
        if (t.k === 'w' && t.l && !t.tail) into.set(t.l, (into.get(t.l) ?? 0) + 1);
};

// ocorrências por capítulo
const perChapter = pack.chapters.map((ch) => {
  const m = new Map<string, number>();
  for (const sc of ch.scenes) count(sc.paragraphs, m);
  return m;
});
const micro = new Map<string, number>();
for (const ms of pack.micro) count(ms.paragraphs, micro);

let total = 0;
for (const ch of pack.chapters) {
  if (ch.index + 1 < from) continue;
  const later = ch.new_lemmas
    .map((l) => {
      let n = micro.get(l) ?? 0;
      for (let i = ch.index + 1; i < pack.chapters.length; i++) n += perChapter[i]!.get(l) ?? 0;
      return { l, n };
    })
    .filter((x) => x.n <= max);
  if (!later.length) continue;
  total += later.length;
  console.log(`${String(ch.index + 1).padStart(2)} ${ch.title} (${later.length}/${ch.new_lemmas.length}): ${later.map((x) => x.l).join(', ')}`);
}
console.log(`\n${total} lemas com no máximo ${max} ocorrência(s) depois do capítulo em que entram.`);
