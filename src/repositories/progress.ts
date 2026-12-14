import { db } from '../db/db';
import type { ID, ProgressLogEntry, ReadingProgress, ReadingStatus } from '../domain/types';
import { readingUnits } from '../domain/progress';
import { newId, nowISO, stamp } from '../domain/util';
import { bump } from './history';

const TABLES = () => [db.progress, db.progressLog, db.sections, db.editions, db.books];

async function getOrCreate(bookId: ID): Promise<ReadingProgress> {
  const p = await db.progress.get(bookId);
  if (p) return p;
  const book = await db.books.get(bookId);
  if (!book) throw new Error('El libro no existe');
  const created: ReadingProgress = {
    ...stamp({}, book.isDemo),
    id: bookId,
    bookId,
    status: 'pending',
    everCompleted: false
  };
  await db.progress.add(created);
  return created;
}

async function log(entry: Omit<ProgressLogEntry, 'id' | 'at'> & { at?: string }) {
  await db.progressLog.add({ id: newId(), at: entry.at ?? nowISO(), ...entry });
}

/** Al registrar avance en un libro pendiente/en pausa, pasa a "Leyendo". */
function activeStatus(current: ReadingStatus): ReadingStatus {
  return current === 'pending' || current === 'paused' || current === 'abandoned' ? 'reading' : current;
}

export async function setStatus(bookId: ID, status: ReadingStatus): Promise<void> {
  await db.transaction('rw', TABLES(), async () => {
    const p = await getOrCreate(bookId);
    const now = nowISO();
    const changes: Partial<ReadingProgress> = { status, lastActivityAt: now };

    if ((status === 'reading' || status === 'rereading') && !p.startedAt) changes.startedAt = now;
    if ((status === 'reading' || status === 'rereading') && !p.currentSectionId && !p.lastCompletedSectionId) {
      // Al empezar a leer, el capítulo actual es la primera sección del índice.
      changes.currentSectionId = readingUnits(await db.sections.where('bookId').equals(bookId).toArray())[0]?.id;
    }

    if (status === 'completed') {
      changes.finishedAt = now;
      changes.everCompleted = true;
      const book = await db.books.get(bookId);
      const edition = book?.activeEditionId ? await db.editions.get(book.activeEditionId) : undefined;
      const units = readingUnits(await db.sections.where('bookId').equals(bookId).toArray());
      if (units.length) {
        changes.lastCompletedSectionId = units.at(-1)!.id;
        changes.currentSectionId = undefined;
      }
      if (edition?.pageCount) {
        const delta = Math.max(0, edition.pageCount - Math.max(p.currentPage ?? 0, p.maxPage ?? 0));
        changes.currentPage = edition.pageCount;
        changes.maxPage = edition.pageCount;
        if (delta > 0) await log({ bookId, kind: 'page', fromPage: p.currentPage, toPage: edition.pageCount, pagesDelta: delta, isDemo: p.isDemo });
      }
      if (edition?.audioMinutes) changes.audioPositionMin = edition.audioMinutes;
      changes.percent = 100;
    }

    if (status === 'rereading' && p.status !== 'rereading') {
      // La relectura empieza de cero: el contenido vuelve a ocultarse según el nuevo
      // avance (salvo en modo "Relectura"). Las sesiones y la bitácora se conservan.
      changes.everCompleted = p.everCompleted || p.status === 'completed';
      changes.lastCompletedSectionId = undefined;
      changes.currentSectionId = undefined;
      changes.currentPage = undefined;
      changes.maxPage = undefined;
      changes.audioPositionMin = undefined;
      changes.percent = 0;
      changes.finishedAt = undefined;
      changes.startedAt = now;
    }

    await db.progress.put(bump(p, changes));
    await log({ bookId, kind: 'status', status, pagesDelta: 0, isDemo: p.isDemo });
  });
}

