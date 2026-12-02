import type { Diagnostic } from '../types';

export interface SceneLink {
  id: string;
  next?: string;
  choices: { id: string; goto: string }[];
}

export function exits(scene: SceneLink): string[] {
  if (scene.choices.length) return scene.choices.map((c) => c.goto);
  return scene.next ? [scene.next] : [];
}

export interface GraphReport {
  diagnostics: Diagnostic[];
  /** Todos os caminhos do início a um final (vazio se a estrutura tiver erro). */
  paths: string[][];
  /** Cenas por onde passam todos os caminhos. */
  mandatory: Set<string>;
  truncated: boolean;
}

export const MAX_PATHS = 500;

/** Valida a estrutura do grafo de cenas de um capítulo e enumera os caminhos. */
export function analyzeGraph(chapterId: string, scenes: SceneLink[]): GraphReport {
  const diagnostics: Diagnostic[] = [];
  const byId = new Map(scenes.map((s) => [s.id, s]));
  const err = (rule: string, message: string, scene?: string, severity: 'error' | 'warning' = 'error') =>
    diagnostics.push({ rule, severity, message, where: { chapter: chapterId, scene } });

  if (!scenes.length) {
    err('S1', 'Capítulo sem cenas.');
    return { diagnostics, paths: [], mandatory: new Set(), truncated: false };
  }

  const seen = new Set<string>();
  for (const s of scenes) {
    if (seen.has(s.id)) err('S1', `Cena duplicada: "${s.id}".`, s.id);
    seen.add(s.id);
    if (s.next && s.choices.length) err('S1', 'Cena tem "next" e "choices" ao mesmo tempo.', s.id);
    for (const target of exits(s)) {
      if (!byId.has(target)) err('S1', `Destino inexistente: "${target}".`, s.id);
    }
  }
  if (diagnostics.length) return { diagnostics, paths: [], mandatory: new Set(), truncated: false };

  // alcançabilidade e ciclos (DFS com cores)
  const start = scenes[0]!.id;
  const color = new Map<string, 0 | 1 | 2>();
  let cycle = false;
  const visit = (id: string) => {
    color.set(id, 1);
    for (const t of exits(byId.get(id)!)) {
      const c = color.get(t) ?? 0;
      if (c === 1) {
        cycle = true;
        err('S3', `Ciclo: "${id}" volta para "${t}". Capítulos precisam ser um grafo sem ciclos.`, id);
      } else if (c === 0) visit(t);
    }
    color.set(id, 2);
  };
  visit(start);

  for (const s of scenes) {
    if (!color.has(s.id)) err('S2', 'Cena inalcançável a partir da primeira cena.', s.id);
  }
  const endings = scenes.filter((s) => color.has(s.id) && exits(s).length === 0);
  if (endings.length > 1) {
    err('S4', `O capítulo tem ${endings.length} finais (${endings.map((e) => e.id).join(', ')}); prefira ramos que se reencontram.`, undefined, 'warning');
  }
  if (cycle || diagnostics.some((d) => d.severity === 'error')) {
    return { diagnostics, paths: [], mandatory: new Set(), truncated: false };
  }

  const paths: string[][] = [];
  let truncated = false;
  const walk = (id: string, acc: string[]) => {
    if (paths.length >= MAX_PATHS) {
      truncated = true;
      return;
    }
    const next = [...acc, id];
    const out = [...new Set(exits(byId.get(id)!))];
    if (!out.length) paths.push(next);
    else out.forEach((t) => walk(t, next));
  };
  walk(start, []);
  if (truncated) err('S5', `Mais de ${MAX_PATHS} caminhos; só os primeiros foram verificados.`, undefined, 'warning');

  const mandatory = new Set(paths[0] ?? []);
  for (const p of paths.slice(1)) {
    const ps = new Set(p);
    for (const id of mandatory) if (!ps.has(id)) mandatory.delete(id);
  }

  return { diagnostics, paths, mandatory, truncated };
}
