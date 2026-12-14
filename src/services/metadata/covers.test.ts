import { describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { parseOpenLibrary } from './covers';
import { db } from '../../db/db';
import { createBook, setCoverFromUrl } from '../../repositories/books';

describe('portadas', () => {
  it('prioriza ediciones en español y elimina duplicados', () => {
    const list = parseOpenLibrary({
      docs: [
        {
          title: 'Ben-Hur',
          cover_i: 10,
          editions: { docs: [{ title: 'Ben-Hur', cover_i: 20, language: ['eng'] }, { title: 'Ben-Hur', cover_i: 30, language: ['spa'] }, { cover_i: 10 }] }
        },
        { cover_i: -1 }
      ]
    });
    expect(list.map((c) => c.id)).toEqual(['ol-30', 'ol-20', 'ol-10']);
    expect(list[0].spanish).toBe(true);
    expect(list[0].url).toBe('https://covers.openlibrary.org/b/id/30-L.jpg');
  });

  it('guarda la URL de portada y rechaza URLs no seguras', async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    const id = await createBook({ title: 'Ben-Hur', authors: ['Lewis Wallace'], genres: [], subgenres: [], tags: [], favorite: false, edition: { format: 'physical' } });
    await setCoverFromUrl(id, 'https://covers.openlibrary.org/b/id/30-L.jpg');
    expect((await db.books.get(id))?.coverUrl).toContain('30-L.jpg');
    await expect(setCoverFromUrl(id, 'http://ejemplo.com/a.jpg')).rejects.toThrow();
  });
});
