import { db } from '../db/db';
import type { Book, BookSection, Edition, ID, ReadingProgress, ReadingStatus, SectionKind } from '../domain/types';
import { bookInputSchema, firstError, type BookInput } from '../domain/validation';
import { normalizeIsbn, normalizeKey, nowISO, stamp } from '../domain/util';
import { bump, logChange } from './history';
import { pruneOrphans, upsertAuthors, upsertSeries, upsertUniverse } from './catalog';
import { addBlob, prepareImage } from './blobs';

export class ValidationError extends Error {}

export interface SaveBookOptions {
  coverFile?: Blob | null; // null = quitar portada local
  initialStatus?: ReadingStatus;
  isDemo?: boolean;
}

async function resolveCatalog(parsed: ReturnType<typeof bookInputSchema.parse>, isDemo?: boolean) {
  const authorIds = await upsertAuthors(parsed.authors, isDemo);
  const universeId = parsed.universeName ? await upsertUniverse(parsed.universeName, isDemo) : undefined;
  const seriesId = parsed.seriesName ? await upsertSeries(parsed.seriesName, universeId, isDemo) : undefined;
  return { authorIds, universeId, seriesId };
}

export async function createBook(input: BookInput, opts: SaveBookOptions = {}): Promise<ID> {
  const result = bookInputSchema.safeParse(input);
  if (!result.success) throw new ValidationError(firstError(result.error));
  const p = result.data;
  const prepared = opts.coverFile ? await prepareImage(opts.coverFile) : undefined;

  return db.transaction('rw', [db.books, db.editions, db.progress, db.authors, db.series, db.universes, db.history, db.blobs, db.progressLog], async () => {
    const { authorIds, universeId, seriesId } = await resolveCatalog(p, opts.isDemo);
    const coverBlobId = prepared ? await addBlob(prepared, { isDemo: opts.isDemo }) : undefined;

    const book: Book = stamp(
      {
        title: p.title,
        originalTitle: p.originalTitle,
        authorIds,
        genres: p.genres,
        subgenres: p.subgenres,
        seriesId,
        universeId,
        seriesOrder: p.seriesOrder,
        publicationDate: p.publicationDate,
        synopsis: p.synopsis,
        rating: p.rating,
        tags: p.tags,
        notes: p.notes,
        favorite: p.favorite,
        themeId: p.themeId,
        coverUrl: p.coverUrl,
        coverBlobId,
        metadataSource: p.metadataSource ?? 'manual',
        externalIds: p.externalIds
      },
      opts.isDemo
    );
    const edition: Edition = stamp(
      { bookId: book.id, ...p.edition, isbn: normalizeIsbn(p.edition.isbn) ?? p.edition.isbn },
      opts.isDemo
    );
    book.activeEditionId = edition.id;

    const status = opts.initialStatus ?? 'pending';
    const now = nowISO();
    const progress: ReadingProgress = {
      ...stamp({}, opts.isDemo),
      id: book.id,
      bookId: book.id,
      status,
      everCompleted: status === 'completed',
      startedAt: status === 'reading' || status === 'completed' ? now : undefined,
      finishedAt: status === 'completed' ? now : undefined,
      lastActivityAt: status === 'pending' ? undefined : now
    };

    await db.books.add(book);
    await db.editions.add(edition);
    await db.progress.add(progress);
    await logChange('books', book.id, 'create', { summary: `Libro añadido: ${book.title}`, isDemo: opts.isDemo });
    return book.id;
  });
}

