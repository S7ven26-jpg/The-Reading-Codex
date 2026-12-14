import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ShieldCheck, ShieldOff } from 'lucide-react';
import { db } from '../../db/db';
import { Modal } from '../../components/ui/Modal';
import { DemoBadge, Field } from '../../components/ui';
import { CODEX_KIND_LABEL, FACT_FIELD_LABEL, SPOILER_MODE_LABEL } from '../../domain/labels';
import type { CodexKind } from '../../domain/types';
import { readingUnits, sectionLabel } from '../../domain/progress';
import { authorizedCodex, createEntity, type AuthorizedEntityView } from '../../repositories/codex';
import { useLibrary, usePrefs, useSpoilerContext } from '../../hooks/useData';
import { useAppState } from '../../app/AppState';

/** Living Codex ya filtrado por el motor anti-spoilers. Nada bloqueado llega a la UI. */
export function useAuthorizedCodex(): AuthorizedEntityView[] | undefined {
  const ctx = useSpoilerContext();
  const data = useLiveQuery(async () => ({
    entities: await db.codexEntities.toArray(),
    facts: await db.codexFacts.toArray(),
    relationships: await db.relationships.toArray()
  }), []);
  return useMemo(() => (ctx && data ? authorizedCodex(data, ctx) : undefined), [ctx, data]);
}

export function SpoilerShield({ compact }: { compact?: boolean }) {
  const prefs = usePrefs();
  const { freeConfirmed } = useAppState();
  const off = prefs.spoilerMode === 'free' && freeConfirmed;
  return (
    <Link to="/ajustes#spoilers" className={`badge ${off ? 'warn' : 'ok'}`} title="Modo de protección contra spoilers">
      {off ? <ShieldOff size={12} /> : <ShieldCheck size={12} />}
      {compact ? SPOILER_MODE_LABEL[prefs.spoilerMode] : `Anti-spoilers: ${SPOILER_MODE_LABEL[prefs.spoilerMode]}${prefs.spoilerMode === 'free' && !freeConfirmed ? ' (sin confirmar → Estricto)' : ''}`}
    </Link>
  );
}

export function EntityCard({ view }: { view: AuthorizedEntityView }) {
  const desc = view.facts.find((f) => f.field === 'description')?.value ?? view.facts[0]?.value;
  return (
    <Link to={`/codice/${view.entity.id}`} className="codex-card">
      <div className="row between">
        <span className="monogram">{view.entity.name.charAt(0)}</span>
        <span className="row" style={{ gap: 4 }}>
          {view.entity.isDemo && <DemoBadge />}
          <span className="badge">{CODEX_KIND_LABEL[view.entity.kind]}</span>
        </span>
      </div>
      <div className="name">{view.entity.name}</div>
      {desc && (
        <p className="small muted" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {desc}
        </p>
      )}
      <div className="xs faint">
        {view.facts.length} dato{view.facts.length === 1 ? '' : 's'} · {view.relationships.length} relación{view.relationships.length === 1 ? '' : 'es'}
      </div>
    </Link>
  );
}

/** Selector de sección de descubrimiento (por defecto, el último capítulo completado). */
export function SectionSelect({ bookId, value, onChange, label = '¿Dónde lo descubriste?' }: { bookId: string; value: string; onChange: (v: string) => void; label?: string }) {
  const lib = useLibrary();
  const view = lib.byId.get(bookId);
  const units = view ? readingUnits(view.sections) : [];
  const current = view?.progress?.currentSectionId;
  return (
    <Field label={label} hint="Este dato solo será visible a partir de esa sección.">
      {(id) => (
        <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Desde el inicio del libro</option>
          {units.map((s) => {
            const idx = units.findIndex((u) => u.id === current);
            const future = idx >= 0 && units.indexOf(s) > idx;
            return (
              <option key={s.id} value={s.id}>
                {future ? s.label : sectionLabel(s)}
                {s.id === current ? ' (leyendo)' : ''}
              </option>
            );
          })}
        </select>
      )}
    </Field>
  );
}

export function AddEntityDialog({ open, onClose, defaultBookId, defaultKind = 'character' }: { open: boolean; onClose: () => void; defaultBookId?: string; defaultKind?: CodexKind }) {
  const lib = useLibrary();
  const { run } = useAppState();
  const [bookId, setBookId] = useState('');
  const [kind, setKind] = useState<CodexKind>(defaultKind);
  const [name, setName] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!open) return;
    const b = defaultBookId ?? lib.views.find((v) => v.progress?.status === 'reading')?.book.id ?? lib.views[0]?.book.id ?? '';
    setBookId(b);
    setKind(defaultKind);
    setName('');
    setDescription('');
    setSectionId(lib.byId.get(b)?.progress?.lastCompletedSectionId ?? '');
  }, [open]);

  const save = async () => {
    const ok = await run(() => createEntity({ kind, name, bookId, sectionId: sectionId || undefined, description }), 'Registro añadido al Living Codex');
    if (ok) onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nuevo registro del Códice"
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" onClick={save} disabled={!name.trim() || !bookId}>
            Guardar
          </button>
        </>
      }
    >
      {lib.views.length === 0 ? (
        <p className="muted">Primero añade un libro a tu biblioteca.</p>
      ) : (
        <div className="stack">
          <Field label="Libro">
            {(id) => (
              <select
                id={id}
                className="select"
                value={bookId}
                onChange={(e) => {
                  setBookId(e.target.value);
                  setSectionId(lib.byId.get(e.target.value)?.progress?.lastCompletedSectionId ?? '');
                }}
              >
                {lib.views.map((v) => (
                  <option key={v.book.id} value={v.book.id}>
                    {v.book.title}
                    {v.book.isDemo ? ' (demo)' : ''}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Categoría">
            {(id) => (
              <select id={id} className="select" value={kind} onChange={(e) => setKind(e.target.value as CodexKind)}>
                {Object.entries(CODEX_KIND_LABEL).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Nombre">{(id) => <input id={id} className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />}</Field>
          {bookId && <SectionSelect bookId={bookId} value={sectionId} onChange={setSectionId} />}
          <Field label={FACT_FIELD_LABEL.description} hint="Opcional. Escríbelo con tus palabras.">
            {(id) => <textarea id={id} className="textarea" style={{ minHeight: 90 }} value={description} onChange={(e) => setDescription(e.target.value)} />}
          </Field>
        </div>
      )}
    </Modal>
  );
}
