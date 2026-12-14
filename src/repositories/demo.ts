/**
 * DATOS DE DEMOSTRACIÓN — universo literario 100 % ficticio creado para este proyecto.
 * No contiene spoilers reales de ningún autor. Todos los registros llevan isDemo: true,
 * se muestran con la etiqueta DEMO y pueden eliminarse con una sola acción.
 */
import { db } from '../db/db';
import type { CodexEntity, CodexFact, DiscoveryRef, ID, Relationship, VerificationStatus } from '../domain/types';
import { stamp } from '../domain/util';
import { createBook, generateChapterDrafts, saveSections } from './books';
import { createEntry } from './journal';
import { setLastCompleted, setPage, setStatus } from './progress';
import { pruneOrphans } from './catalog';

export async function hasDemoData(): Promise<boolean> {
  return (await db.books.filter((b) => b.isDemo === true).count()) > 0;
}

export async function seedDemo(): Promise<void> {
  if (await hasDemoData()) return;

  const book1 = await createBook(
    {
      title: 'La Marea de Sal',
      authors: ['Elena Varo (autora ficticia)'],
      genres: ['epic-fantasy'],
      subgenres: ['Fantasía marítima'],
      seriesName: 'Crónicas del Faro Hundido (demo)',
      universeName: 'El Archipiélago de Ceniza (demo)',
      seriesOrder: 1,
      publicationDate: '2024',
      synopsis:
        'Una joven cartógrafa del puerto de Vigía descubre que las mareas del archipiélago esconden un lenguaje olvidado. (Libro ficticio de demostración.)',
      tags: ['demo'],
      favorite: true,
      edition: { format: 'physical', pageCount: 320, language: 'es', label: 'Edición de demostración' }
    },
    { isDemo: true, initialStatus: 'reading' }
  );
  const book2 = await createBook(
    {
      title: 'El Faro sin Luz',
      authors: ['Elena Varo (autora ficticia)'],
      genres: ['epic-fantasy'],
      subgenres: ['Fantasía marítima'],
      seriesName: 'Crónicas del Faro Hundido (demo)',
      universeName: 'El Archipiélago de Ceniza (demo)',
      seriesOrder: 2,
      publicationDate: '2025',
      synopsis: 'Segunda parte de la saga ficticia de demostración.',
      tags: ['demo'],
      favorite: false,
      edition: { format: 'ebook', pageCount: 410, language: 'es', label: 'Edición de demostración' }
    },
    { isDemo: true, initialStatus: 'pending' }
  );

  await saveSections(book1, generateChapterDrafts({ count: 8, prologue: true, epilogue: true }));
  await saveSections(book2, generateChapterDrafts({ count: 6, prologue: true }));
  const s1 = await db.sections.where('bookId').equals(book1).sortBy('order');
  const s2 = await db.sections.where('bookId').equals(book2).sortBy('order');
  // s1: [0] Prólogo, [1..8] Capítulos 1–8, [9] Epílogo
  const sec = (n: number) => s1[n].id;

  await setStatus(book1, 'reading');
  await setLastCompleted(book1, sec(3)); // Último completado: Capítulo 3 → leyendo el 4
  await setPage(book1, 92);

  const book = await db.books.get(book1);
  const ref = (sectionId: ID | undefined, opts: { bookId?: ID; level?: 0 | 1 | 2 | 3; status?: VerificationStatus } = {}): DiscoveryRef => ({
    bookId: opts.bookId ?? book1,
    seriesId: book?.seriesId,
    universeId: book?.universeId,
    sectionId,
    scope: 'section',
    spoilerLevel: opts.level ?? 1,
    verificationStatus: opts.status ?? 'verified',
    userApproved: true,
    sourceReference: 'Datos de demostración'
  });

  const entity = (kind: CodexEntity['kind'], name: string, discovery: DiscoveryRef): CodexEntity =>
    stamp({ kind, name, bookId: discovery.bookId, universeId: book?.universeId, discovery, provenance: 'demo' as const }, true);
  const fact = (e: CodexEntity, field: string, value: string, discovery: DiscoveryRef, supersedesId?: ID): CodexFact =>
    stamp({ entityId: e.id, field, value, discovery, provenance: 'demo' as const, supersedesId }, true);

  const iria = entity('character', 'Iria Calvet', ref(sec(0)));
  const odran = entity('character', 'Maese Odran', ref(sec(1)));
  const tavo = entity('character', 'Tavo Rull', ref(sec(2)));
  const nerea = entity('character', 'Capitana Nerea Duat', ref(sec(6), { level: 2 })); // bloqueada
  const ahogado = entity('character', 'El Ahogado', ref(sec(2), { status: 'uncertain' })); // referencia incierta → bloqueada
  const vigia = entity('location', 'Puerto Vigía', ref(sec(0), { level: 0 }));
  const ceniza = entity('location', 'Isla de Ceniza', ref(sec(3)));
  const faro = entity('location', 'El Faro Hundido', ref(sec(8), { level: 3 })); // bloqueado
  const mareo = entity('magic-system', 'Mareomancia', ref(sec(2)));
  const naufragio = entity('event', 'El naufragio del Albatros', ref(sec(0)));
  const sombra = entity('mystery', 'La sombra bajo el faro', ref(s2[1].id, { bookId: book2, level: 2 })); // libro 2 → bloqueada

  const affOdran = fact(odran, 'affiliation', 'Maestro cartógrafo del puerto', ref(sec(1)));
  const facts: CodexFact[] = [
    fact(iria, 'description', 'Joven cartógrafa de Puerto Vigía, meticulosa y testaruda.', ref(sec(0))),
    fact(iria, 'occupation', 'Aprendiz de cartógrafa', ref(sec(1))),
    fact(iria, 'ability', 'Percibe patrones en las mareas que otros no ven.', ref(sec(2))),
    fact(iria, 'affiliation', 'Gremio de Faroleros', ref(sec(6), { level: 2 })), // bloqueado
    fact(iria, 'alias', 'La Sin Sombra', ref(sec(7), { level: 3 })), // bloqueado
    fact(odran, 'description', 'Anciano de manos manchadas de tinta. Mentor de Iria.', ref(sec(1))),
    affOdran,
    fact(odran, 'affiliation', 'Líder secreto de la Hermandad del Coral', ref(sec(5), { level: 3 }), affOdran.id), // bloqueado (nueva versión)
    fact(tavo, 'description', 'Contrabandista simpático que conoce todos los atajos del puerto.', ref(sec(2))),
    fact(vigia, 'description', 'Ciudad portuaria construida sobre pilotes de piedra negra.', ref(sec(0), { level: 0 })),
    fact(ceniza, 'description', 'Isla volcánica donde las mareas suben dos veces más rápido.', ref(sec(3))),
    fact(mareo, 'description', 'Arte de leer y alterar las mareas mediante cantos.', ref(sec(2))),
    fact(mareo, 'note', 'Su precio: cada uso consume un recuerdo.', ref(sec(4), { level: 2 })), // capítulo actual → bloqueado en modo estricto
    fact(naufragio, 'description', 'El barco de los padres de Iria se hundió frente al arrecife.', ref(sec(0)))
  ];

  const rel = (a: CodexEntity, b: CodexEntity, type: Relationship['type'], discovery: DiscoveryRef, description?: string): Relationship =>
    stamp({ fromId: a.id, toId: b.id, type, discovery, provenance: 'demo' as const, description }, true);
  const relationships: Relationship[] = [
    rel(odran, iria, 'mentorship', ref(sec(1)), 'Odran le enseña cartografía.'),
    rel(iria, tavo, 'friendship', ref(sec(2)), 'Amigos desde la infancia.'),
    rel(odran, nerea, 'alliance', ref(sec(6), { level: 3 })) // bloqueada: Nerea aún no ha aparecido
  ];

  await db.codexEntities.bulkAdd([iria, odran, tavo, nerea, ahogado, vigia, ceniza, faro, mareo, naufragio, sombra]);
  await db.codexFacts.bulkAdd(facts);
  await db.relationships.bulkAdd(relationships);

  await createEntry(
    { type: 'theory', bookId: book1, sectionId: sec(3), title: 'Odran oculta algo', body: 'Cada vez que alguien menciona el arrecife, Odran cambia de tema. Sospecho que sabe más sobre el naufragio del Albatros.', tags: ['odran', 'naufragio'], favorite: true },
    { isDemo: true }
  );
  await createEntry(
    { type: 'note', bookId: book1, sectionId: sec(2), body: 'La Mareomancia parece funcionar con cantos. ¿Cualquiera puede aprenderla?', tags: ['magia'], favorite: false },
    { isDemo: true }
  );
  await createEntry(
    { type: 'quote', bookId: book1, sectionId: sec(1), page: 31, body: '«Un mapa no dice dónde estás; dice dónde estuvo alguien.» (cita ficticia de demostración)', tags: [], favorite: false },
    { isDemo: true }
  );
  await createEntry(
    { type: 'question', bookId: book1, sectionId: sec(3), body: '¿Por qué las mareas de la Isla de Ceniza son más rápidas?', tags: ['misterio'], favorite: false },
    { isDemo: true }
  );
  await createEntry(
    { type: 'chapter-rating', bookId: book1, sectionId: sec(3), rating: 4, body: 'Gran ritmo en la llegada a la isla.', tags: [], favorite: false },
    { isDemo: true }
  );
}

/** Elimina TODOS los registros de demostración, sin tocar la biblioteca personal. */
export async function removeDemo(): Promise<void> {
  const tables = [db.books, db.editions, db.sections, db.progress, db.progressLog, db.sessions, db.journal, db.goals, db.codexEntities, db.codexFacts, db.relationships, db.history, db.blobs, db.aiConversations, db.aiProposals, db.authors, db.series, db.universes];
  await db.transaction('rw', tables, async () => {
    for (const t of tables) await t.filter((r: { isDemo?: boolean }) => r.isDemo === true).delete();
  });
  await pruneOrphans();
}
