import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crosshair, Maximize2, Minus, Network, Plus, RotateCcw, X } from 'lucide-react';
import { EmptyState, Skeleton } from '../../../components/ui';
import { CODEX_KIND_LABEL, RELATIONSHIP_LABEL } from '../../../domain/labels';
import type { ID, RelationshipType } from '../../../domain/types';
import { discoveryLabel } from '../../../domain/codexViews';
import { egoNetwork, forceLayout, type Point } from '../../../domain/graphLayout';
import { usePanZoom } from '../../../hooks/usePanZoom';
import { useCodexScope } from '../useCodex';
import { ChapterFilter } from './ChapterFilter';

const W = 1000;
const H = 680;
const HOSTILE: RelationshipType[] = ['rivalry', 'enmity'];
const DASH: Partial<Record<RelationshipType, string>> = { alliance: '10 6', mentorship: '2 6', unknown: '4 4', acquaintance: '1 5', affiliation: '8 4 2 4' };

export function GraphView({ bookId }: { bookId?: ID }) {
  const [maxOrder, setMaxOrder] = useState<number | null>(null);
  const scope = useCodexScope(bookId, maxOrder);
  const [types, setTypes] = useState<Set<RelationshipType>>(new Set());
  const [onlyCharacters, setOnlyCharacters] = useState(true);
  const [selected, setSelected] = useState<ID>();
  const [focus, setFocus] = useState<{ id: ID; depth: number }>();
  const [pinned, setPinned] = useState(new Map<string, Point>());
  const boxRef = useRef<HTMLDivElement>(null);
  const pz = usePanZoom(boxRef, { min: 0.4, max: 4 });
  const dragging = useRef<{ id: ID; moved: boolean } | null>(null);

  // Aristas únicas ya autorizadas (relación + ambos extremos visibles).
  const allEdges = useMemo(() => {
    const seen = new Set<ID>();
    const out: { id: ID; from: ID; to: ID; type: RelationshipType; description?: string; when: string }[] = [];
    for (const v of scope.views)
      for (const { rel } of v.relationships) {
        if (seen.has(rel.id) || !scope.byId.has(rel.fromId) || !scope.byId.has(rel.toId)) continue;
        seen.add(rel.id);
        out.push({ id: rel.id, from: rel.fromId, to: rel.toId, type: rel.type, description: rel.description, when: discoveryLabel(rel.discovery, scope.idx) });
      }
    return out;
  }, [scope]);

  const presentTypes = useMemo(() => Array.from(new Set(allEdges.map((e) => e.type))), [allEdges]);
  const edges = allEdges.filter((e) => types.size === 0 || types.has(e.type));

  const nodeIds = useMemo(() => {
    let ids = scope.views
      .filter((v) => (onlyCharacters ? v.entity.kind === 'character' : v.relationships.length > 0 || v.entity.kind === 'character'))
      .map((v) => v.entity.id);
    const set = new Set(ids);
    // Si una relación visible conecta con otro tipo de registro, se incluye también.
    for (const e of edges) {
      if (!onlyCharacters) {
        set.add(e.from);
        set.add(e.to);
      }
    }
    ids = Array.from(set);
    if (focus) {
      const ego = egoNetwork(focus.id, edges, focus.depth);
      ids = ids.filter((id) => ego.has(id));
    }
    return ids;
  }, [scope.views, edges, onlyCharacters, focus]);

  const nodeSet = new Set(nodeIds);
  const visibleEdges = edges.filter((e) => nodeSet.has(e.from) && nodeSet.has(e.to));
  const layoutKey = nodeIds.join(',') + '|' + visibleEdges.map((e) => e.id).join(',');
  const positions = useMemo(
    () => forceLayout(nodeIds, visibleEdges, { width: W, height: H, pinned }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layoutKey, pinned]
  );

  const sel = selected ? scope.byId.get(selected) : undefined;
  const neighbors = new Set(visibleEdges.filter((e) => e.from === selected || e.to === selected).flatMap((e) => [e.from, e.to]));

  if (!scope.ready) return <Skeleton height={420} />;

  const toSvg = (clientX: number, clientY: number) => {
    const rect = boxRef.current!.getBoundingClientRect();
    const sx = W / rect.width;
    return { x: ((clientX - rect.left - pz.t.x) / pz.t.k) * sx, y: ((clientY - rect.top - pz.t.y) / pz.t.k) * sx };
  };

  return (
    <div className="stack">
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <ChapterFilter bookId={bookId} value={maxOrder} onChange={setMaxOrder} />
        <button className="chip" aria-pressed={onlyCharacters} onClick={() => setOnlyCharacters((v) => !v)}>
          Solo personajes
        </button>
        {presentTypes.map((t) => (
          <button
            key={t}
            className="chip"
            aria-pressed={types.has(t)}
            onClick={() =>
              setTypes((cur) => {
                const next = new Set(cur);
                if (next.has(t)) next.delete(t);
                else next.add(t);
                return next;
              })
            }
          >
            {RELATIONSHIP_LABEL[t]}
          </button>
        ))}
      </div>

      {nodeIds.length === 0 ? (
        <EmptyState icon={<Network />} title="Aún no hay relaciones descubiertas">
          Añade relaciones desde la ficha de un personaje. El grafo solo muestra lo que ya conoces según tu progreso.
        </EmptyState>
      ) : (
        <div className="graph-layout">
          <div className="graph-box" ref={boxRef} {...pz.handlers} role="application" aria-label="Grafo de relaciones. Arrastra para mover, pellizca o usa la rueda para hacer zoom.">
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" className="graph-svg">
              <g transform={`translate(${(pz.t.x * W) / (boxRef.current?.clientWidth || W)} ${(pz.t.y * W) / (boxRef.current?.clientWidth || W)}) scale(${pz.t.k})`}>
                {visibleEdges.map((e) => {
                  const a = positions.get(e.from);
                  const b = positions.get(e.to);
                  if (!a || !b) return null;
                  const active = selected && (e.from === selected || e.to === selected);
                  return (
                    <g key={e.id}>
                      <line
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        className={`graph-edge ${HOSTILE.includes(e.type) ? 'hostile' : ''} ${active ? 'active' : ''} ${selected && !active ? 'dim' : ''}`}
                        strokeDasharray={DASH[e.type]}
                        strokeWidth={e.type === 'family' || e.type === 'romance' ? 3 : 2}
                      />
                      {active && (
                        <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 6} className="graph-edge-label" textAnchor="middle">
                          {RELATIONSHIP_LABEL[e.type]}
                        </text>
                      )}
                    </g>
                  );
                })}
                {nodeIds.map((id) => {
                  const p = positions.get(id);
                  const v = scope.byId.get(id);
                  if (!p || !v) return null;
                  const r = v.entity.importance === 'main' ? 36 : v.entity.importance === 'secondary' ? 29 : 24;
                  const isSel = id === selected;
                  const dim = selected && !isSel && !neighbors.has(id);
                  return (
                    <g
                      key={id}
                      data-no-pan
                      transform={`translate(${p.x} ${p.y})`}
                      className={`graph-node ${isSel ? 'selected' : ''} ${dim ? 'dim' : ''} ${v.entity.kind !== 'character' ? 'other' : ''}`}
                      tabIndex={0}
                      role="button"
                      aria-label={`${v.entity.name}, ${CODEX_KIND_LABEL[v.entity.kind]}`}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') setSelected(id);
                      }}
                      onPointerDown={(ev) => {
                        ev.stopPropagation();
                        try {
                          (ev.currentTarget as SVGGElement).setPointerCapture?.(ev.pointerId);
                        } catch {
                          /* puntero sintético */
                        }
                        dragging.current = { id, moved: false };
                      }}
                      onPointerMove={(ev) => {
                        if (dragging.current?.id !== id) return;
                        dragging.current.moved = true;
                        const q = toSvg(ev.clientX, ev.clientY);
                        setPinned((m) => new Map(m).set(id, { x: Math.min(W - 30, Math.max(30, q.x)), y: Math.min(H - 30, Math.max(30, q.y)) }));
                      }}
                      onPointerUp={() => {
                        if (dragging.current && !dragging.current.moved) setSelected((s) => (s === id ? undefined : id));
                        dragging.current = null;
                      }}
                    >
                      <circle r={r} />
                      <text className="graph-initial" dy="0.35em" textAnchor="middle" fontSize={r * 0.8}>
                        {v.entity.name.charAt(0)}
                      </text>
                      <text className="graph-label" y={r + 22} textAnchor="middle">
                        {v.entity.name}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
            <div className="canvas-controls" data-no-pan>
              <button className="icon-btn" aria-label="Acercar" onClick={pz.zoomIn}>
                <Plus size={18} />
              </button>
              <button className="icon-btn" aria-label="Alejar" onClick={pz.zoomOut}>
                <Minus size={18} />
              </button>
              <button
                className="icon-btn"
                aria-label="Restablecer vista"
                onClick={() => {
                  pz.reset();
                  setPinned(new Map());
                  setFocus(undefined);
                }}
              >
                <RotateCcw size={18} />
              </button>
            </div>
          </div>

          <aside className="card graph-panel" aria-live="polite">
            {!sel ? (
              <div className="stack small muted">
                <strong style={{ color: 'var(--c-text)' }}>Explora las relaciones</strong>
                <span>Toca un personaje para ver sus relaciones y su contexto. Arrastra los nodos para reorganizarlos.</span>
                <span className="xs faint">
                  {nodeIds.length} registros · {visibleEdges.length} relaciones · solo lo que ya has descubierto
                </span>
              </div>
            ) : (
              <div className="stack">
                <div className="row between">
                  <Link to={`/codice/${sel.entity.id}`} className="title-serif" style={{ fontSize: 'var(--text-lg)', color: 'var(--c-text)' }}>
                    {sel.entity.name}
                  </Link>
                  <button className="icon-btn" style={{ width: 32, height: 32 }} aria-label="Cerrar" onClick={() => setSelected(undefined)}>
                    <X size={16} />
                  </button>
                </div>
                <div className="row wrap">
                  <button className="btn sm" onClick={() => setFocus({ id: sel.entity.id, depth: focus?.id === sel.entity.id ? focus.depth : 1 })}>
                    <Crosshair size={14} /> Centrar
                  </button>
                  {focus?.id === sel.entity.id && (
                    <button className="btn sm" onClick={() => setFocus({ id: sel.entity.id, depth: focus.depth + 1 })}>
                      <Maximize2 size={14} /> Expandir
                    </button>
                  )}
                  {focus && (
                    <button className="btn sm ghost" onClick={() => setFocus(undefined)}>
                      Ver todo
                    </button>
                  )}
                </div>
                <div className="list">
                  {visibleEdges
                    .filter((e) => e.from === sel.entity.id || e.to === sel.entity.id)
                    .map((e) => {
                      const other = scope.byId.get(e.from === sel.entity.id ? e.to : e.from)!;
                      return (
                        <button key={e.id} className="list-item" style={{ background: 'none', border: 0, borderBottom: '1px solid var(--c-border)', textAlign: 'left', color: 'inherit' }} onClick={() => setSelected(other.entity.id)}>
                          <span className="monogram" style={{ width: 32, height: 32 }}>
                            {other.entity.name.charAt(0)}
                          </span>
                          <span className="grow">
                            <span style={{ display: 'block' }}>{other.entity.name}</span>
                            <span className="xs faint">
                              {RELATIONSHIP_LABEL[e.type]} · {e.when}
                              {e.description ? ` · ${e.description}` : ''}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
