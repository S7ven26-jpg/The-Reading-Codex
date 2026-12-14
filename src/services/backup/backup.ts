import { z } from 'zod';
import { BACKUP_TABLES, SCHEMA_VERSION, db, type BackupTable } from '../../db/db';
import type { ID } from '../../domain/types';

export const BACKUP_FORMAT = 'the-reading-codex-backup';
export const BACKUP_FORMAT_VERSION = 1;
export const APP_VERSION = '0.3.0';
const MAX_BACKUP_BYTES = 200 * 1024 * 1024;

type Row = Record<string, unknown>;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  scope: 'full' | 'book';
  includesDemo: boolean;
  tables: Partial<Record<BackupTable, Row[]>>;
}

/* ───────────── Serialización de binarios ───────────── */

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) binary += String.fromCharCode(...buf.subarray(i, i + chunk));
  return btoa(binary);
}

function base64ToBlob(b64: string, mime: string): Blob {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

async function serializeRows(table: BackupTable, rows: Row[]): Promise<Row[]> {
  if (table !== 'blobs') return rows;
  return Promise.all(
    rows.map(async (r) => ({ ...r, data: { __blob: true, base64: await blobToBase64(r.data as Blob) } }))
  );
}

/* ───────────── Exportación ───────────── */

export async function exportAll(opts: { includeDemo?: boolean } = {}): Promise<BackupFile> {
  const tables: BackupFile['tables'] = {};
  for (const name of BACKUP_TABLES) {
    const all = (await db.table(name).toArray()) as Row[];
    const rows = opts.includeDemo ? all : all.filter((r) => r.isDemo !== true);
    tables[name] = await serializeRows(name, rows);
  }
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    scope: 'full',
    includesDemo: !!opts.includeDemo,
    tables
  };
}

/** Exporta un libro con todo lo que depende de él (para compartir o archivar). */
export async function exportBook(bookId: ID): Promise<BackupFile> {
  const book = await db.books.get(bookId);
  if (!book) throw new Error('El libro no existe');
  const entities = await db.codexEntities.where('bookId').equals(bookId).toArray();
  const entityIds = entities.map((e) => e.id);
  const maps = await db.maps.where('bookId').equals(bookId).toArray();
  const blobIds = [book.coverBlobId, ...entities.map((e) => e.portraitBlobId), ...maps.map((m) => m.imageBlobId)].filter(Boolean) as ID[];
  const tables: BackupFile['tables'] = {
    books: [book as unknown as Row],
    authors: (await db.authors.bulkGet(book.authorIds)).filter(Boolean) as unknown as Row[],
    series: book.seriesId ? ((await db.series.bulkGet([book.seriesId])).filter(Boolean) as unknown as Row[]) : [],
    universes: book.universeId ? ((await db.universes.bulkGet([book.universeId])).filter(Boolean) as unknown as Row[]) : [],
    editions: (await db.editions.where('bookId').equals(bookId).toArray()) as unknown as Row[],
    sections: (await db.sections.where('bookId').equals(bookId).toArray()) as unknown as Row[],
    progress: (await db.progress.where('bookId').equals(bookId).toArray()) as unknown as Row[],
    progressLog: (await db.progressLog.where('bookId').equals(bookId).toArray()) as unknown as Row[],
    sessions: (await db.sessions.where('bookId').equals(bookId).toArray()) as unknown as Row[],
    journal: (await db.journal.where('bookId').equals(bookId).toArray()) as unknown as Row[],
    codexEntities: entities as unknown as Row[],
    codexFacts: (await db.codexFacts.where('entityId').anyOf(entityIds).toArray()) as unknown as Row[],
    maps: maps as unknown as Row[],
    mapMarkers: (await db.mapMarkers.where('mapId').anyOf(maps.map((m) => m.id)).toArray()) as unknown as Row[],
    relationships: (await db.relationships.filter((r) => entityIds.includes(r.fromId) && entityIds.includes(r.toId)).toArray()) as unknown as Row[],
    blobs: await serializeRows('blobs', (await db.blobs.bulkGet(blobIds)).filter(Boolean) as unknown as Row[])
  };
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    scope: 'book',
    includesDemo: !!book.isDemo,
    tables
  };
}

/* ───────────── Validación ───────────── */

const rowSchema = z.object({ id: z.string().min(1).max(200) }).passthrough();

const requiredFields: Partial<Record<BackupTable, string[]>> = {
  books: ['title', 'authorIds', 'genres', 'tags'],
  editions: ['bookId', 'format'],
  sections: ['bookId', 'order', 'label', 'kind'],
  progress: ['bookId', 'status'],
  progressLog: ['bookId', 'at', 'kind'],
  sessions: ['bookId', 'state', 'startedAt', 'activeMs'],
  journal: ['type', 'body'],
  authors: ['name', 'key'],
  series: ['name', 'key'],
  universes: ['name', 'key'],
  codexEntities: ['kind', 'name', 'discovery'],
  codexFacts: ['entityId', 'field', 'value', 'discovery'],
  relationships: ['fromId', 'toId', 'type', 'discovery'],
  blobs: ['mime', 'data'],
  maps: ['name', 'imageBlobId', 'discovery'],
  mapMarkers: ['mapId', 'x', 'y', 'label', 'discovery']
};

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  formatVersion: z.number().int().min(1),
  schemaVersion: z.number().int().min(1),
  appVersion: z.string().optional(),
  exportedAt: z.string(),
  scope: z.enum(['full', 'book']),
  includesDemo: z.boolean().optional().default(false),
  tables: z.record(z.string(), z.array(z.unknown()))
});

