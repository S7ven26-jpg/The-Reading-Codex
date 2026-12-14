import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Lock, Plus, Trash2 } from 'lucide-react';
import { db } from '../../db/db';
import { TopBar } from '../../components/layout/AppShell';
import { DemoBadge, EmptyState, Field, Skeleton } from '../../components/ui';
import { Modal } from '../../components/ui/Modal';
import { CODEX_KIND_LABEL, FACT_FIELD_LABEL, RELATIONSHIP_LABEL } from '../../domain/labels';
import type { RelationshipType } from '../../domain/types';
import { useLibrary } from '../../hooks/useData';
import { useAppState } from '../../app/AppState';
import { addFact, addRelationship, deleteEntity } from '../../repositories/codex';
import { SectionSelect, SpoilerShield, useAuthorizedCodex } from './shared';

const PROVENANCE: Record<string, string> = { user: 'Tú', 'ai-proposal': 'Propuesta IA aprobada', import: 'Importado', demo: 'Demo' };

export default function EntityPage() {
  const { entityId = '' } = useParams();
  const navigate = useNavigate();
  const views = useAuthorizedCodex();
  const lib = useLibrary();
  const { run, confirm } = useAppState();
  const sections = useLiveQuery(() => db.sections.toArray(), []);
  const sectionBy = useMemo(() => new Map((sections ?? []).map((s) => [s.id, s])), [sections]);
  const [factOpen, setFactOpen] = useState(false);
  const [relOpen, setRelOpen] = useState(false);
  const [field, setField] = useState('description');
  const [value, setValue] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [otherId, setOtherId] = useState('');
  const [relType, setRelType] = useState<RelationshipType>('acquaintance');
  const [relDesc, setRelDesc] = useState('');

  if (!views) return <Skeleton height={300} />;
  const view = views.find((v) => v.entity.id === entityId);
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
  const grouped = new Map<string, typeof view.facts>();
  for (const f of view.facts) {
    if (!grouped.has(f.field)) grouped.set(f.field, []);
    grouped.get(f.field)!.push(f);
  }
  const others = views.filter((v) => v.entity.id !== e.id && (v.entity.universeId ? v.entity.universeId === e.universeId : v.entity.bookId === e.bookId));

  const openFact = () => {
    setField('description');
    setValue('');
    setSectionId(book?.progress?.lastCompletedSectionId ?? '');
    setFactOpen(true);
  };

  return (
    <div>
      <TopBar title={e.name} back="/codice" />
      <section className="card stack lg">
        <div className="row" style={{ gap: 'var(--space-4)' }}>
          <span className="monogram" style={{ width: 64, height: 64, fontSize: 26 }}>
            {e.name.charAt(0)}
          </span>
          <div className="stack grow" style={{ gap: 4 }}>
            <div className="row wrap" style={{ gap: 6 }}>
              <span className="badge">{CODEX_KIND_LABEL[e.kind]}</span>
              {e.isDemo && <DemoBadge />}
              <SpoilerShield compact />
            </div>
            <h2 className="title-serif" style={{ fontSize: 'var(--text-3xl)' }}>
              {e.name}
            </h2>
            {book && (
              <span className="small muted">
                Primera aparición: {book.book.title}
                {e.discovery.sectionId && sectionBy.get(e.discovery.sectionId) ? ` · ${sectionBy.get(e.discovery.sectionId)!.label}` : ''}
              </span>
            )}
          </div>
        </div>

        <div className="stack">
          <div className="row between">
            <h3 className="section-title">Datos conocidos</h3>
            <button className="btn sm" onClick={openFact} disabled={!book}>
              <Plus size={14} /> Añadir dato
            </button>
          </div>
          {view.facts.length === 0 ? (
            <p className="small muted">Sin datos todavía.</p>
          ) : (
            <dl className="kv" style={{ gap: 'var(--space-3) var(--space-5)' }}>
              {Array.from(grouped).map(([f, facts]) => (
                <div key={f} style={{ display: 'contents' }}>
                  <dt>{FACT_FIELD_LABEL[f] ?? f}</dt>
                  <dd className="stack" style={{ gap: 4 }}>
                    {facts.map((fact) => (
                      <span key={fact.id}>
                        <span className="editorial">{fact.value}</span>{' '}
                        <span className="xs faint">
                          ({fact.discovery.sectionId ? sectionBy.get(fact.discovery.sectionId)?.label ?? '—' : 'inicio'} · {PROVENANCE[fact.provenance] ?? fact.provenance})
                        </span>
                      </span>
                    ))}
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
          {view.relationships.length === 0 ? (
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
                      {RELATIONSHIP_LABEL[rel.type]}
                      {rel.description && ` · ${rel.description}`}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <button
          className="btn danger"
          style={{ alignSelf: 'flex-start' }}
          onClick={async () => {
            if (await confirm({ title: 'Eliminar registro', message: `Se eliminará «${e.name}» con todos sus datos y relaciones.`, confirmLabel: 'Eliminar', danger: true })) {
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
        title={`Nuevo dato · ${e.name}`}
        footer={
          <>
            <button className="btn ghost" onClick={() => setFactOpen(false)}>
              Cancelar
            </button>
            <button
              className="btn primary"
              disabled={!value.trim()}
              onClick={async () => {
                const ok = await run(() => addFact({ entityId: e.id, field, value, bookId, sectionId: sectionId || undefined }), 'Dato añadido');
                if (ok) setFactOpen(false);
              }}
            >
              Guardar
            </button>
          </>
        }
      >
        <div className="stack">
          <Field label="Tipo de dato">
            {(id) => (
              <select id={id} className="select" value={field} onChange={(ev) => setField(ev.target.value)}>
                {Object.entries(FACT_FIELD_LABEL).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Valor">{(id) => <textarea id={id} className="textarea" style={{ minHeight: 90 }} value={value} onChange={(ev) => setValue(ev.target.value)} />}</Field>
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
