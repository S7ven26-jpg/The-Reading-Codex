import { db } from '../db/db';
import type { ChangeHistoryEntry, ID } from '../domain/types';
import { newId, nowISO } from '../domain/util';

export async function logChange(
  table: string,
  recordId: ID,
  action: ChangeHistoryEntry['action'],
  opts: { before?: unknown; summary?: string; isDemo?: boolean } = {}
): Promise<void> {
  // Las instantáneas no incluyen binarios para no inflar la base de datos.
  await db.history.add({
    id: newId(),
    at: nowISO(),
    table,
    recordId,
    action,
    before: opts.before,
    summary: opts.summary,
    ...(opts.isDemo ? { isDemo: true } : {})
  });
}

/** Aplica cambios a un registro incrementando rev/updatedAt y guardando la versión anterior. */
export function bump<T extends { rev: number; updatedAt: string }>(record: T, changes: Partial<T>): T {
  return { ...record, ...changes, rev: (record.rev ?? 0) + 1, updatedAt: nowISO() };
}
