import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { History, ImagePlus, Lock, MapPin, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { db } from '../../db/db';
import { TopBar } from '../../components/layout/AppShell';
import { DemoBadge, EmptyState, Field, Skeleton } from '../../components/ui';
import { Modal } from '../../components/ui/Modal';
import { CODEX_KIND_LABEL, FACT_FIELD_LABEL, IMPORTANCE_LABEL, LINK_FIELD_LABEL, RELATIONSHIP_LABEL } from '../../domain/labels';
import type { CodexFact, Importance, RelationshipType } from '../../domain/types';
import { compareDiscovery, discoveryLabel } from '../../domain/codexViews';
import { useLibrary } from '../../hooks/useData';
import { useAppState } from '../../app/AppState';
import { addFact, addRelationship, deleteEntity, deleteFact, restoreFactVersion, setPortrait, updateEntityMeta } from '../../repositories/codex';
import { validateImageFile } from '../../repositories/blobs';
import { SectionSelect, SpoilerShield } from './shared';
import { useCodexScope } from './useCodex';
import { Portrait } from './views/CharactersView';

const PROVENANCE: Record<string, string> = { user: 'Tú', 'ai-proposal': 'Propuesta IA aprobada', import: 'Importado', demo: 'Demo' };
const LINK_FIELDS = Object.keys(LINK_FIELD_LABEL);
const TEXT_FIELDS = ['description', 'alias', 'appearance', 'personality', 'origin', 'occupation', 'affiliation', 'ability', 'motivation', 'note'];

export default function EntityPage() {
  const { entityId = '' } = useParams();
  const navigate = useNavigate();
  const scope = useCodexScope();
  const lib = useLibrary();
  const { run, confirm } = useAppState();
  const markers = useLiveQuery(() => db.mapMarkers.where('entityId').equals(entityId).toArray(), [entityId]);
  const [factOpen, setFactOpen] = useState(false);
  const [relOpen, setRelOpen] = useState(false);
  const [field, setField] = useState('description');
  const [value, setValue] = useState('');
  const [refId, setRefId] = useState('');
  const [replaces, setReplaces] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [otherId, setOtherId] = useState('');
  const [relType, setRelType] = useState<RelationshipType>('acquaintance');
  const [relDesc, setRelDesc] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const view = scope.byId.get(entityId);

  const incoming = useMemo(
    () =>
      scope.views.flatMap((v) => v.facts.filter((f) => f.refEntityId === entityId).map((f) => ({ from: v, fact: f }))),
    [scope.views, entityId]
  );

  if (!scope.ready) return <Skeleton height={300} />;
  if (!view)
    // Mensaje genérico: no confirma si el registro existe ni revela su nombre.
    return (
      <div>
        <TopBar title="Living Codex" back="/codice" />
        <EmptyState icon={<Lock />} title="Registro no disponible" action={<Link className="btn" to="/codice">Volver al códice</Link>}>
          No existe o todavía no lo has descubierto según tu progreso de lectura.
        </EmptyState>
      </div>
    );

  const e = view.entity;
  const bookId = e.bookId ?? '';
  const book = lib.byId.get(bookId);
  const supersededIds = new Set(view.allFacts.map((f) => f.supersedesId).filter(Boolean));
  const current = view.facts;
  const grouped = new Map<string, CodexFact[]>();
  for (const f of [...current].sort((a, b) => compareDiscovery(a.discovery, b.discovery, scope.idx))) {
    if (!grouped.has(f.field)) grouped.set(f.field, []);
    grouped.get(f.field)!.push(f);
  }
  const previous = (f: CodexFact) => view.allFacts.find((x) => x.id === f.supersedesId);
  const evolution = [...view.allFacts].sort((a, b) => compareDiscovery(a.discovery, b.discovery, scope.idx));
  const others = scope.views.filter((v) => v.entity.id !== e.id && (e.universeId ? v.entity.universeId === e.universeId : v.entity.bookId === e.bookId));
  const isLink = LINK_FIELDS.includes(field);
  const refName = (f: CodexFact) => (f.refEntityId ? scope.byId.get(f.refEntityId)?.entity.name ?? f.value : f.value);

  const openFact = (preset?: { field: string; replaces?: string }) => {
    setField(preset?.field ?? 'description');
    setValue('');
    setRefId('');
    setReplaces(preset?.replaces ?? '');
    setSectionId(book?.progress?.lastCompletedSectionId ?? '');
    setFactOpen(true);
  };

  return (
    <div>
      <TopBar title={e.name} back="/codice" />
      <section className="card stack lg">
        <div className="entity-head">
          <div className="entity-portrait">
            <Portrait view={view} size={112} />
            {e.portraitBlobId && e.portraitIsInterpretation !== false && <span className="art-tag">Interpretación artística</span>}
          </div>
          <div className="stack grow" style={{ gap: 6 }}>
            <div className="row wrap" style={{ gap: 6 }}>
              <span className="badge">{CODEX_KIND_LABEL[e.kind]}</span>
              {e.isDemo && <DemoBadge />}
              <SpoilerShield compact />
            </div>
            {renaming ? (
              <form
                className="row"
                onSubmit={async (ev) => {
                  ev.preventDefault();
                  await run(() => updateEntityMeta(e.id, { name }));
                  setRenaming(false);
                }}
              >
                <input className="input" value={name} onChange={(ev) => setName(ev.target.value)} aria-label="Nombre" autoFocus />
                <button className="btn sm primary">Guardar</button>
              </form>
            ) : (
              <h2 className="title-serif" style={{ fontSize: 'var(--text-3xl)', letterSpacing: '-0.03em' }}>
                {e.name}{' '}
                <button className="icon-btn" style={{ width: 32, height: 32, verticalAlign: 'middle' }} aria-label="Renombrar" onClick={() => { setName(e.name); setRenaming(true); }}>
                  <Pencil size={15} />
                </button>
              </h2>
            )}
            <span className="small muted">
              Primera aparición: {book?.book.title ?? '—'} · {discoveryLabel(e.discovery, scope.idx)}
            </span>
            <div className="row wrap">
              <select
                className="select"
                style={{ width: 'auto', minHeight: 36, borderRadius: 999, fontSize: 14 }}
                aria-label="Importancia narrativa"
                value={e.importance ?? ''}
                onChange={(ev) => run(() => updateEntityMeta(e.id, { importance: (ev.target.value || undefined) as Importance | undefined }))}
              >
                <option value="">Importancia sin definir</option>
                {Object.entries(IMPORTANCE_LABEL).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
              <button className="btn sm" onClick={() => fileRef.current?.click()}>
                <ImagePlus size={14} /> {e.portraitBlobId ? 'Cambiar imagen' : 'Añadir imagen'}
              </button>
              {e.portraitBlobId && (
                <button className="btn sm ghost" onClick={() => run(() => setPortrait(e.id, null), 'Imagen eliminada')}>
                  Quitar
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={async (ev) => {
                  const f = ev.target.files?.[0];
                  ev.target.value = '';
                  if (!f) return;
                  const problem = validateImageFile(f);
                  if (problem) return run(async () => Promise.reject(new Error(problem)));
                  const official = await confirm({
                    title: 'Tipo de imagen',
                    message: '¿Es una ilustración oficial del libro? Si es un dibujo propio, generado por IA o de fans, se marcará como «Interpretación artística».',
                    confirmLabel: 'Es oficial'
                  });
                  await run(() => setPortrait(e.id, f, !official), 'Imagen guardada');
                }}
              />
              {markers && markers.length > 0 && bookId && (
                <Link className="btn sm ghost" to={`/libro/${markers[0] ? bookId : ''}/atlas`}>
                  <MapPin size={14} /> Ver en el atlas
                </Link>
              )}
            </div>
          </div>
        </div>

        {e.kind === 'event' && (
          <div className="card flat tight stack">
            <span className="small" style={{ fontWeight: 600 }}>
              Fecha en la cronología interna
            </span>
            <form
              className="row wrap"
              onSubmit={async (ev) => {
                ev.preventDefault();
                const fd = new FormData(ev.currentTarget);
                const orderRaw = String(fd.get('order') ?? '').trim();
                await run(
                  () =>
                    updateEntityMeta(e.id, {
                      chrono: { label: String(fd.get('label') ?? '').trim() || undefined, order: orderRaw === '' ? undefined : Number(orderRaw), approximate: fd.get('approx') === 'on' }
                    }),
                  'Cronología actualizada'
                );
              }}
            >
              <input name="label" className="input" style={{ flex: '2 1 180px' }} defaultValue={e.chrono?.label} placeholder="Año 1023, Hace mil años…" aria-label="Texto de la fecha" />
              <input name="order" className="input" style={{ flex: '1 1 100px' }} inputMode="numeric" defaultValue={e.chrono?.order} placeholder="Orden (nº)" aria-label="Número para ordenar" />
              <label className="checkbox small">
                <input name="approx" type="checkbox" defaultChecked={e.chrono?.approximate} /> Aproximada
              </label>
              <button className="btn sm">Guardar</button>
            </form>
            <span className="xs faint">El número ordena la cronología interna (puede ser un año o un índice relativo; negativo = antes).</span>
          </div>
        )}

        <div className="stack">
          <div className="row between">
            <h3 className="section-title">Datos conocidos</h3>
            <button className="btn sm" onClick={() => openFact()} disabled={!book}>
              <Plus size={14} /> Añadir dato
            </button>
          </div>
          {current.length === 0 ? (
            <p className="small muted">Sin datos todavía.</p>
          ) : (
            <dl className="kv" style={{ gap: 'var(--space-3) var(--space-5)' }}>
              {Array.from(grouped).map(([f, facts]) => (
                <div key={f} style={{ display: 'contents' }}>
                  <dt>{FACT_FIELD_LABEL[f] ?? f}</dt>
                  <dd className="stack" style={{ gap: 6 }}>
                    {facts.map((fact) => {
                      const prev = previous(fact);
                      return (
                        <span key={fact.id} className="fact-row">
                          {fact.refEntityId ? (
                            <Link to={`/codice/${fact.refEntityId}`}>{refName(fact)}</Link>
                          ) : (
                            <span className="editorial" style={{ fontSize: 'inherit' }}>
                              {fact.value}
                            </span>
                          )}{' '}
                          <span className="xs faint">
                            ({discoveryLabel(fact.discovery, scope.idx)} · {PROVENANCE[fact.provenance] ?? fact.provenance})
                          </span>
                          <span className="fact-actions">
                            <button className="btn sm ghost" onClick={() => openFact({ field: fact.field, replaces: fact.id })} title="Registrar un cambio (conserva la versión anterior)">
                              Cambió
                            </button>
                            {prev && (
                              <button
                                className="btn sm ghost"
                                title={`Restaurar la versión anterior: «${refName(prev)}»`}
                                onClick={() => run(() => restoreFactVersion(prev.id, fact.id, bookId, book?.progress?.lastCompletedSectionId), 'Versión restaurada')}
                              >
                                <RotateCcw size={13} /> Restaurar anterior
                              </button>
                            )}
                            <button
                              className="btn sm ghost"
                              aria-label="Eliminar dato"
                              onClick={async () => {
                                if (await confirm({ title: 'Eliminar dato', message: `Se eliminará «${refName(fact)}».`, confirmLabel: 'Eliminar', danger: true })) await run(() => deleteFact(fact.id), 'Dato eliminado');
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </span>
                        </span>
                      );
                    })}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="stack">
          <div className="row between">
            <h3 className="section-title">Relaciones conocidas</h3>
            <button
              className="btn sm"
              disabled={!book || others.length === 0}
              onClick={() => {
                setOtherId(others[0]?.entity.id ?? '');
                setRelDesc('');
                setSectionId(book?.progress?.lastCompletedSectionId ?? '');
                setRelOpen(true);
              }}
            >
              <Plus size={14} /> Relación
            </button>
          </div>
          {view.relationships.length === 0 && incoming.length === 0 ? (
            <p className="small muted">Sin relaciones descubiertas.</p>
          ) : (
            <div className="list">
              {view.relationships.map(({ rel, other }) => (
                <Link key={rel.id} to={`/codice/${other.id}`} className="list-item">
                  <span className="monogram" style={{ width: 32, height: 32 }}>
                    {other.name.charAt(0)}
                  </span>
                  <div className="grow">
                    <div>{other.name}</div>
                    <div className="xs faint">
                      {RELATIONSHIP_LABEL[rel.type]} · {discoveryLabel(rel.discovery, scope.idx)}
                      {rel.description && ` · ${rel.description}`}
                    </div>
                  </div>
                </Link>
              ))}
              {incoming.map(({ from, fact }) => (
                <Link key={fact.id} to={`/codice/${from.entity.id}`} className="list-item">
                  <span className="monogram" style={{ width: 32, height: 32 }}>
                    {from.entity.name.charAt(0)}
                  </span>
                  <div className="grow">
                    <div>{from.entity.name}</div>
                    <div className="xs faint">
                      {CODEX_KIND_LABEL[from.entity.kind]} · {LINK_FIELD_LABEL[fact.field] ?? fact.field} {e.name} · {discoveryLabel(fact.discovery, scope.idx)}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {evolution.length > 1 && (
          <div className="stack">
            <h3 className="section-title">
              <History size={16} style={{ verticalAlign: '-3px' }} /> Evolución narrativa
            </h3>
            <ol className="evolution">
              {evolution.map((f) => (
                <li key={f.id} className={supersededIds.has(f.id) ? 'old' : ''}>
                  <span className="xs faint">{discoveryLabel(f.discovery, scope.idx)}</span>
                  <span className="small">
                    <strong>{FACT_FIELD_LABEL[f.field] ?? f.field}:</strong> {refName(f)}
                    {supersededIds.has(f.id) && <span className="xs faint"> · versión anterior</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}

        <button
          className="btn danger"
          style={{ alignSelf: 'flex-start' }}
          onClick={async () => {
            if (await confirm({ title: 'Eliminar registro', message: `Se eliminará «${e.name}» con sus datos, relaciones, marcadores y los datos de otros registros que lo enlazan.`, confirmLabel: 'Eliminar', danger: true })) {
              await run(() => deleteEntity(e.id), 'Registro eliminado');
              navigate('/codice', { replace: true });
            }
          }}
        >
          <Trash2 size={16} /> Eliminar registro
        </button>
      </section>

      <Modal
        open={factOpen}
        onClose={() => setFactOpen(false)}
        title={replaces ? `Cambio en ${e.name}` : `Nuevo dato · ${e.name}`}
        footer={
          <>
            <button className="btn ghost" onClick={() => setFactOpen(false)}>
              Cancelar
            </button>
            <button
              className="btn primary"
              disabled={isLink ? !refId : !value.trim()}
              onClick={async () => {
                const ok = await run(
                  () => addFact({ entityId: e.id, field, value, refEntityId: isLink ? refId : undefined, bookId, sectionId: sectionId || undefined, supersedesId: replaces || undefined }),
                  'Dato añadido'
                );
                if (ok) setFactOpen(false);
              }}
            >
              Guardar
            </button>
          </>
        }
      >
        <div className="stack">
          {replaces && (
            <p className="small muted">
              La versión actual se conserva en el historial: seguirá visible si retrocedes a antes de este punto.
              <button className="icon-btn" style={{ width: 28, height: 28 }} aria-label="No es un cambio" onClick={() => setReplaces('')}>
                <X size={14} />
              </button>
            </p>
          )}
          <Field label="Tipo de dato">
            {(id) => (
              <select id={id} className="select" value={field} onChange={(ev) => setField(ev.target.value)} disabled={!!replaces}>
                <optgroup label="Texto">
                  {TEXT_FIELDS.map((k) => (
                    <option key={k} value={k}>
                      {FACT_FIELD_LABEL[k]}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Enlace a otro registro">
                  {LINK_FIELDS.map((k) => (
                    <option key={k} value={k}>
                      {LINK_FIELD_LABEL[k]}
                    </option>
                  ))}
                </optgroup>
              </select>
            )}
          </Field>
          {isLink ? (
            <Field label="Registro enlazado" hint="Solo aparecen registros que ya conoces.">
              {(id) => (
                <select id={id} className="select" value={refId} onChange={(ev) => setRefId(ev.target.value)}>
                  <option value="">Elige…</option>
                  {others.map((o) => (
                    <option key={o.entity.id} value={o.entity.id}>
                      {o.entity.name} · {CODEX_KIND_LABEL[o.entity.kind]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          ) : (
            <Field label="Valor">{(id) => <textarea id={id} className="textarea" style={{ minHeight: 90 }} value={value} onChange={(ev) => setValue(ev.target.value)} />}</Field>
          )}
          {bookId && <SectionSelect bookId={bookId} value={sectionId} onChange={setSectionId} />}
        </div>
      </Modal>

      <Modal
        open={relOpen}
        onClose={() => setRelOpen(false)}
        title="Nueva relación"
        footer={
          <>
            <button className="btn ghost" onClick={() => setRelOpen(false)}>
              Cancelar
            </button>
            <button
              className="btn primary"
              disabled={!otherId}
              onClick={async () => {
                const ok = await run(() => addRelationship({ fromId: e.id, toId: otherId, type: relType, description: relDesc, bookId, sectionId: sectionId || undefined }), 'Relación añadida');
                if (ok) setRelOpen(false);
              }}
            >
              Guardar
            </button>
          </>
        }
      >
        <div className="stack">
          <Field label="Con">
            {(id) => (
              <select id={id} className="select" value={otherId} onChange={(ev) => setOtherId(ev.target.value)}>
                {others.map((o) => (
                  <option key={o.entity.id} value={o.entity.id}>
                    {o.entity.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Tipo">
            {(id) => (
              <select id={id} className="select" value={relType} onChange={(ev) => setRelType(ev.target.value as RelationshipType)}>
                {Object.entries(RELATIONSHIP_LABEL).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Descripción (opcional)">{(id) => <input id={id} className="input" value={relDesc} onChange={(ev) => setRelDesc(ev.target.value)} />}</Field>
          {bookId && <SectionSelect bookId={bookId} value={sectionId} onChange={setSectionId} />}
        </div>
      </Modal>
    </div>
  );
}
