import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { authorizedCodex, type AuthorizedEntityView } from '../../repositories/codex';
import { authorizedAtlas, inBookScope, restrictContext, type DiscoveryIndex } from '../../domain/codexViews';
import type { SpoilerContext } from '../../domain/spoilers/context';
import type { CodexMap, ID, MapMarker } from '../../domain/types';
import { useLibrary, usePrefs, useSpoilerContext } from '../../hooks/useData';

export interface CodexScope {
  ready: boolean;
  ctx?: SpoilerContext;
  /** Registros autorizados dentro del ámbito (libro + su universo, o todo). */
  views: AuthorizedEntityView[];
  byId: Map<ID, AuthorizedEntityView>;
  idx: DiscoveryIndex;
  maps: CodexMap[];
  markers: MapMarker[];
}

/**
 * Datos del Living Codex ya filtrados por el motor anti-spoilers y, opcionalmente,
 * restringidos a «lo que sabía hasta la sección X» de un libro.
 */
export function useCodexScope(bookId?: ID, maxOrder: number | null = null): CodexScope {
  const baseCtx = useSpoilerContext();
  const lib = useLibrary();
  const prefs = usePrefs();
  const raw = useLiveQuery(
    async () => ({
      entities: await db.codexEntities.toArray(),
      facts: await db.codexFacts.toArray(),
      relationships: await db.relationships.toArray(),
      maps: await db.maps.toArray(),
      markers: await db.mapMarkers.toArray()
    }),
    []
  );

  return useMemo(() => {
    const idx: DiscoveryIndex = { sections: new Map(), bookRank: new Map() };
    for (const v of lib.views) for (const s of v.sections) idx.sections.set(s.id, { order: s.order, label: s.label, bookId: s.bookId });
    const ranked = [...lib.views].sort(
      (a, b) => (a.series?.name ?? '').localeCompare(b.series?.name ?? '') || (a.book.seriesOrder ?? 999) - (b.book.seriesOrder ?? 999) || a.book.title.localeCompare(b.book.title)
    );
    ranked.forEach((v, i) => idx.bookRank.set(v.book.id, i));

    if (!raw || !baseCtx || lib.loading) return { ready: false, views: [], byId: new Map(), idx, maps: [], markers: [] };
    const ctx = bookId ? restrictContext(baseCtx, bookId, maxOrder) : baseCtx;
    const book = bookId ? lib.byId.get(bookId)?.book : undefined;
    const all = authorizedCodex(raw, ctx);
    const views = all.filter((v) => (book ? inBookScope(v.entity, book) : prefs.showDemo || !v.entity.isDemo));
    const allowed = new Set(all.map((v) => v.entity.id));
    const atlas = authorizedAtlas(raw.maps, raw.markers, allowed, ctx);
    const maps = atlas.maps.filter((m) => (book ? inBookScope(m, book) : prefs.showDemo || !m.isDemo));
    return { ready: true, ctx, views, byId: new Map(all.map((v) => [v.entity.id, v])), idx, maps, markers: atlas.markers };
  }, [raw, baseCtx, lib, bookId, maxOrder, prefs.showDemo]);
}