export async function updateBook(bookId: ID, input: BookInput, opts: SaveBookOptions = {}): Promise<void> {
  const result = bookInputSchema.safeParse(input);
  if (!result.success) throw new ValidationError(firstError(result.error));
  const p = result.data;
  const prepared = opts.coverFile ? await prepareImage(opts.coverFile) : undefined;

  await db.transaction('rw', [db.books, db.editions, db.authors, db.series, db.universes, db.history, db.blobs, db.codexEntities], async () => {
    const book = await db.books.get(bookId);
    if (!book) throw new Error('El libro no existe');
    const { authorIds, universeId, seriesId } = await resolveCatalog(p, book.isDemo);

    let coverBlobId = book.coverBlobId;
    if (opts.coverFile === null) {
      if (coverBlobId) await db.blobs.delete(coverBlobId);
      coverBlobId = undefined;
    } else if (prepared) {
      if (coverBlobId) await db.blobs.delete(coverBlobId);
      coverBlobId = await addBlob(prepared, { isDemo: book.isDemo });
    }

    const { coverBlobId: _ignored, ...before } = book;
    void _ignored;
    await db.books.put(
      bump(book, {
        title: p.title,
        originalTitle: p.originalTitle,
        authorIds,
        genres: p.genres,
        subgenres: p.subgenres,
        seriesId,
        universeId,
        seriesOrder: p.seriesOrder,
        publicationDate: p.publicationDate,
        synopsis: p.synopsis,
        rating: p.rating,
        tags: p.tags,
        notes: p.notes,
        favorite: p.favorite,
        themeId: p.themeId,
        coverUrl: p.coverUrl,
        coverBlobId,
        externalIds: p.externalIds ?? book.externalIds
      })
    );

    const edition = book.activeEditionId ? await db.editions.get(book.activeEditionId) : undefined;
    const editionData = { ...p.edition, isbn: normalizeIsbn(p.edition.isbn) ?? p.edition.isbn };
    if (edition) {
      await db.editions.put(bump(edition, editionData));
    } else {
      const ed: Edition = stamp({ bookId, ...editionData }, book.isDemo);
      await db.editions.add(ed);
      await db.books.update(bookId, { activeEditionId: ed.id });
    }
    await logChange('books', bookId, 'update', { before, summary: `Libro editado: ${p.title}`, isDemo: book.isDemo });
  });
  await pruneOrphans();
}

export async function toggleFavorite(bookId: ID): Promise<void> {
  const book = await db.books.get(bookId);
  if (book) await db.books.put(bump(book, { favorite: !book.favorite }));
}

export async function setRating(bookId: ID, rating: number | undefined): Promise<void> {
  const book = await db.books.get(bookId);
  if (book) await db.books.put(bump(book, { rating }));
}

/** Elimina el libro y TODO lo asociado (ediciones, secciones, progreso, sesiones, diario, códice). */
export async function deleteBook(bookId: ID): Promise<void> {
  await db.transaction(
    'rw',
    [db.books, db.editions, db.sections, db.progress, db.progressLog, db.sessions, db.journal, db.codexEntities, db.codexFacts, db.relationships, db.blobs, db.history, db.maps, db.mapMarkers],
    async () => {
      const book = await db.books.get(bookId);
      if (!book) return;
      const maps = await db.maps.where('bookId').equals(bookId).toArray();
      for (const m of maps) {
        await db.mapMarkers.where('mapId').equals(m.id).delete();
        await db.blobs.delete(m.imageBlobId);
      }
      await db.maps.bulkDelete(maps.map((m) => m.id));
      const entities = await db.codexEntities.where('bookId').equals(bookId).toArray();
      const entityIds = entities.map((e) => e.id);
      await db.blobs.bulkDelete(entities.map((e) => e.portraitBlobId).filter(Boolean) as ID[]);
      await db.codexFacts.where('refEntityId').anyOf(entityIds).delete();
      await db.mapMarkers.where('entityId').anyOf(entityIds).delete();
      await db.codexFacts.where('entityId').anyOf(entityIds).delete();
      await db.relationships.filter((r) => entityIds.includes(r.fromId) || entityIds.includes(r.toId)).delete();
      await db.codexEntities.bulkDelete(entityIds);
      await db.editions.where('bookId').equals(bookId).delete();
      await db.sections.where('bookId').equals(bookId).delete();
      await db.progress.where('bookId').equals(bookId).delete();
      await db.progressLog.where('bookId').equals(bookId).delete();
      await db.sessions.where('bookId').equals(bookId).delete();
      await db.journal.where('bookId').equals(bookId).delete();
      if (book.coverBlobId) await db.blobs.delete(book.coverBlobId);
      await db.books.delete(bookId);
      const { coverBlobId: _c, ...snapshot } = book;
      void _c;
      await logChange('books', bookId, 'delete', { before: snapshot, summary: `Libro eliminado: ${book.title}`, isDemo: book.isDemo });
    }
  );
  await pruneOrphans();
}

