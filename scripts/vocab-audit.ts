// Uso: npm run vocab-audit -- <lista-de-frequência> [--missing 200]
// A lista tem uma palavra por linha: "palavra contagem" (ex.: FrequencyWords de_50k.txt,
// licença CC-BY-SA: não vai para o repositório). Mede quanto do alemão falado o pacote cobre
// e lista as palavras frequentes que ainda faltam (SPEC §10.2).
import { readFileSync } from 'node:fs';
import { compilePack } from '../src/engine';
import { loadPackSource } from './lib/loadPack';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && !/^\d+$/.test(a));
const mi = args.indexOf('--missing');
const showMissing = mi >= 0 ? Number(args[mi + 1] ?? 200) : 100;
if (!file) {
  console.error('Informe o arquivo de frequência: npm run vocab-audit -- de_50k.txt');
  process.exit(1);
}

const { pack } = compilePack(loadPackSource('src/data/packs/de'));
const forms = new Set<string>();
for (const e of Object.values(pack.lexicon)) {
  forms.add(e.lemma.toLowerCase());
  for (const f of e.forms) forms.add(f.f.toLowerCase());
}
for (const n of pack.names ?? []) forms.add(n.toLowerCase());

const rows = readFileSync(file, 'utf8').split('\n')
  .map((l) => l.trim().split(/\s+/))
  .filter((p) => p.length === 2 && /^\p{L}+$/u.test(p[0]!))
  .map(([w, c]) => ({ w: w!.toLowerCase(), c: Number(c) }));

const total = rows.reduce((s, r) => s + r.c, 0);
const covered = rows.filter((r) => forms.has(r.w)).reduce((s, r) => s + r.c, 0);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

console.log(`Pacote: ${Object.keys(pack.lexicon).length} lemas, ${forms.size} formas`);
console.log(`Cobertura dos tokens falados: ${pct(covered / total)}`);
for (const n of [100, 500, 1000, 2000, 5000]) {
  const top = rows.slice(0, n);
  console.log(`  top ${String(n).padStart(4)}: ${pct(top.filter((r) => forms.has(r.w)).length / top.length)} das formas`);
}
const missing = rows.filter((r) => !forms.has(r.w)).slice(0, showMissing).map((r) => r.w);
console.log(`\nMais frequentes que faltam (${missing.length}):\n${missing.join(', ')}`);
