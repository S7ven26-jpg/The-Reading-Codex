/**
 * Lógica pura de las vistas del Living Codex (Fase 2).
 * Todas las funciones reciben datos YA autorizados (salida de authorizedCodex) o
 * aplican el motor anti-spoilers (isAllowed) explícitamente. Nada de esto vive en
 * componentes visuales.
 */
import { isAllowed } from './spoilers/authorize';
import type { SpoilerContext } from './spoilers/context';
import type {
  CodexEntity,
  CodexFact,
  CodexKind,
  CodexMap,
  DiscoveryRef,
  GenreKey,
  ID,
  MapMarker
} from './types';
import type { AuthorizedEntityView } from '../repositories/codex';

/* ───────────── Ámbito ───────────── */

/** Un registro pertenece al ámbito de un libro si es de ese libro o de su mismo universo. */
export function inBookScope(e: { bookId?: ID; universeId?: ID }, book: { id: ID; universeId?: ID }): boolean {
  return e.bookId === book.id || (!!book.universeId && e.universeId === book.universeId);
}

/**
 * Contexto «como si solo hubieras leído hasta la sección X» de un libro.
 * Solo puede RESTRINGIR (nunca desbloquea más de lo que ya permite tu progreso).
 */
export function restrictContext(ctx: SpoilerContext, bookId: ID, maxOrder: number | null): SpoilerContext {
  const book = ctx.books.get(bookId);
  if (!book || maxOrder === null) return ctx;
  const effective =
    book.status === 'completed' || (ctx.mode === 'reread' && book.everCompleted) || (ctx.mode === 'free' && ctx.freeConfirmed)
      ? maxOrder
      : Math.min(book.lastCompletedOrder ?? -1, maxOrder);
  const books = new Map(ctx.books);
  books.set(bookId, { status: 'reading', everCompleted: false, lastCompletedOrder: effective < 0 ? null : effective, currentOrder: null });
  // Fuera del modo libre/relectura para que el filtro sea estricto.
  return { ...ctx, mode: 'strict', freeConfirmed: false, books };
}

/* ───────────── Orden de descubrimiento ───────────── */

export interface DiscoveryIndex {
  sections: Map<ID, { order: number; label: string; bookId: ID }>;
  /** Posición de cada libro (orden de saga, luego título). */
  bookRank: Map<ID, number>;
}

export function discoveryKey(ref: DiscoveryRef, idx: DiscoveryIndex): [number, number, number] {
  const rank = ref.bookId ? idx.bookRank.get(ref.bookId) ?? 9999 : 9999;
  const section = ref.sectionId ? idx.sections.get(ref.sectionId)?.order ?? 9999 : -1;
  return [rank, section, ref.revealOrder ?? 0];
}

export function compareDiscovery(a: DiscoveryRef, b: DiscoveryRef, idx: DiscoveryIndex): number {
  const ka = discoveryKey(a, idx);
  const kb = discoveryKey(b, idx);
  return ka[0] - kb[0] || ka[1] - kb[1] || ka[2] - kb[2];
}

export function discoveryLabel(ref: DiscoveryRef, idx: DiscoveryIndex): string {
  if (!ref.sectionId) return 'Inicio del libro';
  return idx.sections.get(ref.sectionId)?.label ?? '—';
}

/** Dato vigente más reciente (por orden de descubrimiento) de un campo. */
export function latestFact(view: AuthorizedEntityView, field: string, idx: DiscoveryIndex): CodexFact | undefined {
  return view.facts.filter((f) => f.field === field).sort((a, b) => compareDiscovery(a.discovery, b.discovery, idx)).at(-1);
}

/* ───────────── Atlas ───────────── */

export function authorizedAtlas(
  maps: CodexMap[],
  markers: MapMarker[],
  allowedEntityIds: ReadonlySet<ID>,
  ctx: SpoilerContext
): { maps: CodexMap[]; markers: MapMarker[] } {
  const visibleMaps = maps.filter((m) => isAllowed(m.discovery, ctx));
  const mapIds = new Set(visibleMaps.map((m) => m.id));
  return {
    maps: visibleMaps,
    markers: markers.filter(
      (mk) => mapIds.has(mk.mapId) && isAllowed(mk.discovery, ctx) && (!mk.entityId || allowedEntityIds.has(mk.entityId))
    )
  };
}

