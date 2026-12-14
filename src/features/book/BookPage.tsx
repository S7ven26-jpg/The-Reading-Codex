import { useMemo, useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookMarked,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  Feather,
  Heart,
  ListOrdered,
  Pencil,
  Play,
  Plus,
  Sparkles,
  TrendingUp
} from 'lucide-react';
import { db } from '../../db/db';
import { TopBar } from '../../components/layout/AppShell';
import { BookCover, DemoBadge, EmptyState, Field, ProgressBar, Skeleton, StarRating } from '../../components/ui';
import { Modal } from '../../components/ui/Modal';
import { useLibrary, type BookView } from '../../hooks/useData';
import { useAppState } from '../../app/AppState';
import { CODEX_KIND_LABEL, FORMAT_LABEL, GENRE_LABEL, SECTION_KIND_LABEL, STATUS_LABEL } from '../../domain/labels';
import type { CodexKind, ReadingStatus } from '../../domain/types';
import { readingUnits, sectionLabel } from '../../domain/progress';
import { formatDate, formatDuration, formatRelative } from '../../domain/util';
import { setRating, toggleFavorite } from '../../repositories/books';
import { setLastCompleted, setStatus } from '../../repositories/progress';
import { logPastSession, startSession } from '../../repositories/sessions';
import { exportBook } from '../../services/backup/backup';
import { downloadText, safeFilename } from '../../services/backup/exporters';
import { CompleteChapterDialog, ProgressDialog } from './ProgressDialogs';
import { IndexEditor } from './IndexEditor';
import { AddEntityDialog, EntityCard, SpoilerShield, useAuthorizedCodex } from '../codex/shared';
import { JournalList } from '../journal/JournalList';
import { CoverButton } from '../library/CoverPicker';

const TABS = [
  { key: '', label: 'Visión general' },
  { key: 'capitulos', label: 'Capítulos' },
  { key: 'codice', label: 'Códice' },
  { key: 'notas', label: 'Notas' },
  { key: 'sesiones', label: 'Sesiones' }
];

