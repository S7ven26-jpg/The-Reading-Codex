import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db';
import { seedDemo, removeDemo } from '../repositories/demo';
import { authorizedCodex, loadSpoilerContext, restoreFactVersion, addFact, deleteEntity } from '../repositories/codex';
import { setLastCompleted } from '../repositories/progress';
import {
  authorizedAtlas,
  buildTimeline,
  discoveryHistory,
  journeys,
  knowledgeModules,
  restrictContext,
  type DiscoveryIndex
} from './codexViews';
import type { SpoilerContext } from './spoilers/context';

async function load(ctxOverride?: (c: SpoilerContext) => SpoilerContext) {
  let ctx = await loadSpoilerContext('strict');
  if (ctxOverride) ctx = ctxOverride(ctx);
  const views = authorizedCodex(
    { entities: await db.codexEntities.toArray(), facts: await db.codexFacts.toArray(), relationships: await db.relationships.toArray() },
    ctx
  );
  const sections = await db.sections.toArray();
  const books = await db.books.toArray();
  const idx: DiscoveryIndex = {
    sections: new Map(sections.map((s) => [s.id, { order: s.order, label: s.label, bookId: s.bookId }])),
    bookRank: new Map(books.map((b) => [b.id, b.seriesOrder ?? 99]))
  };
  const allowed = new Set(views.map((v) => v.entity.id));
  const atlas = authorizedAtlas(await db.maps.toArray(), await db.mapMarkers.toArray(), allowed, ctx);
  return { ctx, views, idx, atlas };
}

const book1 = async () => (await db.books.toArray()).find((b) => b.title === 'La Marea de Sal')!;

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await seedDemo();
});

describe('Fase 2 · anti-spoilers en atlas, rutas, cronología y grafo', () => {
  it('el atlas no muestra lugares futuros y el mapa está marcado como revelador', async () => {
    const { atlas } = await load();
    expect(atlas.maps).toHaveLength(1);
    expect(atlas.maps[0].mayRevealFuture).toBe(true);
    const labels = atlas.markers.map((m) => m.label);
    expect(labels).toContain('Puerto Vigía');
    expect(labels).toContain('Isla de Ceniza');
    expect(labels).not.toContain('El Faro Hundido');
  });

  it('las rutas de personajes solo incluyen paradas descubiertas', async () => {
    const { views, atlas, idx } = await load();
    const iria = journeys(views, atlas.markers, idx).find((j) => j.entity.name === 'Iria Calvet')!;
    expect(iria.points.map((p) => p.label)).toEqual(['Puerto Vigía', 'Isla de Ceniza']);
  });

  it('la cronología oculta acontecimientos futuros y ordena por cronología interna', async () => {
    const { views, idx } = await load();
    const chrono = buildTimeline(views, 'chronological', idx).map((e) => e.view.entity.name);
    expect(chrono).toEqual(['El Pacto de las Mareas', 'El naufragio del Albatros', 'Llegada a la Isla de Ceniza']);
    expect(chrono).not.toContain('La tormenta sin viento');
    const discovery = buildTimeline(views, 'discovery', idx).map((e) => e.view.entity.name);
    expect(discovery).toEqual(['El naufragio del Albatros', 'El Pacto de las Mareas', 'Llegada a la Isla de Ceniza']);
  });

  it('filtra la cronología por personaje usando solo vínculos permitidos', async () => {
    const { views, idx } = await load();
    const tavo = views.find((v) => v.entity.name === 'Tavo Rull')!;
    expect(buildTimeline(views, 'discovery', idx, tavo.entity.id).map((e) => e.view.entity.name)).toEqual(['Llegada a la Isla de Ceniza']);
  });

  it('un dato que enlaza con un registro bloqueado queda oculto', async () => {
    const { views } = await load();
    const iria = views.find((v) => v.entity.name === 'Iria Calvet')!;
    expect(iria.allFacts.map((f) => f.value)).not.toContain('El Faro Hundido');
  });

  it('el filtro «hasta el capítulo X» solo restringe y el grafo pierde nodos', async () => {
    const b = await book1();
    const secs = await db.sections.where('bookId').equals(b.id).sortBy('order');
    const { views: full } = await load();
    const { views: early } = await load((c) => restrictContext(c, b.id, secs[0].order));
    expect(full.map((v) => v.entity.name)).toContain('Maese Odran');
    expect(early.map((v) => v.entity.name)).not.toContain('Maese Odran');
    // Pedir un capítulo posterior al progreso real no desbloquea nada.
    const { views: later } = await load((c) => restrictContext(c, b.id, secs[9].order));
    expect(later.map((v) => v.entity.name).sort()).toEqual(full.map((v) => v.entity.name).sort());
  });

  it('el historial de descubrimientos no incluye nada futuro', async () => {
    const { views, idx } = await load();
    const texts = discoveryHistory(views, idx).map((i) => i.text).join(' | ');
    expect(texts).toContain('Iria Calvet');
    expect(texts).not.toMatch(/Nerea|Hermandad|Sin Sombra|tormenta|Faro Hundido/);
  });

  it('al avanzar se desbloquea y al retroceder se vuelve a ocultar (atlas incluido)', async () => {
    const b = await book1();
    const secs = await db.sections.where('bookId').equals(b.id).sortBy('order');
    await setLastCompleted(b.id, secs[8].id);
    let { atlas } = await load();
    expect(atlas.markers.map((m) => m.label)).toContain('El Faro Hundido');
    await setLastCompleted(b.id, secs[1].id);
    ({ atlas } = await load());
    expect(atlas.markers.map((m) => m.label)).not.toContain('El Faro Hundido');
    expect(atlas.markers.map((m) => m.label)).not.toContain('Isla de Ceniza');
  });
});

describe('Fase 2 · versiones, cascadas y módulos', () => {
  it('restaurar una versión crea una nueva sin borrar la historia', async () => {
    const b = await book1();
    const { views } = await load();
    const tavo = views.find((v) => v.entity.name === 'Tavo Rull')!;
    const current = tavo.facts.find((f) => f.field === 'description')!;
    const newer = await addFact({ entityId: tavo.entity.id, field: 'description', value: 'Versión nueva', bookId: b.id, supersedesId: current.id, sectionId: b.id && current.discovery.sectionId });
    const restored = await restoreFactVersion(current.id, newer, b.id, current.discovery.sectionId);
    const facts = await db.codexFacts.where('entityId').equals(tavo.entity.id).toArray();
    expect(facts.some((f) => f.id === current.id)).toBe(true);
    expect(facts.find((f) => f.id === restored)?.value).toBe(current.value);
  });

  it('eliminar un registro borra sus marcadores y los datos que lo enlazan', async () => {
    const ceniza = (await db.codexEntities.toArray()).find((e) => e.name === 'Isla de Ceniza')!;
    await deleteEntity(ceniza.id);
    expect(await db.mapMarkers.where('entityId').equals(ceniza.id).count()).toBe(0);
    expect(await db.codexFacts.where('refEntityId').equals(ceniza.id).count()).toBe(0);
  });

  it('eliminar la demo borra también mapas y marcadores', async () => {
    await removeDemo();
    expect(await db.maps.count()).toBe(0);
    expect(await db.mapMarkers.count()).toBe(0);
  });

  it('activa módulos según el género sin duplicar categorías', () => {
    const mystery = knowledgeModules(['mystery']).modules.map((m) => m.title);
    expect(mystery).toContain('Sospechosos');
    const mixed = knowledgeModules(['historical', 'mystery']).modules.flatMap((m) => m.kinds);
    expect(new Set(mixed).size).toBe(mixed.length);
  });
});
