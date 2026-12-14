import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookMarked, Lock, Plus, Search } from 'lucide-react';
import { EmptyState, PageHeader, Skeleton } from '../../components/ui';
import { CODEX_KIND_LABEL } from '../../domain/labels';
import type { CodexKind } from '../../domain/types';
import { normalizeKey } from '../../domain/util';
import { useLibrary, usePrefs } from '../../hooks/useData';
import { AddEntityDialog, EntityCard, SpoilerShield, useAuthorizedCodex } from './shared';

export default function CodexPage() {
  const [params, setParams] = useSearchParams();
  const lib = useLibrary();
  const prefs = usePrefs();
  const views = useAuthorizedCodex();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const kind = (params.get('tipo') as CodexKind | null) ?? '';
  const bookId = params.get('libro') ?? '';

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const filtered = useMemo(() => {
    const q = normalizeKey(query);
    const book = bookId ? lib.byId.get(bookId)?.book : undefined;
    return (views ?? []).filter((v) => {
      if (v.entity.isDemo && !prefs.showDemo) return false;
      if (kind && v.entity.kind !== kind) return false;
      if (book && v.entity.bookId !== book.id && !(book.universeId && v.entity.universeId === book.universeId)) return false;
      if (q && !normalizeKey([v.entity.name, ...v.facts.map((f) => f.value)].join(' ')).includes(q)) return false;
      return true;
    });
  }, [views, kind, bookId, query, lib.byId, prefs.showDemo]);

  const kindsPresent = useMemo(() => new Set((views ?? []).map((v) => v.entity.kind)), [views]);

  return (
    <div>
      <PageHeader
        eyebrow="Living Codex"
        title="Lo que has descubierto"
        actions={
          <button className="btn primary" onClick={() => setOpen(true)} disabled={lib.views.length === 0}>
            <Plus size={18} /> Nuevo registro
          </button>
        }
      >
        <SpoilerShield />
      </PageHeader>

      <div className="notice" style={{ marginBottom: 'var(--space-5)' }}>
        <Lock size={16} />
        <span>
          Esta enciclopedia solo muestra lo descubierto hasta tu último capítulo completado. Los registros bloqueados no aparecen, ni siquiera como recuento. En la
          Fase 2 se añadirán el atlas, la cronología y el grafo de relaciones; en la Fase 3, las propuestas asistidas por IA con bandeja de revisión.
        </span>
      </div>

      <div className="toolbar">
        <div className="search-input">
          <Search size={18} />
          <input className="input" type="search" placeholder="Buscar en el códice…" aria-label="Buscar en el códice" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select className="select" style={{ width: 'auto', maxWidth: 240 }} aria-label="Libro" value={bookId} onChange={(e) => setParam('libro', e.target.value)}>
          <option value="">Todos los libros</option>
          {lib.views
            .filter((v) => prefs.showDemo || !v.book.isDemo)
            .map((v) => (
              <option key={v.book.id} value={v.book.id}>
                {v.book.title}
              </option>
            ))}
        </select>
      </div>
      <div className="chips" style={{ marginBottom: 'var(--space-5)' }} role="group" aria-label="Categoría">
        <button className="chip" aria-pressed={!kind} onClick={() => setParam('tipo', '')}>
          Todo
        </button>
        {(Object.keys(CODEX_KIND_LABEL) as CodexKind[])
          .filter((k) => kindsPresent.has(k) || k === kind)
          .map((k) => (
            <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setParam('tipo', k)}>
              {CODEX_KIND_LABEL[k]}
            </button>
          ))}
      </div>

      {!views ? (
        <Skeleton height={200} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BookMarked />}
          title={views.length ? 'Sin resultados' : 'Tu códice está vacío'}
          action={
            lib.views.length > 0 ? (
              <button className="btn" onClick={() => setOpen(true)}>
                <Plus size={16} /> Añadir personaje, lugar o concepto
              </button>
            ) : undefined
          }
        >
          {views.length
            ? 'No hay registros descubiertos que coincidan con los filtros.'
            : 'Registra personajes, lugares, organizaciones o conceptos a medida que los descubres. Cada dato queda ligado al capítulo donde lo aprendiste.'}
        </EmptyState>
      ) : (
        <div className="codex-grid">
          {filtered.map((v) => (
            <EntityCard key={v.entity.id} view={v} />
          ))}
        </div>
      )}
      <AddEntityDialog open={open} onClose={() => setOpen(false)} defaultBookId={bookId || undefined} defaultKind={kind || 'character'} />
    </div>
  );
}