/** Posibles duplicados por ISBN o por título + autor normalizados. */
export async function findDuplicates(
  input: { title: string; authors: string[]; isbn?: string },
  excludeId?: ID
): Promise<Book[]> {
  const isbn = normalizeIsbn(input.isbn);
  const titleKey = normalizeKey(input.title);
  if (!titleKey && !isbn) return [];
  const authorKeys = new Set(input.authors.map(normalizeKey).filter(Boolean));
  const authors = await db.authors.toArray();
  const authorKeyById = new Map(authors.map((a) => [a.id, a.key]));
  const editions = await db.editions.toArray();
  const isbnBooks = new Set(isbn ? editions.filter((e) => normalizeIsbn(e.isbn) === isbn).map((e) => e.bookId) : []);

  const books = await db.books.toArray();
  return books.filter((b) => {
    if (b.id === excludeId) return false;
    if (isbnBooks.has(b.id)) return true;
    if (normalizeKey(b.title) !== titleKey && normalizeKey(b.originalTitle ?? '') !== titleKey) return false;
    if (authorKeys.size === 0 || b.authorIds.length === 0) return true;
    return b.authorIds.some((id) => authorKeys.has(authorKeyById.get(id) ?? ''));
  });
}

/* ───────────────────────── Índice estructurado ───────────────────────── */

export interface SectionDraft {
  id?: ID;
  kind: SectionKind;
  label: string;
  title?: string;
  pageStart?: number;
}

const KIND_PATTERNS: [RegExp, SectionKind][] = [
  [/^(pr[oó]logo|prologue)\b/i, 'prologue'],
  [/^(interludio|interlude)\b/i, 'interlude'],
  [/^(ep[ií]logo|epilogue)\b/i, 'epilogue'],
  [/^(ap[eé]ndice|appendix|ars arcanum|glosario|glossary)\b/i, 'appendix'],
  [/^(parte|part|libro|book)\s+\S+/i, 'part'],
  [/^(cap[ií]tulo|chapter|cap\.)\s*/i, 'chapter']
];

/** Convierte un índice pegado (una sección por línea) en borradores de sección. */
export function parseIndexText(text: string): SectionDraft[] {
  let chapterNo = 0;
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const match = KIND_PATTERNS.find(([re]) => re.test(line));
      const kind: SectionKind = match ? match[1] : 'chapter';
      // "Capítulo 3: El faro" → label "Capítulo 3", title "El faro"
      const [head, ...rest] = line.split(/\s*[:·—–-]\s+/);
      if (kind === 'chapter') {
        chapterNo++;
        const numbered = /\d+/.test(head) && match;
        return {
          kind,
          label: numbered ? head : `Capítulo ${chapterNo}`,
          title: numbered ? rest.join(' — ') || undefined : line
        };
      }
      return { kind, label: head, title: rest.join(' — ') || undefined };
    });
}

