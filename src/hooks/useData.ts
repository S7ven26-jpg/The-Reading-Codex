import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../db/db';
import { computePercent } from '../domain/progress';
import type { SpoilerContext } from '../domain/spoilers/context';
import { buildSpoilerContext } from '../domain/spoilers/authorize';
import type { Book, BookSection, Edition, ID, ReadingProgress, Series, Universe, UserPreferences } from '../domain/types';
import { DEFAULT_PREFS, getPrefs } from '../repositories/preferences';
import { useAppState } from '../app/AppState';

export function usePrefs(): UserPreferences {
  return useLiveQuery(getPrefs, [], DEFAULT_PREFS) ?? DEFAULT_PREFS;
}

export interface BookView {
  book: Book;
  authors: string[];
  series?: Series;
  universe?: Universe;
  edition?: Edition;
  progress?: ReadingProgress;
  sections: BookSection[];
  percent: number;
}

export interface LibraryData {
  loading: boolean;
  views: BookView[];
  byId: Map<ID, BookView>;
  authorNames: Map<ID, string>;
  series: Series[];
}

/** Datos de la biblioteca unidos en memoria, reactivos a cualquier cambio en IndexedDB. */
export function useLibrary(): LibraryData {
  const raw = useLiveQuery(async () => {
    const [books, authors, series, universes, editions, progress, sections] = await Promise.all([
      db.books.toArray(),
      db.authors.toArray(),
      db.series.toArray(),
      db.universes.toArray(),
      db.editions.toArray(),
      db.progress.toArray(),
      db.sections.toArray()
    ]);
    return { books, authors, series, universes, editions, progress, sections };
  }, []);

  return useMemo(() => {
    if (!raw) return { loading: true, views: [], byId: new Map(), authorNames: new Map(), series: [] };
    const authorNames = new Map(raw.authors.map((a) => [a.id, a.name]));
    const seriesBy = new Map(raw.series.map((s) => [s.id, s]));
    const universeBy = new Map(raw.universes.map((u) => [u.id, u]));
    const editionBy = new Map(raw.editions.map((e) => [e.id, e]));
    const progressBy = new Map(raw.progress.map((p) => [p.bookId, p]));
    const sectionsBy = new Map<ID, BookSection[]>();
    for (const s of raw.sections) {
      if (!sectionsBy.has(s.bookId)) sectionsBy.set(s.bookId, []);
      sectionsBy.get(s.bookId)!.push(s);
    }
    for (const list of sectionsBy.values()) list.sort((a, b) => a.order - b.order);

    const views: BookView[] = raw.books.map((book) => {
      const edition = book.activeEditionId ? editionBy.get(book.activeEditionId) : undefined;
      const progress = progressBy.get(book.id);
      const sections = sectionsBy.get(book.id) ?? [];
      return {
        book,
        authors: book.authorIds.map((id) => authorNames.get(id) ?? '').filter(Boolean),
        series: book.seriesId ? seriesBy.get(book.seriesId) : undefined,
        universe: book.universeId ? universeBy.get(book.universeId) : undefined,
        edition,
        progress,
        sections,
        percent: computePercent(progress, edition, sections)
      };
    });
    return { loading: false, views, byId: new Map(views.map((v) => [v.book.id, v])), authorNames, series: raw.series };
  }, [raw]);
}

/** Contexto anti-spoilers vigente (modo de preferencias + confirmación del modo Libre). */
export function useSpoilerContext(): SpoilerContext | undefined {
  const prefs = usePrefs();
  const { freeConfirmed } = useAppState();
  const raw = useLiveQuery(async () => ({ sections: await db.sections.toArray(), progress: await db.progress.toArray() }), []);
  return useMemo(
    () => (raw ? buildSpoilerContext({ mode: prefs.spoilerMode, freeConfirmed, ...raw }) : undefined),
    [raw, prefs.spoilerMode, freeConfirmed]
  );
}

/** URL temporal para un binario guardado en IndexedDB (se libera al desmontar). */
export function useBlobUrl(blobId?: ID): string | undefined {
  const blob = useLiveQuery(async () => (blobId ? (await db.blobs.get(blobId))?.data : undefined), [blobId]);
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) {
      setUrl(undefined);
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export function useNow(intervalMs = 1000, enabled = true): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!enabled) return;
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs, enabled]);
  return now;
}