/**
 * Marca una sección como la ÚLTIMA COMPLETAMENTE LEÍDA. Sirve tanto para avanzar como
 * para retroceder: al retroceder, el contenido posterior vuelve a quedar oculto sin
 * borrar ningún dato. `undefined` = no he completado ninguna sección todavía.
 */
export async function setLastCompleted(bookId: ID, sectionId: ID | undefined, sessionId?: ID): Promise<void> {
  await db.transaction('rw', TABLES(), async () => {
    const p = await getOrCreate(bookId);
    const units = readingUnits(await db.sections.where('bookId').equals(bookId).toArray());
    if (sectionId && !units.some((s) => s.id === sectionId)) throw new Error('La sección no pertenece a este libro');
    const idx = sectionId ? units.findIndex((s) => s.id === sectionId) : -1;
    const next = units[idx + 1];
    const changes: Partial<ReadingProgress> = {
      lastCompletedSectionId: sectionId,
      currentSectionId: next?.id,
      lastActivityAt: nowISO(),
      status: sectionId ? activeStatus(p.status) : p.status
    };
    if (changes.status !== p.status && !p.startedAt) changes.startedAt = nowISO();
    // Si el libro estaba completado y se retrocede, deja de estar completado.
    if (p.status === 'completed' && next) {
      changes.status = 'reading';
      changes.finishedAt = undefined;
    }
    await db.progress.put(bump(p, changes));
    await log({ bookId, kind: 'section', lastCompletedSectionId: sectionId, pagesDelta: 0, sessionId, isDemo: p.isDemo });
  });
}

export async function setCurrentSection(bookId: ID, sectionId: ID | undefined): Promise<void> {
  const p = await getOrCreate(bookId);
  await db.progress.put(bump(p, { currentSectionId: sectionId, lastActivityAt: nowISO() }));
}

export async function setPage(bookId: ID, page: number, sessionId?: ID): Promise<void> {
  if (!Number.isFinite(page) || page < 0) throw new Error('Página no válida');
  await db.transaction('rw', TABLES(), async () => {
    const p = await getOrCreate(bookId);
    const book = await db.books.get(bookId);
    const edition = book?.activeEditionId ? await db.editions.get(book.activeEditionId) : undefined;
    const target = Math.round(edition?.pageCount ? Math.min(page, edition.pageCount) : page);
    const high = Math.max(p.currentPage ?? 0, p.maxPage ?? 0);
    const delta = Math.max(0, target - high);
    const status = activeStatus(p.status);
    await db.progress.put(
      bump(p, {
        currentPage: target,
        maxPage: Math.max(high, target),
        status,
        startedAt: p.startedAt ?? (status !== p.status ? nowISO() : undefined),
        lastActivityAt: nowISO()
      })
    );
    await log({ bookId, kind: 'page', fromPage: p.currentPage, toPage: target, pagesDelta: delta, sessionId, isDemo: p.isDemo });
  });
}

export async function setPercent(bookId: ID, percent: number): Promise<void> {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) throw new Error('Porcentaje no válido');
  await db.transaction('rw', TABLES(), async () => {
    const p = await getOrCreate(bookId);
    await db.progress.put(bump(p, { percent, status: activeStatus(p.status), startedAt: p.startedAt ?? nowISO(), lastActivityAt: nowISO() }));
    await log({ bookId, kind: 'percent', pagesDelta: 0, isDemo: p.isDemo });
  });
}

export async function setAudioPosition(bookId: ID, minutes: number): Promise<void> {
  if (!Number.isFinite(minutes) || minutes < 0) throw new Error('Tiempo no válido');
  await db.transaction('rw', TABLES(), async () => {
    const p = await getOrCreate(bookId);
    await db.progress.put(bump(p, { audioPositionMin: Math.round(minutes), status: activeStatus(p.status), startedAt: p.startedAt ?? nowISO(), lastActivityAt: nowISO() }));
    await log({ bookId, kind: 'audio', pagesDelta: 0, isDemo: p.isDemo });
  });
}
