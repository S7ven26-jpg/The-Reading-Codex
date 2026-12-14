import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Plus } from 'lucide-react';
import { DemoBadge, EmptyState, Segmented, Skeleton } from '../../../components/ui';
import { CODEX_KIND_LABEL } from '../../../domain/labels';
import type { ID } from '../../../domain/types';
import { buildTimeline, discoveryLabel } from '../../../domain/codexViews';
import { useLibrary } from '../../../hooks/useData';
import { AddEntityDialog } from '../shared';
import { useCodexScope } from '../useCodex';
import { ChapterFilter } from './ChapterFilter';

export function TimelineView({ bookId }: { bookId?: ID }) {
  const [maxOrder, setMaxOrder] = useState<number | null>(null);
  const scope = useCodexScope(bookId, maxOrder);
  const lib = useLibrary();
  const [mode, setMode] = useState<'discovery' | 'chronological'>('discovery');
  const [layout, setLayout] = useState<'vertical' | 'horizontal'>('vertical');
  const [filter, setFilter] = useState<ID>('');
  const [mainOnly, setMainOnly] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const entries = useMemo(
    () => buildTimeline(scope.views, mode, scope.idx, filter || undefined).filter((e) => !mainOnly || e.view.entity.importance === 'main'),
    [scope.views, mode, scope.idx, filter, mainOnly]
  );
  const filterable = scope.views.filter((v) => ['character', 'location', 'organization', 'planet'].includes(v.entity.kind));

  if (!scope.ready) return <Skeleton height={300} />;

  // Agrupación: por libro y sección (descubrimiento) o por época (cronológico).
  const groups: { title: string; items: typeof entries }[] = [];
  for (const e of entries) {
    const title =
      mode === 'discovery'
        ? `${e.discovery.bookId ? lib.byId.get(e.discovery.bookId)?.book.title ?? '' : ''} · ${discoveryLabel(e.discovery, scope.idx)}`
        : e.chronoLabel
          ? `${e.approximate ? '≈ ' : ''}${e.chronoLabel}`
          : 'Fecha desconocida';
    const last = groups.at(-1);
    if (last && last.title === title) last.items.push(e);
    else groups.push({ title, items: [e] });
  }

  return (
    <div className="stack">
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <Segmented
          label="Orden"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'discovery', label: 'Orden de lectura' },
            { value: 'chronological', label: 'Cronología interna' }
          ]}
        />
        <ChapterFilter bookId={bookId} value={maxOrder} onChange={setMaxOrder} />
        <select className="select" style={{ width: 'auto', minHeight: 40, borderRadius: 999 }} aria-label="Filtrar por personaje, lugar u organización" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Todos los registros</option>
          {filterable.map((v) => (
            <option key={v.entity.id} value={v.entity.id}>
              {v.entity.name} · {CODEX_KIND_LABEL[v.entity.kind]}
            </option>
          ))}
        </select>
        <button className="chip" aria-pressed={mainOnly} onClick={() => setMainOnly((m) => !m)}>
          Solo principales
        </button>
        <span className="grow" />
        <div className="hide-mobile">
          <Segmented
            label="Disposición"
            value={layout}
            onChange={setLayout}
            options={[
              { value: 'vertical', label: 'Vertical' },
              { value: 'horizontal', label: 'Horizontal' }
            ]}
          />
        </div>
        <button className="btn sm" onClick={() => setAddOpen(true)}>
          <Plus size={14} /> Acontecimiento
        </button>
      </div>

      {entries.length === 0 ? (
        <EmptyState icon={<CalendarClock />} title="Sin acontecimientos descubiertos">
          Crea acontecimientos desde aquí o desde el Códice. Puedes darles una fecha interna (aunque sea aproximada) y enlazar participantes y lugares.
        </EmptyState>
      ) : (
        <div className={`chrono ${layout}`}>
          {groups.map((g, gi) => (
            <section key={gi} className="chrono-group">
              <h3 className="chrono-heading">{g.title}</h3>
              {g.items.map((e) => {
                const desc = e.view.facts.find((f) => f.field === 'description')?.value;
                return (
                  <Link key={e.view.entity.id} to={`/codice/${e.view.entity.id}`} className={`chrono-item ${e.view.entity.importance === 'main' ? 'major' : ''}`}>
                    <span className="chrono-dot" aria-hidden />
                    <span className="stack" style={{ gap: 4, minWidth: 0 }}>
                      <span className="row wrap" style={{ gap: 6 }}>
                        <strong>{e.view.entity.name}</strong>
                        {e.view.entity.isDemo && <DemoBadge />}
                      </span>
                      <span className="xs faint">
                        {mode === 'discovery'
                          ? e.chronoLabel
                            ? `${e.approximate ? '≈ ' : ''}${e.chronoLabel}`
                            : 'Fecha interna desconocida'
                          : `Descubierto en ${discoveryLabel(e.discovery, scope.idx)}`}
                      </span>
                      {desc && <span className="small muted">{desc}</span>}
                      {e.linkedIds.length > 0 && (
                        <span className="row wrap" style={{ gap: 4 }}>
                          {e.linkedIds.map((id) => scope.byId.get(id)).filter(Boolean).map((v) => (
                            <span key={v!.entity.id} className="badge">
                              {v!.entity.name}
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                  </Link>
                );
              })}
            </section>
          ))}
        </div>
      )}
      <AddEntityDialog open={addOpen} onClose={() => setAddOpen(false)} defaultBookId={bookId} defaultKind="event" />
    </div>
  );
}