export interface Journey {
  entity: CodexEntity;
  points: { x: number; y: number; markerId: ID; label: string }[];
}

/**
 * Viajes de personajes: secuencia de sus datos «Está en» (ya autorizados) ordenados por
 * descubrimiento, proyectada sobre los marcadores visibles de un mapa.
 */
export function journeys(views: AuthorizedEntityView[], markers: MapMarker[], idx: DiscoveryIndex): Journey[] {
  const markerByEntity = new Map<ID, MapMarker>();
  for (const m of markers) if (m.entityId && !markerByEntity.has(m.entityId)) markerByEntity.set(m.entityId, m);
  const out: Journey[] = [];
  for (const v of views) {
    if (v.entity.kind !== 'character') continue;
    const stops = v.allFacts
      .filter((f) => f.field === 'located-at' && f.refEntityId && markerByEntity.has(f.refEntityId))
      .sort((a, b) => compareDiscovery(a.discovery, b.discovery, idx))
      .map((f) => markerByEntity.get(f.refEntityId!)!);
    const points = stops
      .filter((m, i) => i === 0 || m.id !== stops[i - 1].id)
      .map((m) => ({ x: m.x, y: m.y, markerId: m.id, label: m.label }));
    if (points.length) out.push({ entity: v.entity, points });
  }
  return out;
}

/* ───────────── Cronología ───────────── */

export interface TimelineEntry {
  view: AuthorizedEntityView;
  discovery: DiscoveryRef;
  chronoOrder?: number;
  chronoLabel?: string;
  approximate: boolean;
  /** Registros enlazados (participantes, lugares) ya autorizados. */
  linkedIds: ID[];
}

export function buildTimeline(
  views: AuthorizedEntityView[],
  mode: 'discovery' | 'chronological',
  idx: DiscoveryIndex,
  filterEntityId?: ID
): TimelineEntry[] {
  const entries: TimelineEntry[] = views
    .filter((v) => v.entity.kind === 'event')
    .map((v) => ({
      view: v,
      discovery: v.entity.discovery,
      chronoOrder: v.entity.chrono?.order,
      chronoLabel: v.entity.chrono?.label,
      approximate: !!v.entity.chrono?.approximate,
      linkedIds: v.facts.map((f) => f.refEntityId).filter(Boolean) as ID[]
    }));
  // También cuentan como vínculo los datos de OTROS registros que apuntan al evento.
  const incoming = new Map<ID, ID[]>();
  for (const v of views)
    for (const f of v.facts)
      if (f.refEntityId) {
        if (!incoming.has(f.refEntityId)) incoming.set(f.refEntityId, []);
        incoming.get(f.refEntityId)!.push(v.entity.id);
      }
  for (const e of entries) e.linkedIds = Array.from(new Set([...e.linkedIds, ...(incoming.get(e.view.entity.id) ?? [])]));

  const filtered = filterEntityId ? entries.filter((e) => e.linkedIds.includes(filterEntityId)) : entries;
  return filtered.sort((a, b) => {
    if (mode === 'chronological') {
      const ao = a.chronoOrder ?? Number.POSITIVE_INFINITY;
      const bo = b.chronoOrder ?? Number.POSITIVE_INFINITY;
      if (ao !== bo) return ao - bo;
    }
    return compareDiscovery(a.discovery, b.discovery, idx);
  });
}

/* ───────────── Historial de descubrimientos ───────────── */

export interface DiscoveryItem {
  key: string;
  discovery: DiscoveryRef;
  entity: CodexEntity;
  kind: 'entity' | 'fact' | 'relationship';
  field?: string;
  text: string;
  supersedes?: boolean;
}

export function discoveryHistory(views: AuthorizedEntityView[], idx: DiscoveryIndex): DiscoveryItem[] {
  const names = new Map(views.map((v) => [v.entity.id, v.entity.name]));
  const items: DiscoveryItem[] = [];
  const seenRel = new Set<ID>();
  for (const v of views) {
    items.push({ key: `e-${v.entity.id}`, discovery: v.entity.discovery, entity: v.entity, kind: 'entity', text: v.entity.name });
    for (const f of v.allFacts) {
      const value = f.refEntityId ? names.get(f.refEntityId) ?? f.value : f.value;
      items.push({ key: `f-${f.id}`, discovery: f.discovery, entity: v.entity, kind: 'fact', field: f.field, text: value, supersedes: !!f.supersedesId });
    }
    for (const { rel, other } of v.relationships) {
      if (seenRel.has(rel.id)) continue;
      seenRel.add(rel.id);
      items.push({ key: `r-${rel.id}`, discovery: rel.discovery, entity: v.entity, kind: 'relationship', field: rel.type, text: other.name });
    }
  }
  return items.sort((a, b) => compareDiscovery(b.discovery, a.discovery, idx));
}