/** Elimina claves peligrosas (contaminación de prototipos) de forma recursiva. */
function sanitize(value: unknown, depth = 0): unknown {
  if (depth > 20) return undefined;
  if (Array.isArray(value)) return value.map((v) => sanitize(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Row = {};
    for (const [k, v] of Object.entries(value as Row)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = sanitize(v, depth + 1);
    }
    return out;
  }
  return value;
}

export interface BackupAnalysis {
  ok: boolean;
  errors: string[];
  warnings: string[];
  backup?: BackupFile;
  counts: Partial<Record<BackupTable, number>>;
  /** Registros que ya existen localmente con el mismo id. */
  conflicts: number;
}

export async function analyzeBackup(text: string): Promise<BackupAnalysis> {
  const result: BackupAnalysis = { ok: false, errors: [], warnings: [], counts: {}, conflicts: 0 };
  if (text.length > MAX_BACKUP_BYTES) {
    result.errors.push('El archivo es demasiado grande.');
    return result;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    result.errors.push('El archivo no es un JSON válido.');
    return result;
  }
  const parsed = backupSchema.safeParse(sanitize(raw));
  if (!parsed.success) {
    result.errors.push('No es un backup de The Reading Codex (formato no reconocido).');
    return result;
  }
  const data = parsed.data;
  if (data.formatVersion > BACKUP_FORMAT_VERSION || data.schemaVersion > SCHEMA_VERSION) {
    result.errors.push('Este backup procede de una versión más reciente de la aplicación. Actualiza la app antes de restaurarlo.');
    return result;
  }

  const tables: BackupFile['tables'] = {};
  for (const [name, rows] of Object.entries(data.tables)) {
    if (!(BACKUP_TABLES as readonly string[]).includes(name)) {
      result.warnings.push(`Tabla desconocida ignorada: ${name}`);
      continue;
    }
    const table = name as BackupTable;
    const valid: Row[] = [];
    rows.forEach((r, i) => {
      const row = rowSchema.safeParse(r);
      const missing = (requiredFields[table] ?? []).filter((f) => row.success && (row.data as Row)[f] === undefined);
      if (!row.success || missing.length) {
        result.errors.push(`${table}[${i}]: registro no válido${missing.length ? ` (faltan ${missing.join(', ')})` : ''}`);
      } else valid.push(row.data as Row);
    });
    tables[table] = valid;
    result.counts[table] = valid.length;
    const existing = await db.table(table).bulkGet(valid.map((r) => r.id as string));
    result.conflicts += existing.filter(Boolean).length;
  }
  if (result.errors.length > 20) result.errors = [...result.errors.slice(0, 20), `…y ${result.errors.length - 20} errores más`];
  result.ok = result.errors.length === 0;
  result.backup = { ...(data as unknown as BackupFile), includesDemo: !!data.includesDemo, tables };
  return result;
}

/* ───────────── Restauración ───────────── */

export type RestoreStrategy = 'merge' | 'replace';

function deserializeRow(table: BackupTable, row: Row): Row {
  if (table === 'blobs' && row.data && typeof row.data === 'object' && (row.data as Row).__blob) {
    return { ...row, data: base64ToBlob(String((row.data as Row).base64 ?? ''), String(row.mime ?? 'application/octet-stream')) };
  }
  return row;
}

/**
 * merge: añade lo nuevo; si un id ya existe, conserva la versión más reciente (updatedAt).
 *        Autores/sagas/universos con el mismo nombre se unifican.
 * replace: borra TODO lo local y restaura el backup (la UI exige confirmación explícita).
 */
export async function restoreBackup(backup: BackupFile, strategy: RestoreStrategy): Promise<{ added: number; updated: number; skipped: number }> {
  const stats = { added: 0, updated: 0, skipped: 0 };
  const tables = BACKUP_TABLES.map((t) => db.table(t));
  await db.transaction('rw', tables, async () => {
    if (strategy === 'replace') for (const t of tables) await t.clear();

    // Unificación de catálogo por clave (evita duplicados y choques de índices únicos).
    const remap = new Map<string, string>();
    for (const table of ['authors', 'universes', 'series'] as const) {
      for (const row of backup.tables[table] ?? []) {
        const existing = await db.table(table).where('key').equals(String(row.key)).first();
        if (existing && existing.id !== row.id) remap.set(String(row.id), existing.id);
      }
    }
    const fix = (id: unknown) => (typeof id === 'string' && remap.has(id) ? remap.get(id)! : id);

    for (const table of BACKUP_TABLES) {
      for (const original of backup.tables[table] ?? []) {
        let row = deserializeRow(table, original);
        if (remap.has(String(row.id))) {
          stats.skipped++;
          continue; // ya existe un equivalente
        }
        if (remap.size) {
          row = { ...row };
          if (Array.isArray(row.authorIds)) row.authorIds = (row.authorIds as unknown[]).map(fix);
          if ('seriesId' in row) row.seriesId = fix(row.seriesId);
          if ('universeId' in row) row.universeId = fix(row.universeId);
          if (row.discovery && typeof row.discovery === 'object') {
            const d = { ...(row.discovery as Row) };
            d.seriesId = fix(d.seriesId);
            d.universeId = fix(d.universeId);
            row.discovery = d;
          }
        }
        const t = db.table(table);
        const existing = strategy === 'merge' ? await t.get(row.id as string) : undefined;
        if (!existing) {
          await t.add(row);
          stats.added++;
        } else if (String(row.updatedAt ?? '') > String((existing as Row).updatedAt ?? '')) {
          await t.put(row);
          stats.updated++;
        } else stats.skipped++;
      }
    }
  });
  return stats;
}

export async function deleteAllData(): Promise<void> {
  await db.transaction('rw', BACKUP_TABLES.map((t) => db.table(t)), async () => {
    for (const t of BACKUP_TABLES) await db.table(t).clear();
  });
}
