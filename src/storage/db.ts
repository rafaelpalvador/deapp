import Dexie, { type EntityTable } from 'dexie';
import type { ItemMemory, StoryState } from '../engine';

export interface MemoryRow {
  /** `${pack}:${lemma}` */
  key: string;
  pack: string;
  mem: ItemMemory;
}

export interface ProgressRow {
  pack: string;
  /** Capítulos concluídos (ids). */
  completed: string[];
  /** Capítulo em andamento. */
  current: StoryState | null;
  /** Flags e afinidade acumuladas dos capítulos concluídos. */
  flags: StoryState['flags'];
  affinity: StoryState['affinity'];
  /** Capítulos cuja missão de conversa foi cumprida (todos os critérios). */
  missions?: string[];
}

export interface SettingRow {
  key: string;
  value: unknown;
}

/** Telemetria local (SPEC §14): toques, "segurar", fim de cena. */
export interface LogRow {
  id?: number;
  ts: number;
  pack: string;
  chapter: string;
  type: 'hint' | 'scene_done' | 'chapter_done' | 'mission_done' | 'snapshot' | 'review';
  lemma?: string;
  level?: number;
  ctx?: string;
  /** Dados extras (missão: turnos, regenerações…; snapshot: estados do grafo). */
  data?: Record<string, number | string>;
}

export const db = new Dexie('wortweg') as Dexie & {
  memories: EntityTable<MemoryRow, 'key'>;
  progress: EntityTable<ProgressRow, 'pack'>;
  settings: EntityTable<SettingRow, 'key'>;
  log: EntityTable<LogRow, 'id'>;
};

db.version(1).stores({
  memories: '&key, pack',
  progress: '&pack',
  settings: '&key',
  log: '++id, ts, pack, chapter, type',
});

export interface Backup {
  app: 'wortweg';
  version: 1;
  exportedAt: string;
  memories: MemoryRow[];
  progress: ProgressRow[];
  settings: SettingRow[];
  log: LogRow[];
}

/** Configurações que ficam só no aparelho (não entram no backup nem são apagadas pela importação). */
export const PRIVATE_SETTINGS = ['ai'];

export async function exportBackup(): Promise<Backup> {
  const [memories, progress, settings, log] = await Promise.all([
    db.memories.toArray(), db.progress.toArray(), db.settings.toArray(), db.log.toArray(),
  ]);
  // a configuração da IA (com a chave) nunca sai do aparelho
  const safe = settings.filter((r) => !PRIVATE_SETTINGS.includes(r.key));
  return { app: 'wortweg', version: 1, exportedAt: new Date().toISOString(), memories, progress, settings: safe, log };
}

export async function importBackup(data: unknown): Promise<void> {
  const b = data as Backup;
  if (!b || b.app !== 'wortweg' || b.version !== 1) throw new Error('Arquivo de backup inválido.');
  await db.transaction('rw', [db.memories, db.progress, db.settings, db.log], async () => {
    await Promise.all([db.memories.clear(), db.progress.clear(), db.log.clear()]);
    await db.settings.where('key').noneOf(PRIVATE_SETTINGS).delete();
    await db.memories.bulkPut(b.memories);
    await db.progress.bulkPut(b.progress);
    await db.settings.bulkPut(b.settings.filter((r) => !PRIVATE_SETTINGS.includes(r.key)));
    await db.log.bulkPut(b.log.map(({ id: _id, ...rest }) => rest));
  });
}

export async function resetAll(): Promise<void> {
  await Promise.all([db.memories.clear(), db.progress.clear(), db.log.clear()]);
}
