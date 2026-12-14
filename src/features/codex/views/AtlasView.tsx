import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Eye, EyeOff, ImagePlus, Map as MapIcon, MapPin, Maximize, Minimize, Minus, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { EmptyState, Field, Skeleton } from '../../../components/ui';
import { Modal } from '../../../components/ui/Modal';
import { CODEX_KIND_LABEL, MARKER_LAYER_LABEL } from '../../../domain/labels';
import type { ID, MarkerLayer } from '../../../domain/types';
import { discoveryLabel, journeys, latestFact } from '../../../domain/codexViews';
import { useBlobUrl, useLibrary } from '../../../hooks/useData';
import { usePanZoom } from '../../../hooks/usePanZoom';
import { useAppState } from '../../../app/AppState';
import { addMarker, createMap, deleteMap, deleteMarker } from '../../../repositories/maps';
import { validateImageFile } from '../../../repositories/blobs';
import { SectionSelect } from '../shared';
import { useCodexScope } from '../useCodex';
import { ChapterFilter } from './ChapterFilter';

type Layer = MarkerLayer | 'geography' | 'routes' | 'characters';
const LAYERS: { key: Layer; label: string }[] = [
  { key: 'geography', label: 'Geografía' },
  { key: 'places', label: MARKER_LAYER_LABEL.places },
  { key: 'organizations', label: MARKER_LAYER_LABEL.organizations },
  { key: 'events', label: MARKER_LAYER_LABEL.events },
  { key: 'routes', label: 'Rutas' },
  { key: 'characters', label: 'Personajes' },
  { key: 'notes', label: MARKER_LAYER_LABEL.notes }
];

/** Mapas cuyo aviso ya aceptó el usuario en esta sesión de la app. */
const acknowledged = new Set<ID>();

function MapUploadDialog({ bookId, open, onClose, onCreated }: { bookId: ID; open: boolean; onClose: () => void; onCreated: (id: ID) => void }) {
  const { run } = useAppState();
  const [name, setName] = useState('');
  const [file, setFile] = useState<File>();
  const [sectionId, setSectionId] = useState('');
  const [mayReveal, setMayReveal] = useState(true);
  const [approximate, setApproximate] = useState(false);
  const [source, setSource] = useState('');
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (open) {
      setName('');
      setFile(undefined);
      setSectionId('');
      setMayReveal(true);
      setApproximate(false);
      setSource('');
      setError(undefined);
    }
  }, [open]);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Añadir mapa"
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={!file || !name.trim()}
            onClick={async () => {
              const id = await run(() => createMap({ name, bookId, file: file!, sectionId: sectionId || undefined, mayRevealFuture: mayReveal, approximate, source }), 'Mapa añadido');
              if (id) {
                onCreated(id);
                onClose();
              }
            }}
          >
            Guardar
          </button>
        </>
      }
    >
      <div className="stack">
        <Field label="Nombre">{(id) => <input id={id} className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mapa del Imperio Final" />}</Field>
        <div className="field">
          <span className="label">Imagen</span>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              const problem = f ? validateImageFile(f) : null;
              setError(problem ?? undefined);
              setFile(problem ? undefined : f);
            }}
          />
          {error && <span className="error-text">{error}</span>}
          <span className="hint">Usa una foto del mapa de tu libro (uso personal), un dibujo propio o un mapa con permiso. Se guarda solo en tu dispositivo.</span>
        </div>
        <SectionSelect bookId={bookId} value={sectionId} onChange={setSectionId} label="¿Desde cuándo puedes verlo?" />
        <label className="checkbox">
          <input type="checkbox" checked={mayReveal} onChange={(e) => setMayReveal(e.target.checked)} />
          El mapa muestra lugares que quizá aún no conozco (avisar antes de mostrarlo)
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={approximate} onChange={(e) => setApproximate(e.target.checked)} />
          Es una representación aproximada o no oficial
        </label>
        <Field label="Procedencia (opcional)">{(id) => <input id={id} className="input" value={source} onChange={(e) => setSource(e.target.value)} placeholder="Guardas de la edición de Nova" />}</Field>
      </div>
    </Modal>
  );
}