/* ───────────── Módulos por género ───────────── */

export interface KnowledgeModule {
  title: string;
  kinds: CodexKind[];
}

const PROFILES: Record<string, KnowledgeModule[]> = {
  fantasy: [
    { title: 'Sistemas de magia', kinds: ['magic-system', 'ability'] },
    { title: 'Criaturas', kinds: ['creature'] },
    { title: 'Artefactos', kinds: ['artifact', 'object'] },
    { title: 'Culturas y religiones', kinds: ['culture', 'religion', 'family'] },
    { title: 'Historia del mundo', kinds: ['event', 'mystery'] },
    { title: 'Terminología', kinds: ['term', 'concept'] }
  ],
  'science-fiction': [
    { title: 'Tecnologías', kinds: ['technology'] },
    { title: 'Civilizaciones', kinds: ['civilization', 'culture'] },
    { title: 'Planetas', kinds: ['planet', 'location'] },
    { title: 'Especies', kinds: ['species', 'creature'] },
    { title: 'Organizaciones', kinds: ['organization'] },
    { title: 'Conceptos científicos', kinds: ['concept', 'term'] }
  ],
  mystery: [
    { title: 'Pistas', kinds: ['clue'] },
    { title: 'Sospechosos', kinds: ['suspect'] },
    { title: 'Evidencias', kinds: ['evidence'] },
    { title: 'Coartadas', kinds: ['alibi'] },
    { title: 'Hipótesis', kinds: ['hypothesis'] },
    { title: 'Preguntas pendientes', kinds: ['mystery'] }
  ],
  historical: [
    { title: 'Acontecimientos', kinds: ['event'] },
    { title: 'Contexto político y social', kinds: ['context', 'organization'] },
    { title: 'Geografía', kinds: ['location'] },
    { title: 'Culturas', kinds: ['culture', 'religion'] },
    { title: 'Conceptos', kinds: ['concept', 'term'] }
  ],
  nonfiction: [
    { title: 'Ideas principales', kinds: ['idea'] },
    { title: 'Conceptos y definiciones', kinds: ['concept', 'definition', 'term'] },
    { title: 'Modelos', kinds: ['model'] },
    { title: 'Ejemplos', kinds: ['example'] },
    { title: 'Aplicaciones prácticas', kinds: ['application'] },
    { title: 'Lecciones aprendidas', kinds: ['lesson'] }
  ]
};

const GENRE_TO_PROFILE: Record<GenreKey, string> = {
  'epic-fantasy': 'fantasy',
  fantasy: 'fantasy',
  'science-fiction': 'science-fiction',
  mystery: 'mystery',
  historical: 'historical',
  'self-help': 'nonfiction',
  science: 'nonfiction',
  nonfiction: 'nonfiction',
  other: 'fantasy'
};

/** Módulos de conocimiento activos según los géneros del libro (sin duplicar categorías). */
export function knowledgeModules(genres: GenreKey[]): { profile: string; modules: KnowledgeModule[] } {
  const profiles = Array.from(new Set((genres.length ? genres : ['other' as GenreKey]).map((g) => GENRE_TO_PROFILE[g])));
  const used = new Set<CodexKind>();
  const modules: KnowledgeModule[] = [];
  for (const p of profiles)
    for (const m of PROFILES[p]) {
      const kinds = m.kinds.filter((k) => !used.has(k));
      kinds.forEach((k) => used.add(k));
      if (kinds.length) modules.push({ title: m.title, kinds });
    }
  return { profile: profiles.join('+'), modules };
}

/** Categorías que se ofrecen primero al crear registros en un libro de ese género. */
export function suggestedKinds(genres: GenreKey[]): CodexKind[] {
  const base: CodexKind[] = ['character', 'location', 'organization', 'event'];
  return Array.from(new Set([...base, ...knowledgeModules(genres).modules.flatMap((m) => m.kinds)]));
}
