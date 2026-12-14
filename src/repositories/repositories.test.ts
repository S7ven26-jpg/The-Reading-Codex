import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db';
import { createBook, deleteBook, findDuplicates, generateChapterDrafts, parseIndexText, saveSections, ValidationError } from './books';
import { setLastCompleted, setPage, setStatus } from './progress';
import { finishSession, pauseSession, resumeSession, startSession } from './sessions';
import { authorizedCodex, loadSpoilerContext } from './codex';
import { removeDemo, seedDemo } from './demo';
import { createEntry } from './journal';
import { analyzeBackup, exportAll, restoreBackup } from '../services/backup/backup';
import { buildCompanionPrompt } from '../services/ai/promptBuilder';
import { computePercent } from '../domain/progress';
import { csvCell } from '../services/backup/exporters';
import { searchAll } from '../domain/search';

const baseInput = {
  title: 'El nombre del viento',
  authors: ['Patrick Rothfuss'],
  genres: ['fantasy' as const],
  subgenres: [],
  tags: [],
  favorite: false,
  edition: { format: 'physical' as const, pageCount: 880, isbn: '978-84-01-35201-6' }
};

async function codexNames() {
  const ctx = await loadSpoilerContext('strict');
  const data = { entities: await db.codexEntities.toArray(), facts: await db.codexFacts.toArray(), relationships: await db.relationships.toArray() };
  return authorizedCodex(data, ctx);
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('biblioteca', () => {
  it('crea un libro con edición y progreso, y persiste', async () => {
    const id = await createBook(baseInput);
    const book = await db.books.get(id);
    expect(book?.title).toBe('El nombre del viento');
    expect((await db.editions.get(book!.activeEditionId!))?.isbn).toBe('9788401352016');
    expect((await db.progress.get(id))?.status).toBe('pending');
    expect(await db.authors.count()).toBe(1);
  });

  it('valida datos obligatorios', async () => {
    await expect(createBook({ ...baseInput, title: '  ' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('detecta duplicados por ISBN y por título + autor', async () => {
    await createBook(baseInput);
    expect(await findDuplicates({ title: 'Otro', authors: [], isbn: '9788401352016' })).toHaveLength(1);
    expect(await findDuplicates({ title: 'el nombre del VIENTO', authors: ['patrick rothfuss'] })).toHaveLength(1);
    expect(await findDuplicates({ title: 'El nombre del viento', authors: ['Otra persona'] })).toHaveLength(0);
  });

  it('no duplica autores al reutilizarlos', async () => {
    await createBook(baseInput);
    await createBook({ ...baseInput, title: 'El temor de un hombre sabio', edition: { format: 'ebook' } });
    expect(await db.authors.count()).toBe(1);
  });

  it('interpreta un índice pegado', () => {
    const drafts = parseIndexText('Prólogo: Un silencio\nCapítulo 1: El faro\nInterludio — Lejos\nEl regreso\nEpílogo');
    expect(drafts.map((d) => d.kind)).toEqual(['prologue', 'chapter', 'interlude', 'chapter', 'epilogue']);
    expect(drafts[1]).toMatchObject({ label: 'Capítulo 1', title: 'El faro' });
  });

  it('elimina un libro en cascada', async () => {
    const id = await createBook(baseInput);
    await saveSections(id, generateChapterDrafts({ count: 3 }));
    await createEntry({ type: 'note', bookId: id, body: 'nota', tags: [], favorite: false });
    await deleteBook(id);
    expect(await db.books.count()).toBe(0);
    expect(await db.sections.count()).toBe(0);
    expect(await db.journal.count()).toBe(0);
    expect(await db.authors.count()).toBe(0);
  });
});

describe('progreso', () => {
  it('distingue capítulo actual y último completado, y calcula porcentaje', async () => {
    const id = await createBook({ ...baseInput, edition: { format: 'physical' } });
    await saveSections(id, generateChapterDrafts({ count: 4, prologue: true }));
    const secs = await db.sections.where('bookId').equals(id).sortBy('order');
    await setLastCompleted(id, secs[1].id);
    const p = await db.progress.get(id);
    expect(p?.lastCompletedSectionId).toBe(secs[1].id);
    expect(p?.currentSectionId).toBe(secs[2].id);
    expect(p?.status).toBe('reading');
    expect(computePercent(p, undefined, secs)).toBe(40);
  });

  it('registra páginas solo como avances positivos y completa el libro', async () => {
    const id = await createBook(baseInput);
    await setPage(id, 100);
    await setPage(id, 80); // retroceso: no resta estadísticas
    await setStatus(id, 'completed');
    const log = await db.progressLog.where('bookId').equals(id).toArray();
    expect(log.reduce((a, e) => a + e.pagesDelta, 0)).toBe(880);
    const p = await db.progress.get(id);
    expect(p?.everCompleted).toBe(true);
    expect(p?.currentPage).toBe(880);
  });

  it('las sesiones no modifican el progreso sin confirmación', async () => {
    const id = await createBook(baseInput);
    await setPage(id, 10);
    const s1 = await startSession(id);
    await pauseSession(s1);
    await resumeSession(s1);
    await finishSession(s1, { endPage: 50, applyProgress: false });
    expect((await db.progress.get(id))?.currentPage).toBe(10);
    const s2 = await startSession(id);
    await finishSession(s2, { endPage: 50, applyProgress: true });
    expect((await db.progress.get(id))?.currentPage).toBe(50);
    await expect(startSession(id).then(() => startSession(id))).rejects.toThrow();
  });
});

describe('anti-spoilers con datos reales (demo)', () => {
  it('el Living Codex solo muestra lo descubierto y oculta nodos/relaciones futuras', async () => {
    await seedDemo();
    const views = await codexNames();
    const names = views.map((v) => v.entity.name);
    expect(names).toContain('Iria Calvet');
    expect(names).toContain('Isla de Ceniza');
    expect(names).not.toContain('Capitana Nerea Duat'); // capítulo 6
    expect(names).not.toContain('El Faro Hundido'); // capítulo 8
    expect(names).not.toContain('El Ahogado'); // referencia incierta
    expect(names).not.toContain('La sombra bajo el faro'); // libro 2 no iniciado

    const odran = views.find((v) => v.entity.name === 'Maese Odran')!;
    expect(odran.facts.map((f) => f.value)).toContain('Maestro cartógrafo del puerto');
    expect(odran.facts.map((f) => f.value).join()).not.toMatch(/Hermandad/);
    expect(odran.relationships.map((r) => r.other.name)).not.toContain('Capitana Nerea Duat');

    const iria = views.find((v) => v.entity.name === 'Iria Calvet')!;
    expect(iria.facts.map((f) => f.value).join()).not.toMatch(/Sin Sombra|Gremio/);
  });

  it('al retroceder el progreso se vuelve a ocultar el contenido', async () => {
    await seedDemo();
    const book = (await db.books.toArray()).find((b) => b.title === 'La Marea de Sal')!;
    const secs = await db.sections.where('bookId').equals(book.id).sortBy('order');
    await setLastCompleted(book.id, secs[0].id); // solo el prólogo
    const names = (await codexNames()).map((v) => v.entity.name);
    expect(names).toContain('Iria Calvet');
    expect(names).not.toContain('Maese Odran');
    expect(names).not.toContain('Isla de Ceniza');
  });

  it('el prompt para IA externa excluye la información futura', async () => {
    await seedDemo();
    const views = await codexNames();
    const prompt = buildCompanionPrompt({
      mode: 'theory',
      question: '¿Quién es realmente Odran?',
      bookTitle: 'La Marea de Sal',
      authors: [],
      spoilerMode: 'strict',
      lastCompletedLabel: 'Capítulo 3',
      codex: views,
      notes: []
    });
    expect(prompt).toContain('Iria Calvet');
    expect(prompt).not.toMatch(/Nerea|Hermandad|Sin Sombra|Faro Hundido|Ahogado|consume un recuerdo/);
  });

  it('la búsqueda global no expone personajes ni datos bloqueados', async () => {
    await seedDemo();
    const codex = await codexNames();
    const journal = await db.journal.toArray();
    const find = (q: string) => searchAll(q, { books: [], codex, journal, includeDemo: true });
    expect(find('Iria').codex.map((v) => v.entity.name)).toContain('Iria Calvet');
    expect(find('Nerea').codex).toHaveLength(0);
    expect(find('Hermandad').codex).toHaveLength(0); // dato futuro de un personaje visible
    expect(find('Sin Sombra').codex).toHaveLength(0);
    expect(find('Ahogado').codex).toHaveLength(0);
  });

  it('eliminar la demo no toca la biblioteca personal', async () => {
    await seedDemo();
    const mine = await createBook(baseInput);
    await removeDemo();
    expect((await db.books.toArray()).map((b) => b.id)).toEqual([mine]);
    expect(await db.codexEntities.count()).toBe(0);
    expect(await db.authors.count()).toBe(1);
  });
});

describe('backup', () => {
  it('exporta, valida y restaura (reemplazo y fusión)', async () => {
    const id = await createBook(baseInput);
    await createEntry({ type: 'reflection', bookId: id, body: 'Me encanta', tags: ['x'], favorite: true });
    const backup = await exportAll();
    const text = JSON.stringify(backup);

    await Promise.all(db.tables.map((t) => t.clear()));
    const analysis = await analyzeBackup(text);
    expect(analysis.ok).toBe(true);
    expect(analysis.counts.books).toBe(1);
    const res = await restoreBackup(analysis.backup!, 'replace');
    expect(res.added).toBeGreaterThan(0);
    expect((await db.books.get(id))?.title).toBe('El nombre del viento');

    const again = await analyzeBackup(text);
    expect(again.conflicts).toBeGreaterThan(0);
    const merged = await restoreBackup(again.backup!, 'merge');
    expect(merged.added).toBe(0);
    expect(await db.books.count()).toBe(1);
  });

  it('rechaza archivos que no son backups o de versiones futuras', async () => {
    expect((await analyzeBackup('{nope')).ok).toBe(false);
    expect((await analyzeBackup('{"hola":1}')).ok).toBe(false);
    const future = { format: 'the-reading-codex-backup', formatVersion: 99, schemaVersion: 1, exportedAt: '', scope: 'full', tables: {} };
    expect((await analyzeBackup(JSON.stringify(future))).ok).toBe(false);
  });

  it('neutraliza contaminación de prototipos y registros inválidos', async () => {
    const evil = '{"format":"the-reading-codex-backup","formatVersion":1,"schemaVersion":1,"exportedAt":"x","scope":"full","tables":{"books":[{"id":"1","__proto__":{"polluted":true}}]}}';
    const a = await analyzeBackup(evil);
    expect(a.ok).toBe(false); // faltan campos obligatorios
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('protege el CSV contra inyección de fórmulas', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('a,b')).toBe('"a,b"');
  });
});
