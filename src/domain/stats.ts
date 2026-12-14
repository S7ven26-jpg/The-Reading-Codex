import type { Book, GenreKey, ID, ProgressLogEntry, ReadingGoal, ReadingProgress, ReadingSession, Series } from './types';
import { localDay } from './util';

/**
 * Estadísticas calculadas EXCLUSIVAMENTE a partir de registros reales.
 * Los datos de demostración se excluyen siempre antes de llamar a estas funciones.
 */
export interface StatsInput {
  books: Book[];
  progress: ReadingProgress[];
  log: ProgressLogEntry[];
  sessions: ReadingSession[];
  series: Series[];
}

export function withoutDemo<T extends { isDemo?: boolean }>(items: T[]): T[] {
  return items.filter((i) => !i.isDemo);
}

/** Días (AAAA-MM-DD locales) con actividad de lectura registrada. */
export function activityDays(log: ProgressLogEntry[], sessions: ReadingSession[]): Map<string, { pages: number; minutes: number }> {
  const days = new Map<string, { pages: number; minutes: number }>();
  const touch = (day: string) => {
    if (!days.has(day)) days.set(day, { pages: 0, minutes: 0 });
    return days.get(day)!;
  };
  for (const e of log) {
    if (e.kind === 'status') continue;
    const d = touch(localDay(e.at));
    d.pages += e.pagesDelta;
  }
  for (const s of sessions) {
    if (s.state !== 'finished') continue;
    touch(localDay(s.startedAt)).minutes += Math.round(s.activeMs / 60000);
  }
  return days;
}

/** Racha actual: días consecutivos con actividad terminando hoy o ayer. */
export function currentStreak(days: Set<string>, today = new Date()): number {
  const cursor = new Date(today);
  if (!days.has(localDay(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(localDay(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function longestStreak(days: Set<string>): number {
  const sorted = Array.from(days).sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const d of sorted) {
    const cur = new Date(d + 'T12:00:00');
    if (prev && Math.round((cur.getTime() - prev.getTime()) / 86400000) === 1) run++;
    else run = 1;
    best = Math.max(best, run);
    prev = cur;
  }
  return best;
}

export function completedInYear(progress: ReadingProgress[], year: number): ReadingProgress[] {
  return progress.filter((p) => p.finishedAt && new Date(p.finishedAt).getFullYear() === year);
}

export function pagesByMonth(log: ProgressLogEntry[], year: number): number[] {
  const months = new Array(12).fill(0);
  for (const e of log) {
    const d = new Date(e.at);
    if (d.getFullYear() === year) months[d.getMonth()] += e.pagesDelta;
  }
  return months;
}

export function minutesByMonth(sessions: ReadingSession[], year: number): number[] {
  const months = new Array(12).fill(0);
  for (const s of sessions) {
    const d = new Date(s.startedAt);
    if (s.state === 'finished' && d.getFullYear() === year) months[d.getMonth()] += Math.round(s.activeMs / 60000);
  }
  return months;
}

export function booksPerYear(progress: ReadingProgress[]): { year: number; count: number }[] {
  const map = new Map<number, number>();
  for (const p of progress) if (p.finishedAt) {
    const y = new Date(p.finishedAt).getFullYear();
    map.set(y, (map.get(y) ?? 0) + 1);
  }
  return Array.from(map, ([year, count]) => ({ year, count })).sort((a, b) => a.year - b.year);
}

export function genreDistribution(books: Book[], progress: ReadingProgress[]): { genre: GenreKey; count: number }[] {
  const active = new Set(progress.filter((p) => p.status === 'completed' || p.everCompleted || p.status === 'reading').map((p) => p.bookId));
  const map = new Map<GenreKey, number>();
  for (const b of books) if (active.has(b.id)) for (const g of b.genres) map.set(g, (map.get(g) ?? 0) + 1);
  return Array.from(map, ([genre, count]) => ({ genre, count })).sort((a, b) => b.count - a.count);
}

export function topAuthors(books: Book[], progress: ReadingProgress[], authorNames: Map<ID, string>, limit = 5) {
  const done = new Set(progress.filter((p) => p.everCompleted || p.status === 'completed').map((p) => p.bookId));
  const map = new Map<ID, number>();
  for (const b of books) if (done.has(b.id)) for (const a of b.authorIds) map.set(a, (map.get(a) ?? 0) + 1);
  return Array.from(map, ([id, count]) => ({ name: authorNames.get(id) ?? '—', count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function averageRating(books: Book[]): number | null {
  const rated = books.filter((b) => typeof b.rating === 'number' && b.rating > 0);
  if (!rated.length) return null;
  return rated.reduce((acc, b) => acc + (b.rating ?? 0), 0) / rated.length;
}

export function seriesProgress(books: Book[], progress: ReadingProgress[], series: Series[]) {
  const done = new Set(progress.filter((p) => p.everCompleted || p.status === 'completed').map((p) => p.bookId));
  return series
    .map((s) => {
      const inSeries = books.filter((b) => b.seriesId === s.id);
      return { series: s, total: inSeries.length, completed: inSeries.filter((b) => done.has(b.id)).length };
    })
    .filter((x) => x.total > 0)
    .sort((a, b) => b.completed / b.total - a.completed / a.total);
}

export function goalProgress(goal: ReadingGoal, input: { progress: ReadingProgress[]; log: ProgressLogEntry[]; sessions: ReadingSession[] }): number {
  const inScope = (iso: string) => {
    const d = new Date(iso);
    return d.getFullYear() === goal.year && (goal.month == null || d.getMonth() + 1 === goal.month);
  };
  switch (goal.metric) {
    case 'books':
      return input.progress.filter((p) => p.finishedAt && inScope(p.finishedAt)).length;
    case 'pages':
      return input.log.filter((e) => inScope(e.at)).reduce((a, e) => a + e.pagesDelta, 0);
    case 'minutes':
      return Math.round(
        input.sessions.filter((s) => s.state === 'finished' && inScope(s.startedAt)).reduce((a, s) => a + s.activeMs, 0) / 60000
      );
  }
}
