import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ImagePlus, LayoutGrid, Library, List, Plus, Rows3, Search } from 'lucide-react';
import { useLibrary, usePrefs, type BookView } from '../../hooks/useData';
import { BookCover, DemoBadge, EmptyState, PageHeader, ProgressBar, Segmented, Skeleton, StarRating, coverGradient } from '../../components/ui';
import { GENRE_LABEL, STATUS_LABEL, STATUS_ORDER } from '../../domain/labels';
import type { GenreKey, ReadingStatus } from '../../domain/types';
import { normalizeKey } from '../../domain/util';
import { updatePrefs } from '../../repositories/preferences';
import { BulkCoverDialog } from './CoverPicker';

type SortKey = 'activity' | 'title' | 'author' | 'added' | 'progress' | 'series';
type StatusFilter = ReadingStatus | 'all' | 'favorite';

function BookGrid({ views }: { views: BookView[] }) {
  return (
    <div className="book-grid">
      {views.map((v) => (
        <Link key={v.book.id} to={`/libro/${v.book.id}`} className="book-tile">
          <div style={{ position: 'relative' }}>
            <BookCover book={v.book} authors={v.authors} />
            <div className="badges">
              <span />
              {v.book.favorite && <Heart size={16} fill="var(--c-accent)" color="var(--c-accent)" aria-label="Favorito" />}
            </div>
          </div>
          <div className="title">{v.book.title}</div>
          <div className="row" style={{ gap: 6, minWidth: 0 }}>
            {v.book.isDemo && <DemoBadge />}
            <span className="xs muted truncate">{v.authors.join(', ') || '—'}</span>
          </div>
          {v.progress && v.progress.status !== 'pending' && (
            <div className="row" style={{ gap: 8 }}>
              <div className="grow">
                <ProgressBar value={v.percent} label={`Progreso de ${v.book.title}`} />
              </div>
              <span className="xs faint tabular">{v.percent}%</span>
            </div>
          )}
        </Link>
      ))}
    </div>
  );
}

