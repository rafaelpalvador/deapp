// Uso: npm run lint-pack [-- <dir-do-pacote> ...]
// Sem argumentos, valida todos os pacotes em src/data/packs.
import { compilePack, formatDiagnostic, hasErrors, lintPack } from '../src/engine';
import { listPackDirs, loadPackSource } from './lib/loadPack';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const quiet = process.argv.includes('--quiet');
const dirs = args.length ? args : listPackDirs('src/data/packs');

let failed = false;
for (const dir of dirs) {
  const src = loadPackSource(dir);
  const { pack, lexicon, diagnostics } = compilePack(src);
  const all = [...diagnostics, ...(hasErrors(diagnostics) ? [] : lintPack(pack, lexicon))];
  const errors = all.filter((d) => d.severity === 'error');
  const warnings = all.filter((d) => d.severity === 'warning');

  console.log(`\n▸ ${dir} (${pack.chapters.length} capítulo(s), ${Object.keys(pack.lexicon).length} lemas)`);
  for (const d of [...errors, ...(quiet ? [] : warnings)]) console.log('  ' + formatDiagnostic(d));
  console.log(`  ${errors.length} erro(s), ${warnings.length} aviso(s)`);
  if (errors.length) failed = true;
}

if (!dirs.length) console.log('Nenhum pacote encontrado.');
process.exit(failed ? 1 : 0);