export function generateChapterDrafts(opts: {
  count: number;
  prologue?: boolean;
  epilogue?: boolean;
  startAt?: number;
}): SectionDraft[] {
  const drafts: SectionDraft[] = [];
  if (opts.prologue) drafts.push({ kind: 'prologue', label: 'Prólogo' });
  const start = opts.startAt ?? 1;
  for (let i = 0; i < Math.min(opts.count, 1000); i++) drafts.push({ kind: 'chapter', label: `Capítulo ${start + i}` });
  if (opts.epilogue) drafts.push({ kind: 'epilogue', label: 'Epílogo' });
  return drafts;
}

/**
 * Sustituye el índice de un libro conservando los ids existentes (para no romper
 * progreso, notas ni referencias de descubrimiento). Si se elimina una sección que
 * estaba marcada como "última completada", el progreso retrocede a la anterior.
 */
export async function saveSections(bookId: ID, drafts: SectionDraft[]): Promise<void> {
  await db.transaction('rw', [db.sections, db.progress, db.books, db.history], async () => {
    const book = await db.books.get(bookId);
    if (!book) throw new Error('El libro no existe');
    const existing = await db.sections.where('bookId').equals(bookId).toArray();
    const byId = new Map(existing.map((s) => [s.id, s]));
    const keepIds = new Set<ID>();
    const next: BookSection[] = drafts.map((d, order) => {
      const prev = d.id ? byId.get(d.id) : undefined;
      const data = {
        bookId,
        editionId: book.activeEditionId,
        order,
        kind: d.kind,
        label: d.label.trim() || `Sección ${order + 1}`,
        title: d.title?.trim() || undefined,
        pageStart: d.pageStart,
        countsAsReadingUnit: d.kind !== 'part'
      };
      if (prev) {
        keepIds.add(prev.id);
        return bump(prev, data);
      }
      return stamp(data, book.isDemo) as BookSection;
    });
    const removed = existing.filter((s) => !keepIds.has(s.id));

    const progress = await db.progress.get(bookId);
    if (progress) {
      const changes: Partial<ReadingProgress> = {};
      const fixRef = (id?: ID): ID | undefined => {
        if (!id || keepIds.has(id)) return id;
        // Retrocede a la última sección conservada anterior a la eliminada.
        const old = byId.get(id);
        const candidates = next.filter((s) => old && byId.get(s.id) && byId.get(s.id)!.order < old.order);
        return candidates.at(-1)?.id;
      };
      const last = fixRef(progress.lastCompletedSectionId);
      const cur = fixRef(progress.currentSectionId);
      if (last !== progress.lastCompletedSectionId) changes.lastCompletedSectionId = last;
      if (cur !== progress.currentSectionId) changes.currentSectionId = cur;
      if (Object.keys(changes).length) await db.progress.put(bump(progress, changes));
    }

    await db.sections.bulkDelete(removed.map((s) => s.id));
    await db.sections.bulkPut(next);
    await logChange('sections', bookId, 'update', {
      summary: `Índice actualizado (${next.length} secciones)`,
      isDemo: book.isDemo
    });
  });
}

/**
 * Asigna una portada desde una URL (p. ej. Open Library). Si se pudo descargar la
 * imagen, se guarda también una copia local para que funcione sin conexión.
 */
export async function setCoverFromUrl(bookId: ID, url: string, downloaded?: Blob): Promise<void> {
  if (!/^https:\/\//i.test(url)) throw new ValidationError('La URL de portada debe empezar por https://');
  const prepared = downloaded ? await prepareImage(downloaded).catch(() => undefined) : undefined;
  await db.transaction('rw', [db.books, db.blobs, db.history], async () => {
    const book = await db.books.get(bookId);
    if (!book) throw new Error('El libro no existe');
    if (book.coverBlobId) await db.blobs.delete(book.coverBlobId);
    const coverBlobId = prepared ? await addBlob(prepared, { isDemo: book.isDemo, source: url }) : undefined;
    await db.books.put(bump(book, { coverUrl: url, coverBlobId }));
    await logChange('books', bookId, 'update', { summary: `Portada actualizada: ${book.title}`, isDemo: book.isDemo });
  });
}