function BookList({ views }: { views: BookView[] }) {
  return (
    <div className="book-list">
      {views.map((v) => (
        <Link key={v.book.id} to={`/libro/${v.book.id}`} className="book-row">
          <BookCover book={v.book} authors={v.authors} />
          <div className="grow stack" style={{ gap: 4 }}>
            <div className="row" style={{ gap: 8 }}>
              <strong className="truncate title-serif" style={{ fontSize: 'var(--text-lg)' }}>
                {v.book.title}
              </strong>
              {v.book.isDemo && <DemoBadge />}
            </div>
            <div className="xs muted truncate">
              {v.authors.join(', ') || '—'}
              {v.series && ` · ${v.series.name}${v.book.seriesOrder != null ? ` #${v.book.seriesOrder}` : ''}`}
            </div>
            <div className="row" style={{ gap: 8 }}>
              <span className="badge">{STATUS_LABEL[v.progress?.status ?? 'pending']}</span>
              {v.book.rating ? <StarRating value={v.book.rating} size={12} /> : null}
            </div>
          </div>
          <div style={{ width: 80 }} className="stack" aria-hidden>
            <span className="xs faint tabular" style={{ textAlign: 'right' }}>
              {v.percent}%
            </span>
            <ProgressBar value={v.percent} />
          </div>
        </Link>
      ))}
    </div>
  );
}

function Shelf({ views }: { views: BookView[] }) {
  // Estanterías de 14 lomos, altura según número de páginas.
  const rows: BookView[][] = [];
  for (let i = 0; i < views.length; i += 14) rows.push(views.slice(i, i + 14));
  return (
    <div className="shelf">
      {rows.map((row, i) => (
        <div key={i}>
          <div className="shelf-row">
            {row.map((v) => {
              const pages = v.edition?.pageCount ?? 350;
              const h = Math.max(140, Math.min(200, 120 + pages / 10));
              return (
                <Link
                  key={v.book.id}
                  to={`/libro/${v.book.id}`}
                  className="spine"
                  style={{ height: h, background: coverGradient(v.book.title), width: Math.max(30, Math.min(52, 24 + pages / 30)) }}
                  title={`${v.book.title} — ${v.authors.join(', ')}`}
                >
                  <span>{v.book.title}</span>
                </Link>
              );
            })}
          </div>
          <div className="shelf-board" />
        </div>
      ))}
    </div>
  );
}

function Results({ views, mode, groupBySeries }: { views: BookView[]; mode: 'grid' | 'list' | 'shelf'; groupBySeries: boolean }) {
  const render = (list: BookView[]) => (mode === 'grid' ? <BookGrid views={list} /> : mode === 'list' ? <BookList views={list} /> : <Shelf views={list} />);
  if (!groupBySeries) return render(views);
  const groups = new Map<string, BookView[]>();
  for (const v of views) {
    const key = v.series?.name ?? 'Libros independientes';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(v);
  }
  const ordered = Array.from(groups).sort(([a], [b]) => (a === 'Libros independientes' ? 1 : b === 'Libros independientes' ? -1 : a.localeCompare(b, 'es')));
  return (
    <div className="stack lg">
      {ordered.map(([name, list]) => (
        <section key={name} className="stack">
          <h2 className="section-title">
            {name} <span className="faint">· {list.length}</span>
          </h2>
          {render(list.sort((a, b) => (a.book.seriesOrder ?? 999) - (b.book.seriesOrder ?? 999)))}
        </section>
      ))}
    </div>
  );
}

export default function LibraryPage() {
  const lib = useLibrary();
  const prefs = usePrefs();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [genre, setGenre] = useState<GenreKey | ''>('');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState<SortKey>('activity');
  const [groupBySeries, setGroupBySeries] = useState(false);
  const [coversOpen, setCoversOpen] = useState(false);
  const withoutCover = useMemo(() => lib.views.filter((v) => !v.book.isDemo && !v.book.coverBlobId && !v.book.coverUrl), [lib.views]);
  const [coverQueue, setCoverQueue] = useState<BookView[]>([]);

  const allTags = useMemo(() => Array.from(new Set(lib.views.flatMap((v) => v.book.tags))).sort((a, b) => a.localeCompare(b, 'es')), [lib.views]);

  const filtered = useMemo(() => {
    const q = normalizeKey(query);
    const list = lib.views.filter((v) => {
      if (v.book.isDemo && !prefs.showDemo) return false;
      if (status === 'favorite' && !v.book.favorite) return false;
      if (status !== 'all' && status !== 'favorite' && (v.progress?.status ?? 'pending') !== status) return false;
      if (genre && !v.book.genres.includes(genre)) return false;
      if (tag && !v.book.tags.includes(tag)) return false;
      if (q) {
        const hay = normalizeKey([v.book.title, v.book.originalTitle, ...v.authors, v.series?.name, ...v.book.tags].filter(Boolean).join(' '));
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const cmp: Record<SortKey, (a: BookView, b: BookView) => number> = {
      activity: (a, b) => (b.progress?.lastActivityAt ?? b.book.updatedAt).localeCompare(a.progress?.lastActivityAt ?? a.book.updatedAt),
      title: (a, b) => a.book.title.localeCompare(b.book.title, 'es'),
      author: (a, b) => (a.authors[0] ?? '').localeCompare(b.authors[0] ?? '', 'es'),
      added: (a, b) => b.book.createdAt.localeCompare(a.book.createdAt),
      progress: (a, b) => b.percent - a.percent,
      series: (a, b) => (a.series?.name ?? '~').localeCompare(b.series?.name ?? '~', 'es') || (a.book.seriesOrder ?? 999) - (b.book.seriesOrder ?? 999)
    };
    return list.sort(cmp[sort]);
  }, [lib.views, prefs.showDemo, status, genre, tag, query, sort]);

  const personal = filtered.filter((v) => !v.book.isDemo);
  const demo = filtered.filter((v) => v.book.isDemo);
  const counts = useMemo(() => {
    const c = new Map<StatusFilter, number>();
    for (const v of lib.views) {
      if (v.book.isDemo && !prefs.showDemo) continue;
      const s = v.progress?.status ?? 'pending';
      c.set(s, (c.get(s) ?? 0) + 1);
      if (v.book.favorite) c.set('favorite', (c.get('favorite') ?? 0) + 1);
    }
    return c;
  }, [lib.views, prefs.showDemo]);

  return (
    <div>
      <PageHeader
        eyebrow="Mi biblioteca"
        title="Estantería"
        actions={
          <>
            {withoutCover.length > 0 && (
              <button
                className="btn"
                onClick={() => {
                  setCoverQueue(withoutCover);
                  setCoversOpen(true);
                }}
              >
                <ImagePlus size={18} /> Buscar portadas ({withoutCover.length})
              </button>
            )}
            <Link to="/biblioteca/nuevo" className="btn primary">
              <Plus size={18} /> Añadir libro
            </Link>
          </>
        }
      />
      <BulkCoverDialog views={coverQueue} open={coversOpen} onClose={() => setCoversOpen(false)} />

      {lib.loading ? (
        <Skeleton height={300} />
      ) : lib.views.length === 0 ? (
        <EmptyState
          icon={<Library />}
          title="Tu estantería espera su primer libro"
          action={
            <Link to="/biblioteca/nuevo" className="btn primary">
              <Plus size={18} /> Añadir libro
            </Link>
          }
        >
          Añádelo a mano o búscalo en Open Library. También puedes cargar datos de demostración desde el inicio.
        </EmptyState>
      ) : (
        <>
          <div className="toolbar">
            <div className="search-input">
              <Search size={18} />
              <input
                className="input"
                type="search"
                placeholder="Título, autor, saga o etiqueta…"
                aria-label="Filtrar biblioteca"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <select className="select" style={{ width: 'auto' }} aria-label="Ordenar por" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              <option value="activity">Actividad reciente</option>
              <option value="title">Título</option>
              <option value="author">Autor</option>
              <option value="added">Fecha de alta</option>
              <option value="progress">Progreso</option>
              <option value="series">Saga</option>
            </select>
            <Segmented
              label="Vista"
              value={prefs.libraryView}
              onChange={(v) => updatePrefs({ libraryView: v })}
              options={[
                { value: 'grid', label: <LayoutGrid size={16} aria-label="Cuadrícula" />, title: 'Cuadrícula' },
                { value: 'list', label: <List size={16} aria-label="Lista" />, title: 'Lista' },
                { value: 'shelf', label: <Rows3 size={16} aria-label="Estantería" />, title: 'Estantería' }
              ]}
            />
          </div>

          <div className="chips" style={{ marginBottom: 'var(--space-3)' }} role="group" aria-label="Filtrar por estado">
            {(['all', ...STATUS_ORDER, 'favorite'] as StatusFilter[]).map((s) => (
              <button key={s} className="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>
                {s === 'all' ? 'Todos' : s === 'favorite' ? 'Favoritos' : STATUS_LABEL[s]}
                {s !== 'all' && <span className="faint">{counts.get(s) ?? 0}</span>}
              </button>
            ))}
          </div>
          <div className="toolbar">
            <select className="select" style={{ width: 'auto' }} aria-label="Género" value={genre} onChange={(e) => setGenre(e.target.value as GenreKey | '')}>
              <option value="">Todos los géneros</option>
              {Object.entries(GENRE_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
            {allTags.length > 0 && (
              <select className="select" style={{ width: 'auto' }} aria-label="Colección o etiqueta" value={tag} onChange={(e) => setTag(e.target.value)}>
                <option value="">Todas las colecciones</option>
                {allTags.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}
            <label className="checkbox small">
              <input type="checkbox" checked={groupBySeries} onChange={(e) => setGroupBySeries(e.target.checked)} /> Agrupar por saga
            </label>
          </div>

          {filtered.length === 0 ? (
            <EmptyState icon={<Search />} title="Sin resultados">
              Ningún libro coincide con los filtros actuales.
            </EmptyState>
          ) : (
            <div className="stack lg">
              {personal.length > 0 && <Results views={personal} mode={prefs.libraryView} groupBySeries={groupBySeries} />}
              {demo.length > 0 && (
                <section className="stack">
                  <hr className="divider" style={{ margin: 0 }} />
                  <h2 className="section-title">Demostración</h2>
                  <p className="small faint">Libros ficticios para explorar la app. No forman parte de tu biblioteca. Puedes ocultarlos o eliminarlos en Configuración.</p>
                  <Results views={demo} mode={prefs.libraryView} groupBySeries={false} />
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