function Overview({ view }: { view: BookView }) {
  const b = view.book;
  const e = view.edition;
  const p = view.progress;
  return (
    <div className="grid cols-2">
      <section className="card">
        <div className="card-title">
          <h2>Sinopsis</h2>
        </div>
        {b.synopsis ? <p className="editorial pre-wrap">{b.synopsis}</p> : <p className="muted small">Sin sinopsis. Puedes añadir una (sin spoilers) editando el libro.</p>}
        {b.notes && (
          <>
            <hr className="divider" />
            <p className="small muted pre-wrap">{b.notes}</p>
          </>
        )}
      </section>
      <section className="card">
        <div className="card-title">
          <h2>Ficha</h2>
        </div>
        <dl className="kv">
          {b.originalTitle && (
            <>
              <dt>Título original</dt>
              <dd>{b.originalTitle}</dd>
            </>
          )}
          <dt>Autor</dt>
          <dd>{view.authors.join(', ') || '—'}</dd>
          {view.series && (
            <>
              <dt>Saga</dt>
              <dd>
                {view.series.name}
                {b.seriesOrder != null && ` · nº ${b.seriesOrder}`}
              </dd>
            </>
          )}
          {view.universe && (
            <>
              <dt>Universo</dt>
              <dd>{view.universe.name}</dd>
            </>
          )}
          <dt>Género</dt>
          <dd>{b.genres.map((g) => GENRE_LABEL[g]).join(', ') || '—'}</dd>
          {b.subgenres.length > 0 && (
            <>
              <dt>Subgénero</dt>
              <dd>{b.subgenres.join(', ')}</dd>
            </>
          )}
          <dt>Publicación</dt>
          <dd>{b.publicationDate || '—'}</dd>
          <dt>Formato</dt>
          <dd>{e ? FORMAT_LABEL[e.format] : '—'}</dd>
          {e?.pageCount && (
            <>
              <dt>Páginas</dt>
              <dd>{e.pageCount}</dd>
            </>
          )}
          {e?.audioMinutes && (
            <>
              <dt>Duración</dt>
              <dd>{formatDuration(e.audioMinutes * 60000)}</dd>
            </>
          )}
          <dt>Capítulos</dt>
          <dd>{readingUnits(view.sections).length || '—'}</dd>
          {e?.isbn && (
            <>
              <dt>ISBN</dt>
              <dd className="tabular">{e.isbn}</dd>
            </>
          )}
          {e?.publisher && (
            <>
              <dt>Editorial</dt>
              <dd>{e.publisher}</dd>
            </>
          )}
          {e?.language && (
            <>
              <dt>Idioma</dt>
              <dd>{e.language}</dd>
            </>
          )}
          <dt>Inicio</dt>
          <dd>{formatDate(p?.startedAt)}</dd>
          <dt>Fin</dt>
          <dd>{formatDate(p?.finishedAt)}</dd>
          {b.metadataSource && b.metadataSource !== 'manual' && (
            <>
              <dt>Metadatos</dt>
              <dd className="faint">{b.metadataSource === 'openlibrary' ? 'Open Library' : b.metadataSource === 'googlebooks' ? 'Google Books' : 'Importado'}</dd>
            </>
          )}
        </dl>
        {b.tags.length > 0 && (
          <div className="chips" style={{ marginTop: 'var(--space-4)' }}>
            {b.tags.map((t) => (
              <span key={t} className="chip">
                #{t}
              </span>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Chapters({ view }: { view: BookView }) {
  const { run, confirm } = useAppState();
  const [editorOpen, setEditorOpen] = useState(false);
  const [showFutureTitles, setShowFutureTitles] = useState(false);
  const [selected, setSelected] = useState<string>();
  const lastId = view.progress?.lastCompletedSectionId;
  const lastOrder = view.sections.find((s) => s.id === lastId)?.order ?? -1;
  const currentOrder = view.sections.find((s) => s.id === view.progress?.currentSectionId)?.order ?? lastOrder + 1;
  const isCompleted = view.progress?.status === 'completed';
  const sel = view.sections.find((s) => s.id === selected);

  const markLast = async (sectionId: string | undefined) => {
    const target = view.sections.find((s) => s.id === sectionId);
    const goingBack = (target?.order ?? -1) < lastOrder;
    if (goingBack) {
      const ok = await confirm({
        title: 'Retroceder progreso',
        message: 'El contenido descubierto después de este punto volverá a ocultarse. No se borra ningún dato y puedes volver a avanzar cuando quieras.',
        confirmLabel: 'Retroceder'
      });
      if (!ok) return;
    }
    await run(() => setLastCompleted(view.book.id, sectionId), goingBack ? 'Progreso retrocedido' : 'Progreso actualizado');
    setSelected(undefined);
  };

  return (
    <section className="card">
      <div className="card-title">
        <h2>Índice</h2>
        <div className="row">
          {view.sections.length > 0 && (
            <button className="btn sm ghost" onClick={() => setShowFutureTitles((v) => !v)} aria-pressed={showFutureTitles}>
              {showFutureTitles ? <EyeOff size={14} /> : <Eye size={14} />} {showFutureTitles ? 'Ocultar' : 'Mostrar'} títulos futuros
            </button>
          )}
          <button className="btn sm" onClick={() => setEditorOpen(true)}>
            <ListOrdered size={14} /> Editar índice
          </button>
        </div>
      </div>
      {view.sections.length === 0 ? (
        <EmptyState icon={<ListOrdered />} title="Sin índice" action={<button className="btn primary" onClick={() => setEditorOpen(true)}>Crear índice</button>}>
          Genera los capítulos o pega el índice del libro. Es la base del registro por capítulo y de la protección contra spoilers.
        </EmptyState>
      ) : (
        <>
          <p className="xs faint" style={{ marginBottom: 'var(--space-3)' }}>
            Toca una sección para marcarla como tu último capítulo completado. Los títulos de capítulos futuros se ocultan porque pueden contener spoilers.
          </p>
          <div>
            {view.sections.map((s) => {
              const done = isCompleted || s.order <= lastOrder;
              const current = !isCompleted && s.order === currentOrder && s.countsAsReadingUnit;
              const future = !done && !current;
              if (!s.countsAsReadingUnit)
                return (
                  <div key={s.id} className="section-title" style={{ padding: 'var(--space-4) var(--space-3) var(--space-1)' }}>
                    {s.label}
                    {(!future || showFutureTitles) && s.title ? ` · ${s.title}` : ''}
                  </div>
                );
              return (
                <button
                  key={s.id}
                  className={`section-row ${done ? 'done' : ''} ${current ? 'current' : ''}`}
                  style={{ width: '100%', border: 0, color: 'inherit', textAlign: 'left' }}
                  onClick={() => setSelected(s.id)}
                >
                  <span className="marker" aria-hidden>
                    {done && <Check size={14} />}
                  </span>
                  <span className="lbl" style={{ minWidth: 0 }}>
                    <span className="truncate" style={{ display: 'block' }}>
                      {s.label}
                      {s.title && (!future || showFutureTitles) && <span className="muted"> · {s.title}</span>}
                    </span>
                    {s.kind !== 'chapter' && !s.label.startsWith(SECTION_KIND_LABEL[s.kind]) && <span className="xs faint">{SECTION_KIND_LABEL[s.kind]}</span>}
                  </span>
                  <span className="xs faint">{current ? 'Leyendo' : done ? 'Leído' : ''}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
      <IndexEditor bookId={view.book.id} sections={view.sections} open={editorOpen} onClose={() => setEditorOpen(false)} />
      <Modal open={!!sel} onClose={() => setSelected(undefined)} title={sel ? sectionLabel(sel) : ''}>
        <div className="stack">
          <button className="btn primary block" onClick={() => markLast(sel?.id)}>
            <CheckCircle2 size={18} /> He terminado esta sección
          </button>
          <p className="xs faint">Se convertirá en tu «último capítulo completamente leído»; el siguiente pasa a ser el que estás leyendo.</p>
          {lastId && sel?.order === lastOrder && (
            <button className="btn block" onClick={() => markLast(view.sections.filter((s) => s.countsAsReadingUnit && s.order < sel.order).at(-1)?.id)}>
              Desmarcar (no la he terminado)
            </button>
          )}
        </div>
      </Modal>
    </section>
  );
}

function CodexTab({ view }: { view: BookView }) {
  const all = useAuthorizedCodex();
  const [open, setOpen] = useState(false);
  const entries = useMemo(
    () => (all ?? []).filter((v) => v.entity.bookId === view.book.id || (view.book.universeId && v.entity.universeId === view.book.universeId)),
    [all, view.book.id, view.book.universeId]
  );
  const groups = useMemo(() => {
    const m = new Map<CodexKind, typeof entries>();
    for (const e of entries) {
      if (!m.has(e.entity.kind)) m.set(e.entity.kind, []);
      m.get(e.entity.kind)!.push(e);
    }
    return Array.from(m);
  }, [entries]);

  return (
    <div className="stack lg">
      <div className="row between wrap">
        <SpoilerShield />
        <button className="btn sm primary" onClick={() => setOpen(true)}>
          <Plus size={14} /> Nuevo registro
        </button>
      </div>
      {!all ? (
        <Skeleton height={140} />
      ) : entries.length === 0 ? (
        <EmptyState icon={<BookMarked />} title="Nada descubierto todavía">
          El Living Codex solo muestra lo que ya has descubierto según tu último capítulo completado. Añade personajes, lugares o conceptos a medida que lees.
        </EmptyState>
      ) : (
        groups.map(([kind, list]) => (
          <section key={kind} className="stack">
            <h2 className="section-title">{CODEX_KIND_LABEL[kind]}</h2>
            <div className="codex-grid">
              {list.map((v) => (
                <EntityCard key={v.entity.id} view={v} />
              ))}
            </div>
          </section>
        ))
      )}
      <p className="xs faint">Atlas, cronología y grafo de relaciones llegan en la Fase 2 y usarán este mismo filtro.</p>
      <AddEntityDialog open={open} onClose={() => setOpen(false)} defaultBookId={view.book.id} />
    </div>
  );
}

function NotesTab({ view }: { view: BookView }) {
  const entries = useLiveQuery(() => db.journal.where('bookId').equals(view.book.id).reverse().sortBy('createdAt'), [view.book.id]);
  const titles = useMemo(() => new Map([[view.book.id, view.book.title]]), [view.book]);
  const sections = useMemo(() => new Map(view.sections.map((s) => [s.id, s])), [view.sections]);
  return (
    <div className="stack">
      <div className="row wrap" style={{ justifyContent: 'flex-end' }}>
        <Link className="btn sm" to={`/diario/nuevo?tipo=theory&libro=${view.book.id}`}>
          Teoría
        </Link>
        <Link className="btn sm" to={`/diario/nuevo?tipo=quote&libro=${view.book.id}`}>
          Cita
        </Link>
        <Link className="btn sm primary" to={`/diario/nuevo?tipo=note&libro=${view.book.id}`}>
          <Plus size={14} /> Nueva entrada
        </Link>
      </div>
      {!entries ? (
        <Skeleton height={120} />
      ) : entries.length === 0 ? (
        <EmptyState icon={<Feather />} title="Sin notas para este libro">
          Reflexiones, preguntas, teorías o citas breves: todo lo que escribas aquí es tuyo.
        </EmptyState>
      ) : (
        <JournalList entries={entries} bookTitles={titles} sections={sections} />
      )}
    </div>
  );
}

function SessionsTab({ view }: { view: BookView }) {
  const { run } = useAppState();
  const sessions = useLiveQuery(() => db.sessions.where('bookId').equals(view.book.id).reverse().sortBy('startedAt'), [view.book.id]);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [minutes, setMinutes] = useState('30');
  const [startPage, setStartPage] = useState('');
  const [endPage, setEndPage] = useState('');
  const total = (sessions ?? []).filter((s) => s.state === 'finished').reduce((a, s) => a + s.activeMs, 0);

  return (
    <section className="card">
      <div className="card-title">
        <h2>Sesiones de lectura</h2>
        <button className="btn sm" onClick={() => setOpen(true)}>
          <Plus size={14} /> Registrar sesión pasada
        </button>
      </div>
      {!sessions ? (
        <Skeleton height={100} />
      ) : sessions.length === 0 ? (
        <p className="muted small">Aún no hay sesiones. Usa «Iniciar sesión» para cronometrar tu lectura.</p>
      ) : (
        <>
          <p className="small muted" style={{ marginBottom: 'var(--space-3)' }}>
            Tiempo total: <strong>{formatDuration(total)}</strong> en {sessions.length} sesiones
          </p>
          <div className="list">
            {sessions.map((s) => (
              <div key={s.id} className="list-item">
                <Clock size={16} className="faint" />
                <div className="grow">
                  <div className="small">{formatDate(s.startedAt, { dateStyle: 'medium', timeStyle: 'short' })}</div>
                  <div className="xs faint">
                    {s.state !== 'finished' ? (s.state === 'active' ? 'En curso' : 'En pausa') : formatDuration(s.activeMs)}
                    {s.startPage != null && s.endPage != null && ` · págs. ${s.startPage}–${s.endPage}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Registrar sesión pasada"
        footer={
          <>
            <button className="btn ghost" onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button
              className="btn primary"
              onClick={async () => {
                const ok = await run(
                  () =>
                    logPastSession({
                      bookId: view.book.id,
                      date,
                      minutes: Number(minutes),
                      startPage: startPage ? Number(startPage) : undefined,
                      endPage: endPage ? Number(endPage) : undefined
                    }).then(() => true),
                  'Sesión registrada'
                );
                if (ok) setOpen(false);
              }}
            >
              Guardar
            </button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Fecha y hora">{(id) => <input id={id} type="datetime-local" className="input" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
          <Field label="Minutos">{(id) => <input id={id} className="input" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />}</Field>
          <Field label="Página inicial">{(id) => <input id={id} className="input" inputMode="numeric" value={startPage} onChange={(e) => setStartPage(e.target.value)} />}</Field>
          <Field label="Página final">{(id) => <input id={id} className="input" inputMode="numeric" value={endPage} onChange={(e) => setEndPage(e.target.value)} />}</Field>
        </div>
        <p className="xs faint" style={{ marginTop: 'var(--space-3)' }}>
          Solo añade la sesión a tus estadísticas; no cambia tu progreso.
        </p>
      </Modal>
    </section>
  );
}

export default function BookPage() {
  const { id = '', tab = '' } = useParams();
  const lib = useLibrary();
  const view = lib.byId.get(id);
  const navigate = useNavigate();
  const { run } = useAppState();
  const [completeOpen, setCompleteOpen] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);

  if (lib.loading) return <Skeleton height={400} />;
  if (!view)
    return (
      <EmptyState icon={<BookMarked />} title="Libro no encontrado" action={<Link className="btn" to="/biblioteca">Ir a la biblioteca</Link>}>
        Puede que se haya eliminado.
      </EmptyState>
    );

  const b = view.book;
  const status = view.progress?.status ?? 'pending';
  const last = view.sections.find((s) => s.id === view.progress?.lastCompletedSectionId);
  const current = view.sections.find((s) => s.id === view.progress?.currentSectionId);

  return (
    <div data-theme={b.themeId} style={b.themeId ? { color: 'var(--c-text)' } : undefined}>
      <TopBar
        title={b.title}
        back="/biblioteca"
        actions={
          <Link to={`/libro/${id}/editar`} className="icon-btn" aria-label="Editar libro">
            <Pencil size={18} />
          </Link>
        }
      />
      <section className="card">
        <div className="hero">
          <BookCover book={b} authors={view.authors} eager />
          <div className="stack" style={{ minWidth: 0 }}>
            <div className="row wrap" style={{ gap: 6 }}>
              {b.isDemo && <DemoBadge />}
              <SpoilerShield compact />
            </div>
            <h2 className="title-serif" style={{ fontSize: 'var(--text-3xl)', lineHeight: 1.05 }}>
              {b.title}
            </h2>
            <p className="muted">
              {view.authors.join(', ') || 'Autor desconocido'}
              {view.series && ` · ${view.series.name}${b.seriesOrder != null ? ` #${b.seriesOrder}` : ''}`}
            </p>
            <div className="row wrap">
              <select
                className="select"
                style={{ width: 'auto', minHeight: 38 }}
                aria-label="Estado de lectura"
                value={status}
                onChange={(e) => run(() => setStatus(id, e.target.value as ReadingStatus), 'Estado actualizado')}
              >
                {(Object.keys(STATUS_LABEL) as ReadingStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
              <button className={`icon-btn ${b.favorite ? 'active' : ''}`} aria-pressed={b.favorite} aria-label="Favorito" onClick={() => toggleFavorite(id)}>
                <Heart size={20} fill={b.favorite ? 'currentColor' : 'none'} />
              </button>
              <StarRating value={b.rating} onChange={(r) => setRating(id, r)} size={18} />
            </div>
            <div className="stack" style={{ gap: 6 }}>
              <div className="row between small">
                <span className="muted">Progreso</span>
                <span className="tabular">{view.percent}%</span>
              </div>
              <ProgressBar value={view.percent} large />
            </div>
            <dl className="kv">
              <dt>Último completado</dt>
              <dd>{last ? sectionLabel(last) : 'Ninguno'}</dd>
              <dt>Leyendo</dt>
              <dd>{current ? sectionLabel(current) : '—'}</dd>
              {view.progress?.currentPage != null && (
                <>
                  <dt>Página</dt>
                  <dd className="tabular">
                    {view.progress.currentPage}
                    {view.edition?.pageCount ? ` / ${view.edition.pageCount}` : ''}
                  </dd>
                </>
              )}
              {view.progress?.audioPositionMin != null && (
                <>
                  <dt>Audio</dt>
                  <dd>{formatDuration(view.progress.audioPositionMin * 60000)}</dd>
                </>
              )}
              {view.progress?.lastActivityAt && (
                <>
                  <dt>Actividad</dt>
                  <dd>{formatRelative(view.progress.lastActivityAt)}</dd>
                </>
              )}
            </dl>
          </div>
        </div>
        <div className="row wrap" style={{ marginTop: 'var(--space-5)' }}>
          <button
            className="btn primary"
            onClick={() =>
              run(async () => {
                await startSession(id);
                navigate('/sesion');
              })
            }
          >
            <Play size={18} /> Iniciar sesión
          </button>
          <button className="btn" onClick={() => setCompleteOpen(true)}>
            <CheckCircle2 size={18} /> Completar capítulo
          </button>
          <button className="btn" onClick={() => setProgressOpen(true)}>
            <TrendingUp size={18} /> Registrar progreso
          </button>
          <Link className="btn ghost" to={`/companero?libro=${id}`}>
            <Sparkles size={18} /> Preguntar a la IA
          </Link>
          <button
            className="btn ghost"
            onClick={() =>
              run(async () => {
                const data = await exportBook(id);
                downloadText(`codex-libro-${safeFilename(b.title)}.json`, JSON.stringify(data, null, 2), 'application/json');
              }, 'Libro exportado')
            }
          >
            <Download size={18} /> Exportar
          </button>
          <CoverButton view={view} />
        </div>
      </section>

      <nav className="tabs" aria-label="Secciones del libro">
        {TABS.map((t) => (
          <NavLink key={t.key} to={`/libro/${id}${t.key ? `/${t.key}` : ''}`} end className={({ isActive }) => (isActive ? 'active' : '')}>
            {t.label}
          </NavLink>
        ))}
      </nav>

      {tab === '' && <Overview view={view} />}
      {tab === 'capitulos' && <Chapters view={view} />}
      {tab === 'codice' && <CodexTab view={view} />}
      {tab === 'notas' && <NotesTab view={view} />}
      {tab === 'sesiones' && <SessionsTab view={view} />}

      <CompleteChapterDialog view={view} open={completeOpen} onClose={() => setCompleteOpen(false)} />
      <ProgressDialog view={view} open={progressOpen} onClose={() => setProgressOpen(false)} />
    </div>
  );
}
