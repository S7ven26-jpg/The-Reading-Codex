import { describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { CodexDB } from './db';

describe('migración de esquema', () => {
  it('una base v1 existente se actualiza a v2 conservando los datos', async () => {
    const name = 'codex-migracion-' + Math.random();
    const v1 = new Dexie(name);
    v1.version(1).stores({
      books: 'id, title, seriesId, universeId, favorite, updatedAt, isDemo, *tags, *authorIds, *genres',
      codexFacts: 'id, entityId, field, supersedesId, isDemo'
    });
    await v1.table('books').add({ id: 'b1', title: 'Mi libro', tags: [], authorIds: [], genres: [] });
    await v1.table('codexFacts').add({ id: 'f1', entityId: 'e1', field: 'description', value: 'x' });
    v1.close();

    const v2 = new CodexDB(name);
    await v2.open();
    expect(v2.verno).toBe(2);
    expect((await v2.books.get('b1'))?.title).toBe('Mi libro');
    expect(await v2.codexFacts.where('refEntityId').equals('nada').count()).toBe(0);
    expect(await v2.maps.count()).toBe(0);
    v2.close();
  });
});
