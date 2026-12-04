import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { compilePack, formatDiagnostic, hasErrors, lintPack } from '../src/engine';
import { listPackDirs, loadPackSource } from './lib/loadPack';

const ID = 'virtual:packs';
const RESOLVED = '\0' + ID;

/**
 * Compila e linta os pacotes de src/data/packs no build. Se houver erro de lint,
 * o build falha: nenhum texto reprovado chega ao app.
 */
export function packsPlugin(root = 'src/data/packs'): Plugin {
  return {
    name: 'wortweg-packs',
    resolveId(id) {
      return id === ID ? RESOLVED : null;
    },
    load(id) {
      if (id !== RESOLVED) return null;
      const out: Record<string, unknown> = {};
      for (const dir of listPackDirs(root)) {
        const { pack, lexicon, diagnostics } = compilePack(loadPackSource(dir));
        const all = [...diagnostics, ...(hasErrors(diagnostics) ? [] : lintPack(pack, lexicon))];
        const errors = all.filter((d) => d.severity === 'error');
        if (errors.length) {
          throw new Error(`Pacote ${dir} tem ${errors.length} erro(s):\n${errors.map(formatDiagnostic).join('\n')}`);
        }
        out[pack.id] = pack;
        this.addWatchFile(resolve(dir));
      }
      // JSON.parse de uma string é bem mais rápido de analisar que um objeto literal
      // deste tamanho (~12 MB): o app abre mais depressa no celular.
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(out))});`;
    },
    handleHotUpdate(ctx) {
      if (ctx.file.includes(resolve(root)) && ctx.file.endsWith('.yaml')) {
        const mod = ctx.server.moduleGraph.getModuleById(RESOLVED);
        if (mod) ctx.server.moduleGraph.invalidateModule(mod);
        ctx.server.ws.send({ type: 'full-reload' });
        return [];
      }
    },
  };
}
