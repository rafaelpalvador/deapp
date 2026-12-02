import { compilePack, hasErrors, lintPack, type Diagnostic, type PackSource, type Profile } from '../src/engine';
import { loadPackSource } from '../scripts/lib/loadPack';

export const toySource = (): PackSource => structuredClone(loadPackSource('tests/fixtures/toy'));

/** Compila e linta; devolve todos os diagnósticos. */
export function check(src: PackSource, profiles?: Profile[]): Diagnostic[] {
  const { pack, lexicon, diagnostics } = compilePack(src);
  if (hasErrors(diagnostics)) return diagnostics;
  return [...diagnostics, ...lintPack(pack, lexicon, profiles ? { profiles } : {})];
}

export function mutateToy(fn: (src: PackSource) => void, profiles?: Profile[]): Diagnostic[] {
  const src = toySource();
  fn(src);
  return check(src, profiles);
}

export const errors = (d: Diagnostic[]) => d.filter((x) => x.severity === 'error');
export const rules = (d: Diagnostic[]) => [...new Set(errors(d).map((x) => x.rule))].sort();