function MarkerDialog({ pos, bookId, mapId, onClose }: { pos?: { x: number; y: number }; bookId: ID; mapId: ID; onClose: () => void }) {
  const { run } = useAppState();
  const scope = useCodexScope(bookId);
  const lib = useLibrary();
  const [label, setLabel] = useState('');
  const [entityId, setEntityId] = useState('');
  const [layer, setLayer] = useState<MarkerLayer>('places');
  const [sectionId, setSectionId] = useState('');
  const [approximate, setApproximate] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (pos) {
      setLabel('');
      setEntityId('');
      setLayer('places');
      setApproximate(false);
      setNote('');
      setSectionId(lib.byId.get(bookId)?.progress?.lastCompletedSectionId ?? '');
    }
  }, [pos, bookId, lib.byId]);
  const candidates = scope.views.filter((v) => v.entity.kind !== 'character');
  return (
    <Modal
      open={!!pos}
      onClose={onClose}
      title="Nuevo marcador"
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={!label.trim()}
            onClick={async () => {
              const ok = await run(() => addMarker({ mapId, x: pos!.x, y: pos!.y, label, entityId: entityId || undefined, layer, note, approximate, bookId, sectionId: sectionId || undefined }), 'Marcador añadido');
              if (ok) onClose();
            }}
          >
            Guardar
          </button>
        </>
      }
    >
      <div className="stack">
        <Field label="Registro del Códice (opcional)" hint="Enlazarlo hace que el marcador siga sus reglas de spoilers y muestre su ficha.">
          {(id) => (
            <select
              id={id}
              className="select"
              value={entityId}
              onChange={(e) => {
                setEntityId(e.target.value);
                const v = scope.byId.get(e.target.value);
                if (v) {
                  setLabel(v.entity.name);
                  setLayer(v.entity.kind === 'organization' ? 'organizations' : v.entity.kind === 'event' ? 'events' : 'places');
                }
              }}
            >
              <option value="">Sin enlazar</option>
              {candidates.map((v) => (
                <option key={v.entity.id} value={v.entity.id}>
                  {v.entity.name} · {CODEX_KIND_LABEL[v.entity.kind]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Nombre">{(id) => <input id={id} className="input" value={label} onChange={(e) => setLabel(e.target.value)} />}</Field>
        <Field label="Capa">
          {(id) => (
            <select id={id} className="select" value={layer} onChange={(e) => setLayer(e.target.value as MarkerLayer)}>
              {Object.entries(MARKER_LAYER_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          )}
        </Field>
        <SectionSelect bookId={bookId} value={sectionId} onChange={setSectionId} />
        <label className="checkbox">
          <input type="checkbox" checked={approximate} onChange={(e) => setApproximate(e.target.checked)} /> Ubicación aproximada (deducida, no oficial)
        </label>
        <Field label="Nota (opcional)">{(id) => <textarea id={id} className="textarea" style={{ minHeight: 70 }} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      </div>
    </Modal>
  );
}

export function AtlasView({ bookId }: { bookId: ID }) {
  const [maxOrder, setMaxOrder] = useState<number | null>(null);
  const scope = useCodexScope(bookId, maxOrder);
  const { confirm, run } = useAppState();
  const [mapId, setMapId] = useState<ID>();
  const [layers, setLayers] = useState<Set<Layer>>(new Set(LAYERS.map((l) => l.key)));
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [newPos, setNewPos] = useState<{ x: number; y: number }>();
  const [selected, setSelected] = useState<ID>();
  const [full, setFull] = useState(false);
  const [, force] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const pz = usePanZoom(boxRef, { min: 1, max: 8 });

  const map = scope.maps.find((m) => m.id === mapId) ?? scope.maps[0];
  const imageUrl = useBlobUrl(map?.imageBlobId);
  const markers = useMemo(() => scope.markers.filter((m) => m.mapId === map?.id), [scope.markers, map?.id]);
  const routes = useMemo(() => journeys(scope.views, markers, scope.idx), [scope.views, markers, scope.idx]);
  const charactersAt = useMemo(() => {
    const byMarker = new Map<ID, { id: ID; name: string }[]>();
    const markerByEntity = new Map(markers.filter((m) => m.entityId).map((m) => [m.entityId!, m]));
    for (const v of scope.views) {
      if (v.entity.kind !== 'character') continue;
      const loc = latestFact(v, 'located-at', scope.idx);
      const mk = loc?.refEntityId ? markerByEntity.get(loc.refEntityId) : undefined;
      if (mk) byMarker.set(mk.id, [...(byMarker.get(mk.id) ?? []), { id: v.entity.id, name: v.entity.name }]);
    }
    return byMarker;
  }, [scope.views, markers, scope.idx]);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);

  if (!scope.ready) return <Skeleton height={420} />;

  const showImage = !!map && (!map.mayRevealFuture || acknowledged.has(map.id));
  const toggle = (l: Layer) =>
    setLayers((cur) => {
      const next = new Set(cur);
      if (next.has(l)) next.delete(l);
      else next.add(l);
      return next;
    });
  const sel = markers.find((m) => m.id === selected);
  const selEntity = sel?.entityId ? scope.byId.get(sel.entityId) : undefined;
  const aspect = map?.width && map?.height ? `${map.width} / ${map.height}` : '16 / 10';

  return (
    <div className="stack">
      <div className="toolbar" style={{ marginBottom: 0 }}>
        {scope.maps.length > 1 && (
          <select className="select" style={{ width: 'auto', minHeight: 40, borderRadius: 999 }} aria-label="Mapa" value={map?.id} onChange={(e) => setMapId(e.target.value)}>
            {scope.maps.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        )}
        <ChapterFilter bookId={bookId} value={maxOrder} onChange={setMaxOrder} />
        <span className="grow" />
        {map && (
          <button className="btn sm" aria-pressed={editing} onClick={() => setEditing((e) => !e)}>
            <MapPin size={14} /> {editing ? 'Toca el mapa para colocar' : 'Añadir marcador'}
          </button>
        )}
        <button className="btn sm" onClick={() => setUploadOpen(true)}>
          <ImagePlus size={14} /> Añadir mapa
        </button>
      </div>

      {!map ? (
        <EmptyState icon={<MapIcon />} title="Sin mapas para este libro" action={<button className="btn primary" onClick={() => setUploadOpen(true)}>Añadir mapa</button>}>
          Sube el mapa de tu libro o un dibujo propio. Los marcadores, rutas y personajes aparecerán según tu progreso de lectura.
        </EmptyState>
      ) : (
        <>
          <div className="chips" role="group" aria-label="Capas del mapa">
            {LAYERS.map((l) => (
              <button key={l.key} className="chip" aria-pressed={layers.has(l.key)} onClick={() => toggle(l.key)}>
                {layers.has(l.key) ? <Eye size={13} /> : <EyeOff size={13} />} {l.label}
              </button>
            ))}
          </div>

          <div className={`atlas ${full ? 'fullscreen' : ''}`}>
            <div
              className={`atlas-box ${editing ? 'editing' : ''}`}
              ref={boxRef}
              {...pz.handlers}
              style={{ aspectRatio: full ? undefined : aspect }}
              role="application"
              aria-label={`Mapa ${map.name}. Arrastra para moverte, pellizca o usa la rueda para hacer zoom.`}
              onClick={(e) => {
                if (!editing || pz.wasDrag() || (e.target as HTMLElement).closest('[data-no-pan]')) return;
                const rect = layerRef.current!.getBoundingClientRect();
                const x = (e.clientX - rect.left) / rect.width;
                const y = (e.clientY - rect.top) / rect.height;
                if (x >= 0 && x <= 1 && y >= 0 && y <= 1) {
                  setNewPos({ x, y });
                  setEditing(false);
                }
              }}
            >
              <div className="atlas-layer" ref={layerRef} style={{ transform: `translate(${pz.t.x}px, ${pz.t.y}px) scale(${pz.t.k})`, aspectRatio: aspect }}>
                {showImage && layers.has('geography') && imageUrl ? (
                  <img src={imageUrl} alt={`Mapa: ${map.name}`} draggable={false} onLoad={() => force((n) => n + 1)} />
                ) : (
                  <div className="atlas-blank" aria-hidden />
                )}
                {layers.has('routes') && (
                  <svg className="atlas-routes" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
                    {routes
                      .filter((r) => r.points.length > 1)
                      .map((r) => (
                        <polyline key={r.entity.id} points={r.points.map((p) => `${p.x},${p.y}`).join(' ')} vectorEffect="non-scaling-stroke" />
                      ))}
                  </svg>
                )}
                {markers
                  .filter((m) => layers.has(m.layer))
                  .map((m) => (
                    <button
                      key={m.id}
                      data-no-pan
                      className={`atlas-marker ${m.layer} ${m.approximate ? 'approx' : ''} ${selected === m.id ? 'selected' : ''}`}
                      style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, transform: `translate(-50%, -100%) scale(${1 / pz.t.k})` }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected((s) => (s === m.id ? undefined : m.id));
                      }}
                      aria-label={`${m.label}${m.approximate ? ' (ubicación aproximada)' : ''}`}
                    >
                      <MapPin size={22} />
                      <span>
                        {m.approximate ? '≈ ' : ''}
                        {m.label}
                      </span>
                      {layers.has('characters') && charactersAt.get(m.id) && (
                        <span className="atlas-people">
                          {charactersAt.get(m.id)!.map((c) => (
                            <i key={c.id} title={c.name}>
                              {c.name.charAt(0)}
                            </i>
                          ))}
                        </span>
                      )}
                    </button>
                  ))}
              </div>

              {map.mayRevealFuture && !acknowledged.has(map.id) && (
                <div className="atlas-warning" data-no-pan>
                  <AlertTriangle size={28} />
                  <strong>Este mapa puede revelar lugares que aún no conoces</strong>
                  <span className="small muted">Los marcadores siguen tu progreso, pero la imagen original puede mostrar nombres de capítulos futuros.</span>
                  <div className="row wrap" style={{ justifyContent: 'center' }}>
                    <button
                      className="btn primary"
                      onClick={() => {
                        acknowledged.add(map.id);
                        force((n) => n + 1);
                      }}
                    >
                      Mostrar el mapa
                    </button>
                    <span className="small faint">o usa solo los marcadores (abajo)</span>
                  </div>
                </div>
              )}

              <div className="canvas-controls" data-no-pan>
                <button className="icon-btn" aria-label="Acercar" onClick={pz.zoomIn}>
                  <Plus size={18} />
                </button>
                <button className="icon-btn" aria-label="Alejar" onClick={pz.zoomOut}>
                  <Minus size={18} />
                </button>
                <button className="icon-btn" aria-label="Restablecer" onClick={pz.reset}>
                  <RotateCcw size={18} />
                </button>
                <button className="icon-btn" aria-label={full ? 'Salir de pantalla completa' : 'Pantalla completa'} onClick={() => setFull((f) => !f)}>
                  {full ? <Minimize size={18} /> : <Maximize size={18} />}
                </button>
              </div>
            </div>
          </div>

          <div className="row wrap xs faint" style={{ gap: 12 }}>
            <span>{map.name}</span>
            {map.approximate && <span className="badge">Representación aproximada</span>}
            {map.source && <span>Fuente: {map.source}</span>}
            <span>{markers.length} marcadores visibles</span>
            <button
              className="btn sm danger"
              style={{ marginLeft: 'auto' }}
              onClick={async () => {
                if (await confirm({ title: 'Eliminar mapa', message: `Se eliminarán «${map.name}» y todos sus marcadores.`, confirmLabel: 'Eliminar', danger: true }))
                  await run(() => deleteMap(map.id), 'Mapa eliminado');
              }}
            >
              <Trash2 size={14} /> Eliminar mapa
            </button>
          </div>

          {sel && (
            <section className="card tight stack" aria-live="polite">
              <div className="row between">
                <strong>
                  {sel.approximate && '≈ '}
                  {sel.label}
                </strong>
                <button className="icon-btn" style={{ width: 32, height: 32 }} aria-label="Cerrar" onClick={() => setSelected(undefined)}>
                  <X size={16} />
                </button>
              </div>
              <span className="xs faint">
                {MARKER_LAYER_LABEL[sel.layer]} · descubierto en {discoveryLabel(sel.discovery, scope.idx)}
                {sel.approximate && ' · ubicación aproximada'}
              </span>
              {sel.note && <p className="small">{sel.note}</p>}
              {selEntity && (
                <p className="small muted">
                  {selEntity.facts.find((f) => f.field === 'description')?.value} <Link to={`/codice/${selEntity.entity.id}`}>Ver ficha ›</Link>
                </p>
              )}
              {charactersAt.get(sel.id) && <p className="xs">Aquí está: {charactersAt.get(sel.id)!.map((c) => c.name).join(', ')}</p>}
              <button
                className="btn sm danger"
                style={{ alignSelf: 'flex-start' }}
                onClick={async () => {
                  await run(() => deleteMarker(sel.id), 'Marcador eliminado');
                  setSelected(undefined);
                }}
              >
                <Trash2 size={14} /> Eliminar marcador
              </button>
            </section>
          )}

          {routes.some((r) => r.points.length > 1) && layers.has('routes') && (
            <p className="xs faint">Rutas: {routes.filter((r) => r.points.length > 1).map((r) => `${r.entity.name} (${r.points.map((p) => p.label).join(' → ')})`).join(' · ')}</p>
          )}
        </>
      )}

      <MapUploadDialog bookId={bookId} open={uploadOpen} onClose={() => setUploadOpen(false)} onCreated={setMapId} />
      {map && <MarkerDialog pos={newPos} bookId={bookId} mapId={map.id} onClose={() => setNewPos(undefined)} />}
    </div>
  );
}
