import { db } from '../db/db';
import type { Author, ID, Series, Universe } from '../domain/types';
import { normalizeKey, stamp } from '../domain/util';

/** Devuelve el id del autor con ese nombre, creándolo si no existe (sin duplicados). */
export async function upsertAuthor(name: string, isDemo?: boolean): Promise<ID> {
  const key = normalizeKey(name);
  const existing = await db.authors.where('key').equals(key).first();
  if (existing) return existing.id;
  const author: Author = stamp({ name: name.trim(), key }, isDemo);
  await db.authors.add(author);
  return author.id;
}

export async function upsertAuthors(names: string[], isDemo?: boolean): Promise<ID[]> {
  const ids: ID[] = [];
  for (const n of names) if (n.trim()) ids.push(await upsertAuthor(n, isDemo));
  return Array.from(new Set(ids));
}

export async function upsertUniverse(name: string, isDemo?: boolean): Promise<ID> {
  const key = normalizeKey(name);
  const existing = await db.universes.where('key').equals(key).first();
  if (existing) return existing.id;
  const u: Universe = stamp({ name: name.trim(), key }, isDemo);
  await db.universes.add(u);
  return u.id;
}

export async function upsertSeries(name: string, universeId?: ID, isDemo?: boolean): Promise<ID> {
  const key = normalizeKey(name);
  const existing = await db.series.where('key').equals(key).first();
  if (existing) {
    if (universeId && !existing.universeId) await db.series.update(existing.id, { universeId });
    return existing.id;
  }
  const s: Series = stamp({ name: name.trim(), key, universeId }, isDemo);
  await db.series.add(s);
  return s.id;
}

/** Elimina autores, sagas y universos que ya no usa ningún libro. */
export async function pruneOrphans(): Promise<void> {
  const books = await db.books.toArray();
  const usedAuthors = new Set(books.flatMap((b) => b.authorIds));
  const usedSeries = new Set(books.map((b) => b.seriesId).filter(Boolean));
  const usedUniverses = new Set(books.map((b) => b.universeId).filter(Boolean));
  const entityUniverses = new Set((await db.codexEntities.toArray()).map((e) => e.universeId).filter(Boolean));
  await db.authors.filter((a) => !usedAuthors.has(a.id)).delete();
  await db.series.filter((s) => !usedSeries.has(s.id)).delete();
  await db.universes.filter((u) => !usedUniverses.has(u.id) && !entityUniverses.has(u.id)).delete();
}
