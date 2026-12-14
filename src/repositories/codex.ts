import { db } from '../db/db';
import { buildSpoilerContext, filterAuthorized, filterAuthorizedEdges, isAllowed } from '../domain/spoilers/authorize';
import type { SpoilerContext } from '../domain/spoilers/context';
import type {
  CodexEntity,
  CodexFact,
  CodexKind,
  DiscoveryRef,
  ID,
  Relationship,
  RelationshipType,
  SpoilerMode
} from '../domain/types';
import { stamp } from '../domain/util';
import { bump, logChange } from './history';
import { addBlob, prepareImage } from './blobs';
import { ValidationError } from './books';

/** Carga el contexto anti-spoilers desde IndexedDB. Único punto de entrada para la UI. */
export async function loadSpoilerContext(mode: SpoilerMode, freeConfirmed = false): Promise<SpoilerContext> {
  const [sections, progress] = await Promise.all([db.sections.toArray(), db.progress.toArray()]);
  return buildSpoilerContext({ mode, freeConfirmed, sections, progress });
}

/** Referencia creada por el propio usuario: verificada y aprobada por definición. */
export async function userDiscovery(bookId: ID, sectionId?: ID): Promise<DiscoveryRef> {
  const book = await db.books.get(bookId);
  return {
    bookId,
    seriesId: book?.seriesId,
    universeId: book?.universeId,
    sectionId,
    scope: sectionId ? 'section' : 'book-start',
    spoilerLevel: 1,
    verificationStatus: 'user-confirmed',
    userApproved: true
  };
}

export interface NewEntityInput {
  kind: CodexKind;
  name: string;
  bookId: ID;
  sectionId?: ID;
  description?: string;
}

export async function createEntity(input: NewEntityInput): Promise<ID> {
  const name = input.name.trim();
  if (!name) throw new ValidationError('El nombre es obligatorio');
  const book = await db.books.get(input.bookId);
  if (!book) throw new ValidationError('Selecciona un libro');
  const discovery = await userDiscovery(input.bookId, input.sectionId);
  const entity: CodexEntity = stamp(
    { kind: input.kind, name, bookId: input.bookId, universeId: book.universeId, discovery, provenance: 'user' as const },
    book.isDemo
  );
  await db.transaction('rw', [db.codexEntities, db.codexFacts, db.history], async () => {
    await db.codexEntities.add(entity);
    if (input.description?.trim()) {
      await db.codexFacts.add(
        stamp({ entityId: entity.id, field: 'description', value: input.description.trim(), discovery, provenance: 'user' as const }, book.isDemo)
      );
    }
    await logChange('codexEntities', entity.id, 'create', { summary: `Nuevo registro: ${name}`, isDemo: book.isDemo });
  });
  return entity.id;
}

/** Añade un hecho. Si `supersedesId` existe, el anterior se conserva (no se destruyen versiones). */
export async function addFact(input: {
  entityId: ID;
  field: string;
  value: string;
  bookId: ID;
  sectionId?: ID;
  supersedesId?: ID;
  refEntityId?: ID;
}): Promise<ID> {
  const entity = await db.codexEntities.get(input.entityId);
  if (!entity) throw new ValidationError('El registro no existe');
  let value = input.value.trim();
  if (input.refEntityId) {
    const ref = await db.codexEntities.get(input.refEntityId);
    if (!ref) throw new ValidationError('El registro enlazado no existe');
    if (ref.id === entity.id) throw new ValidationError('Un registro no puede enlazarse consigo mismo');
    value = value || ref.name;
  }
  if (!value) throw new ValidationError('El dato está vacío');
  const discovery = await userDiscovery(input.bookId, input.sectionId);
  const fact: CodexFact = stamp(
    { entityId: input.entityId, field: input.field, value, discovery, provenance: 'user' as const, supersedesId: input.supersedesId, refEntityId: input.refEntityId },
    entity.isDemo
  );
  await db.codexFacts.add(fact);
  await logChange('codexFacts', fact.id, 'create', { summary: `Dato añadido a ${entity.name}`, isDemo: entity.isDemo });
  return fact.id;
}

export async function deleteEntity(id: ID): Promise<void> {
  await db.transaction('rw', [db.codexEntities, db.codexFacts, db.relationships, db.history, db.mapMarkers, db.blobs], async () => {
    const e = await db.codexEntities.get(id);
    if (!e) return;
    await db.codexFacts.where('entityId').equals(id).delete();
    await db.codexFacts.where('refEntityId').equals(id).delete();
    await db.mapMarkers.where('entityId').equals(id).delete();
    if (e.portraitBlobId) await db.blobs.delete(e.portraitBlobId);
    await db.relationships.filter((r) => r.fromId === id || r.toId === id).delete();
    await db.codexEntities.delete(id);
    await logChange('codexEntities', id, 'delete', { before: e, summary: `Registro eliminado: ${e.name}`, isDemo: e.isDemo });
  });
}

export async function renameEntity(id: ID, name: string): Promise<void> {
  const e = await db.codexEntities.get(id);
  if (!e || !name.trim()) return;
  await db.codexEntities.put(bump(e, { name: name.trim() }));
}

