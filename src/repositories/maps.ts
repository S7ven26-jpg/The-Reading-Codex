import { db } from '../db/db';
import type { CodexMap, ID, MapMarker, MarkerLayer } from '../domain/types';
import { stamp } from '../domain/util';
import { addBlob, prepareImage } from './blobs';
import { bump, logChange } from './history';
import { userDiscovery } from './codex';
import { ValidationError } from './books';

export async function createMap(input: {
  name: string;
  bookId: ID;
  file: Blob;
  sectionId?: ID;
  mayRevealFuture: boolean;
  approximate: boolean;
  source?: string;
}): Promise<ID> {
  if (!input.name.trim()) throw new ValidationError('Ponle un nombre al mapa');
  // Los mapas necesitan resolución: lado mayor hasta 2400 px.
  const prepared = await prepareImage(input.file, 2400);
  const book = await db.books.get(input.bookId);
  if (!book) throw new ValidationError('Selecciona un libro');
  const discovery = await userDiscovery(input.bookId, input.sectionId);
  return db.transaction('rw', [db.maps, db.blobs, db.history], async () => {
    const imageBlobId = await addBlob(prepared, { isDemo: book.isDemo, source: input.source });
    const map: CodexMap = stamp(
      {
        name: input.name.trim(),
        bookId: input.bookId,
        universeId: book.universeId,
        imageBlobId,
        width: prepared.width,
        height: prepared.height,
        discovery,
        mayRevealFuture: input.mayRevealFuture,
        approximate: input.approximate,
        source: input.source?.trim() || undefined
      },
      book.isDemo
    );
    await db.maps.add(map);
    await logChange('maps', map.id, 'create', { summary: `Mapa añadido: ${map.name}`, isDemo: book.isDemo });
    return map.id;
  });
}

export async function deleteMap(id: ID): Promise<void> {
  await db.transaction('rw', [db.maps, db.mapMarkers, db.blobs, db.history], async () => {
    const map = await db.maps.get(id);
    if (!map) return;
    await db.mapMarkers.where('mapId').equals(id).delete();
    await db.blobs.delete(map.imageBlobId);
    await db.maps.delete(id);
    await logChange('maps', id, 'delete', { summary: `Mapa eliminado: ${map.name}`, isDemo: map.isDemo });
  });
}

export interface MarkerInput {
  mapId: ID;
  x: number;
  y: number;
  label: string;
  entityId?: ID;
  layer: MarkerLayer;
  note?: string;
  approximate: boolean;
  bookId: ID;
  sectionId?: ID;
}

export async function addMarker(input: MarkerInput): Promise<ID> {
  if (!input.label.trim()) throw new ValidationError('El marcador necesita un nombre');
  if (!(input.x >= 0 && input.x <= 1 && input.y >= 0 && input.y <= 1)) throw new ValidationError('Posición fuera del mapa');
  const map = await db.maps.get(input.mapId);
  if (!map) throw new ValidationError('El mapa no existe');
  const discovery = await userDiscovery(input.bookId, input.sectionId);
  const marker: MapMarker = stamp(
    {
      mapId: input.mapId,
      entityId: input.entityId || undefined,
      label: input.label.trim(),
      x: input.x,
      y: input.y,
      layer: input.layer,
      note: input.note?.trim() || undefined,
      approximate: input.approximate,
      discovery
    },
    map.isDemo
  );
  await db.mapMarkers.add(marker);
  return marker.id;
}

export async function moveMarker(id: ID, x: number, y: number): Promise<void> {
  const m = await db.mapMarkers.get(id);
  if (m) await db.mapMarkers.put(bump(m, { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) }));
}

export async function deleteMarker(id: ID): Promise<void> {
  await db.mapMarkers.delete(id);
}
