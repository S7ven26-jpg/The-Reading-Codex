import { useMemo, useState } from 'react';
import { BookMarked, Plus } from 'lucide-react';
import { EmptyState, Skeleton } from '../../../components/ui';
import { CODEX_KIND_LABEL } from '../../../domain/labels';
import type { CodexKind, ID } from '../../../domain/types';
import { knowledgeModules } from '../../../domain/codexViews';
import { useLibrary } from '../../../hooks/useData';
import { AddEntityDialog, EntityCard, SpoilerShield } from '../shared';
import { useCodexScope } from '../useCodex';

/** Universo y sistemas de conocimiento: módulos activados según el género del libro. */
export function UniverseView({ bookId }: { bookId: ID }) {
  const lib = useLibrary();
  const scope = useCodexScope(bookId);
  const book = lib.byId.get(bookId)?.book;
  const [add, setAdd] = useState<CodexKind>();
  const { modules } = useMemo(() => knowledgeModules(book?.genres ?? []), [book?.genres]);

  if (!scope.ready || !book) return <Skeleton height={300} />;
  const covered = new Set(modules.flatMap((m) => m.kinds));
  const others = scope.views.filter((v) => !covered.has(v.entity.kind) && v.entity.kind !== 'character');

  return (
    <div className="stack lg">
      <div className="row between wrap">
        <SpoilerShield />
        <button className="btn sm primary" onClick={() => setAdd(modules[0]?.kinds[0] ?? 'concept')}>
          <Plus size={14} /> Nuevo registro
        </button>
      </div>
      <p className="small muted">
        Módulos activados para {book.genres.length ? 'el género de este libro' : 'libros sin género (fantasía por defecto)'}. Cambia el género en la ficha del libro para ver otros (misterio: pistas y sospechosos; no ficción: ideas y modelos…).
      </p>
      <div className="universe-grid">
        {modules.map((m) => {
          const items = scope.views.filter((v) => m.kinds.includes(v.entity.kind));
          return (
            <section key={m.title} className="card stack">
              <div className="row between">
                <h3 className="section-title">{m.title}</h3>
                <button className="icon-btn" style={{ width: 34, height: 34 }} aria-label={`Añadir a ${m.title}`} onClick={() => setAdd(m.kinds[0])}>
                  <Plus size={16} />
                </button>
              </div>
              {items.length === 0 ? (
                <p className="xs faint">Nada descubierto todavía · {m.kinds.map((k) => CODEX_KIND_LABEL[k]).join(', ')}</p>
              ) : (
                <div className="list">
                  {items.map((v) => (
                    <a key={v.entity.id} href={`#/codice/${v.entity.id}`} className="list-item">
                      <span className="grow">
                        <span style={{ display: 'block' }}>{v.entity.name}</span>
                        <span className="xs faint">{v.facts.find((f) => f.field === 'description')?.value ?? CODEX_KIND_LABEL[v.entity.kind]}</span>
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
      {others.length > 0 && (
        <section className="stack">
          <h3 className="section-title">Otros registros</h3>
          <div className="codex-grid">
            {others.map((v) => (
              <EntityCard key={v.entity.id} view={v} />
            ))}
          </div>
        </section>
      )}
      {scope.views.length === 0 && (
        <EmptyState icon={<BookMarked />} title="Nada descubierto todavía">
          El Living Codex solo muestra lo que ya has descubierto según tu último capítulo completado.
        </EmptyState>
      )}
      <AddEntityDialog open={!!add} onClose={() => setAdd(undefined)} defaultBookId={bookId} defaultKind={add ?? 'concept'} />
    </div>
  );
}