export async function addRelationship(input: {
  fromId: ID;
  toId: ID;
  type: RelationshipType;
  description?: string;
  bookId: ID;
  sectionId?: ID;
}): Promise<ID> {
  if (input.fromId === input.toId) throw new ValidationError('Elige dos registros distintos');
  const from = await db.codexEntities.get(input.fromId);
  const discovery = await userDiscovery(input.bookId, input.sectionId);
  const rel: Relationship = stamp(
    { fromId: input.fromId, toId: input.toId, type: input.type, description: input.description?.trim() || undefined, discovery, provenance: 'user' as const },
    from?.isDemo
  );
  await db.relationships.add(rel);
  return rel.id;
}

export interface AuthorizedEntityView {
  entity: CodexEntity;
  /** Hechos visibles, ya resueltas las versiones (si una versión nueva es visible, oculta la anterior). */
  facts: CodexFact[];
  /** Todos los hechos visibles, incluidas versiones anteriores (evolución e historial). */
  allFacts: CodexFact[];
  relationships: { rel: Relationship; other: CodexEntity }[];
}

/**
 * Vista del Living Codex filtrada por el motor anti-spoilers.
 * Lo bloqueado ni siquiera se cuenta: no se devuelve en absoluto.
 */
export function authorizedCodex(
  data: { entities: CodexEntity[]; facts: CodexFact[]; relationships: Relationship[] },
  ctx: SpoilerContext
): AuthorizedEntityView[] {
  const entities = filterAuthorized(data.entities, (e) => e.discovery, ctx);
  const allowedIds = new Set(entities.map((e) => e.id));
  const byId = new Map(entities.map((e) => [e.id, e]));

  // Un dato que enlaza a otro registro solo es visible si ese registro también lo es.
  const visibleFacts = data.facts.filter(
    (f) => allowedIds.has(f.entityId) && (!f.refEntityId || allowedIds.has(f.refEntityId)) && isAllowed(f.discovery, ctx)
  );
  const supersededVisible = new Set(visibleFacts.map((f) => f.supersedesId).filter(Boolean) as ID[]);
  const currentFacts = visibleFacts.filter((f) => !supersededVisible.has(f.id));

  const edges = filterAuthorizedEdges(data.relationships, (r) => r.discovery, allowedIds, ctx);

  return entities.map((entity) => ({
    entity,
    facts: currentFacts.filter((f) => f.entityId === entity.id),
    allFacts: visibleFacts.filter((f) => f.entityId === entity.id),
    relationships: edges
      .filter((r) => r.fromId === entity.id || r.toId === entity.id)
      .map((rel) => ({ rel, other: byId.get(rel.fromId === entity.id ? rel.toId : rel.fromId)! }))
  }));
}

export async function updateEntityMeta(
  id: ID,
  changes: Partial<Pick<CodexEntity, 'importance' | 'chrono' | 'name'>>
): Promise<void> {
  const e = await db.codexEntities.get(id);
  if (!e) return;
  if (changes.name !== undefined && !changes.name.trim()) throw new ValidationError('El nombre no puede estar vacío');
  await db.codexEntities.put(bump<CodexEntity>(e, changes));
}

/** Retrato o imagen del registro. Por defecto se etiqueta como interpretación artística. */
export async function setPortrait(id: ID, file: Blob | null, isInterpretation = true): Promise<void> {
  const prepared = file ? await prepareImage(file, 900) : undefined;
  await db.transaction('rw', [db.codexEntities, db.blobs], async () => {
    const e = await db.codexEntities.get(id);
    if (!e) return;
    if (e.portraitBlobId) await db.blobs.delete(e.portraitBlobId);
    const portraitBlobId = prepared ? await addBlob(prepared, { isDemo: e.isDemo }) : undefined;
    await db.codexEntities.put(bump(e, { portraitBlobId, portraitIsInterpretation: prepared ? isInterpretation : undefined }));
  });
}

/**
 * Restaura una versión anterior de un dato SIN destruir la historia: crea una versión
 * nueva con el valor antiguo que sustituye a la vigente, en el punto de lectura actual.
 */
export async function restoreFactVersion(oldFactId: ID, currentFactId: ID, bookId: ID, sectionId?: ID): Promise<ID> {
  const old = await db.codexFacts.get(oldFactId);
  if (!old) throw new ValidationError('La versión no existe');
  return addFact({ entityId: old.entityId, field: old.field, value: old.value, refEntityId: old.refEntityId, bookId, sectionId, supersedesId: currentFactId });
}

export async function deleteFact(id: ID): Promise<void> {
  const f = await db.codexFacts.get(id);
  if (!f) return;
  await db.transaction('rw', [db.codexFacts, db.history], async () => {
    // Las versiones que apuntaban a este dato pasan a apuntar a su predecesor.
    await db.codexFacts.where('supersedesId').equals(id).modify({ supersedesId: f.supersedesId });
    await db.codexFacts.delete(id);
    await logChange('codexFacts', id, 'delete', { before: f, summary: 'Dato eliminado', isDemo: f.isDemo });
  });
}
