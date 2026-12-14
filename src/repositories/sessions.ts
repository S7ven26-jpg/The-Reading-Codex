import { db } from '../db/db';
import type { ID, ReadingSession } from '../domain/types';
import { sessionElapsedMs } from '../domain/progress';
import { nowISO, stamp } from '../domain/util';
import { bump } from './history';
import { setLastCompleted, setPage } from './progress';

/** Solo puede haber una sesión abierta (activa o en pausa) a la vez. */
export async function getOpenSession(): Promise<ReadingSession | undefined> {
  return db.sessions.where('state').anyOf('active', 'paused').first();
}

export async function startSession(bookId: ID, goal?: string): Promise<ID> {
  const open = await getOpenSession();
  if (open) throw new Error('Ya hay una sesión abierta. Termínala o retómala primero.');
  const book = await db.books.get(bookId);
  if (!book) throw new Error('El libro no existe');
  const progress = await db.progress.get(bookId);
  const now = nowISO();
  const session: ReadingSession = stamp(
    {
      bookId,
      state: 'active' as const,
      startedAt: now,
      resumedAt: now,
      activeMs: 0,
      startPage: progress?.currentPage,
      goal: goal?.trim() || undefined
    },
    book.isDemo
  );
  await db.sessions.add(session);
  return session.id;
}

export async function pauseSession(id: ID): Promise<void> {
  const s = await db.sessions.get(id);
  if (!s || s.state !== 'active') return;
  await db.sessions.put(bump(s, { state: 'paused', activeMs: sessionElapsedMs(s), resumedAt: undefined }));
}

export async function resumeSession(id: ID): Promise<void> {
  const s = await db.sessions.get(id);
  if (!s || s.state !== 'paused') return;
  await db.sessions.put(bump(s, { state: 'active', resumedAt: nowISO() }));
}

export interface FinishSessionInput {
  endPage?: number;
  /** Sección completada al terminar. Solo se aplica si el usuario lo confirma. */
  completedSectionId?: ID;
  notes?: string;
  /** El progreso nunca se actualiza sin confirmación explícita. */
  applyProgress: boolean;
}

export async function finishSession(id: ID, input: FinishSessionInput): Promise<void> {
  const s = await db.sessions.get(id);
  if (!s || s.state === 'finished') return;
  const finished = bump(s, {
    state: 'finished' as const,
    activeMs: sessionElapsedMs(s),
    resumedAt: undefined,
    endedAt: nowISO(),
    endPage: input.endPage ?? s.startPage,
    notes: input.notes?.trim() || s.notes
  });
  await db.sessions.put(finished);
  if (input.applyProgress) {
    if (input.endPage != null) await setPage(s.bookId, input.endPage, s.id);
    if (input.completedSectionId) await setLastCompleted(s.bookId, input.completedSectionId, s.id);
  }
}

export async function discardSession(id: ID): Promise<void> {
  await db.sessions.delete(id);
}

/** Registro manual de una sesión pasada (p. ej. si olvidaste el temporizador). */
export async function logPastSession(input: {
  bookId: ID;
  date: string;
  minutes: number;
  startPage?: number;
  endPage?: number;
}): Promise<void> {
  const book = await db.books.get(input.bookId);
  if (!book) throw new Error('El libro no existe');
  if (!(input.minutes > 0 && input.minutes < 24 * 60)) throw new Error('Duración no válida');
  const start = new Date(input.date);
  if (Number.isNaN(start.getTime())) throw new Error('Fecha no válida');
  await db.sessions.add(
    stamp(
      {
        bookId: input.bookId,
        state: 'finished' as const,
        startedAt: start.toISOString(),
        endedAt: new Date(start.getTime() + input.minutes * 60000).toISOString(),
        activeMs: input.minutes * 60000,
        startPage: input.startPage,
        endPage: input.endPage
      },
      book.isDemo
    )
  );
}
