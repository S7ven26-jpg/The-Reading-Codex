import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { History } from 'lucide-react';
import { EmptyState, Skeleton } from '../../../components/ui';
import { CODEX_KIND_LABEL, FACT_FIELD_LABEL, RELATIONSHIP_LABEL } from '../../../domain/labels';
import type { ID, RelationshipType } from '../../../domain/types';
import { discoveryHistory, discoveryLabel } from '../../../domain/codexViews';
import { useLibrary } from '../../../hooks/useData';
import { useCodexScope } from '../useCodex';

/** Historial de descubrimientos: qué aprendiste en cada capítulo (solo lo ya leído). */
export function DiscoveriesView({ bookId }: { bookId?: ID }) {
  const scope = useCodexScope(bookId);
  const lib = useLibrary();
  const items = useMemo(() => discoveryHistory(scope.views, scope.idx), [scope.views, scope.idx]);
  if (!scope.ready) return <Skeleton height={300} />;
  if (!items.length)
    return (
      <EmptyState icon={<History />} title="Aún no hay descubrimientos">
        A medida que completes capítulos y registres personajes, lugares o datos, aquí verás qué aprendiste en cada punto de la historia.
      </EmptyState>
    );

  const groups: { title: string; items: typeof items }[] = [];
  for (const it of items) {
    const title = `${it.discovery.bookId ? lib.byId.get(it.discovery.bookId)?.book.title ?? '' : ''} · ${discoveryLabel(it.discovery, scope.idx)}`;
    const last = groups.at(-1);
    if (last?.title === title) last.items.push(it);
    else groups.push({ title, items: [it] });
  }

  return (
    <div className="stack lg">
      {groups.map((g) => (
        <section key={g.title} className="card stack">
          <h3 className="section-title">{g.title}</h3>
          <div className="list">
            {g.items.map((it) => (
              <Link key={it.key} to={`/codice/${it.entity.id}`} className="list-item">
                <span className="badge" style={{ minWidth: 86, justifyContent: 'center' }}>
                  {it.kind === 'entity' ? 'Nuevo' : it.kind === 'relationship' ? 'Relación' : it.supersedes ? 'Cambio' : 'Dato'}
                </span>
                <span className="grow small">
                  {it.kind === 'entity' ? (
                    <>
                      <strong>{it.text}</strong> <span className="faint">· {CODEX_KIND_LABEL[it.entity.kind]}</span>
                    </>
                  ) : it.kind === 'relationship' ? (
                    <>
                      <strong>{it.entity.name}</strong> — {RELATIONSHIP_LABEL[it.field as RelationshipType]} — {it.text}
                    </>
                  ) : (
                    <>
                      <strong>{it.entity.name}</strong> <span className="faint">· {FACT_FIELD_LABEL[it.field ?? ''] ?? it.field}:</span> {it.text}
                    </>
                  )}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
