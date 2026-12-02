// Uso: npm run compile-pack [-- <dir-do-pacote> ...]
// Gera src/data/compiled/<id>.json. Falha se houver erro de compilação ou de lint.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compilePack, formatDiagnostic, hasErrors, lintPack } from '../src/engine';
import { listPackDirs, loadPackSource } from './lib/loadPack';

const args = process.argv.slice(2);
const dirs = args.length ? args : listPackDirs('src/data/packs');
const outDir = 'src/data/compiled';

let failed = false;
for (const dir of dirs) {
  const { pack, lexicon, diagnostics } = compilePack(loadPackSource(dir));
  const all = [...diagnostics, ...(hasErrors(diagnostics) ? [] : lintPack(pack, lexicon))];
  const errors = all.filter((d) => d.severity === 'error');
  if (errors.length) {
    console.error(`✗ ${dir}: ${errors.length} erro(s); nada foi gravado.`);
    errors.forEach((d) => console.error('  ' + formatDiagnostic(d)));
    failed = true;
    continue;
  }
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, `${pack.id}.json`);
  writeFileSync(file, JSON.stringify(pack));
  console.log(`✓ ${dir} → ${file}`);
}
process.exit(failed ? 1 : 0);
