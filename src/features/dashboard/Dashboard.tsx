import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookMarked,
  BookOpen,
  CheckCircle2,
  Clock,
  Feather,
  FlaskConical,
  Library,
  Play,
  Plus,
  Search,
  Sparkles,
  StickyNote,
  Users
} from 'lucide-react';
import { db } from '../../db/db';
import { useLibrary, usePrefs, type BookView } from '../../hooks/useData';
import { BookCover, DemoBadge, EmptyState, ProgressBar, Skeleton } from '../../components/ui';
import { Logo } from '../../components/layout/AppShell';
import { STATUS_LABEL } from '../../domain/labels';
import { estimateRemainingMs, sectionLabel } from '../../domain/progress';
import { activityDays, currentStreak, goalProgress, withoutDemo } from '../../domain/stats';
import { formatDuration, formatRelative } from '../../domain/util';
import { CompleteChapterDialog } from '../book/ProgressDialogs';
import { startSession } from '../../repositories/sessions';
import { useAppState } from '../../app/AppState';

/** Libro "actual": el leído más recientemente entre los que están en curso. */
export function pickCurrent(views: BookView[], showDemo: boolean): BookView | undefined {
  const reading = views.filter(
    (v) => (v.progress?.status === 'reading' || v.progress?.status === 'rereading') && (showDemo || !v.book.isDemo)
  );
  const personal = reading.filter((v) => !v.book.isDemo);
  const pool = personal.length ? personal : reading;
  return pool.sort((a, b) => (b.progress?.lastActivityAt ?? '').localeCompare(a.progress?.lastActivityAt ?? ''))[0];
}

function ContinueReading({ view }: { view: BookView }) {
  const navigate = useNavigate();
  const { run } = useAppState();
  const [completeOpen, setCompleteOpen] = useState(false);
  const sessions = useLiveQuery(() => db.sessions.where('bookId').equals(view.book.id).toArray(), [view.book.id]) ?? [];
  const last = view.sections.find((s) => s.id === view.progress?.lastCompletedSectionId);
  const current = view.sections.find((s) => s.id === view.progress?.currentSectionId);
  const lastSession = sessions.filter((s) => s.state === 'finished').sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  const remaining = estimateRemainingMs(view.progress, view.edition, sessions);

  return (
    <section className="card" aria-labelledby="continue-title">
      <div className="card-title">
        <h2 id="continue-title">Continuar leyendo</h2>
        {view.book.isDemo && <DemoBadge />}
      </div>
      <div className="hero">
        <Link to={`/libro/${view.book.id}`} aria-label={`Abrir ${view.book.title}`}>
          <BookCover book={view.book} authors={view.authors} eager />
        </Link>
        <div className="stack" style={{ minWidth: 0 }}>
          <div>
            <h2>{view.book.title}</h2>
            <p className="muted small">
              {view.authors.join(', ') || 'Autor desconocido'}
              {view.series && (
                <>
                  {' · '}
                  {view.series.name}
                  {view.book.seriesOrder != null && ` #${view.book.seriesOrder}`}
                </>
              )}
            </p>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <div className="row between small">
              <span className="muted">{STATUS_LABEL[view.progress?.status ?? 'reading']}</span>
              <span className="tabular">{view.percent}%</span>
            </div>
            <ProgressBar value={view.percent} large label={`Progreso de ${view.book.title}`} />
          </div>
          <dl className="kv">
            <dt>Leyendo</dt>
            <dd>{current ? sectionLabel(current) : '—'}</dd>
            <dt>Último completado</dt>
            <dd>{last ? sectionLabel(last) : 'Ninguno todavía'}</dd>
            {view.progress?.currentPage != null && (
              <>
                <dt>Página</dt>
                <dd className="tabular">
                  {view.progress.currentPage}
                  {view.edition?.pageCount ? ` / ${view.edition.pageCount}` : ''}
                </dd>
              </>
            )}
            <dt>Última sesión</dt>
            <dd>{lastSession ? `${formatRelative(lastSession.startedAt)} · ${formatDuration(lastSession.activeMs)}` : 'Sin sesiones registradas'}</dd>
            {remaining != null && (
              <>
                <dt>Restante</dt>
                <dd>≈ {formatDuration(remaining)} según tu ritmo</dd>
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
              await startSession(view.book.id);
              navigate('/sesion');
            })
          }
        >
          <Play size={18} /> Iniciar sesión
        </button>
        <button className="btn" onClick={() => setCompleteOpen(true)}>
          <CheckCircle2 size={18} /> Completar capítulo
        </button>
        <Link className="btn ghost" to={`/libro/${view.book.id}`}>
          Abrir libro
        </Link>
      </div>
      <CompleteChapterDialog view={view} open={completeOpen} onClose={() => setCompleteOpen(false)} />
    </section>
  );
}

function Summary() {
  const data = useLiveQuery(async () => {
    const [progress, log, sessions, goals] = await Promise.all([db.progress.toArray(), db.progressLog.toArray(), db.sessions.toArray(), db.goals.toArray()]);
    return { progress: withoutDemo(progress), log: withoutDemo(log), sessions: withoutDemo(sessions), goals: withoutDemo(goals) };
  }, []);
  if (!data) return <Skeleton height={140} />;

  const year = new Date().getFullYear();
  const month = new Date().getMonth();
  const days = activityDays(data.log, data.sessions);
  const pages = data.log.reduce((a, e) => a + e.pagesDelta, 0);
  const pagesThisMonth = data.log.filter((e) => new Date(e.at).getFullYear() === year && new Date(e.at).getMonth() === month).reduce((a, e) => a + e.pagesDelta, 0);
  const ms = data.sessions.filter((s) => s.state === 'finished').reduce((a, s) => a + s.activeMs, 0);
  const annual = data.goals.find((g) => g.year === year && g.month == null && g.metric === 'books');
  const annualDone = annual ? goalProgress(annual, data) : 0;

  const stats = [
    { label: 'Completados', value: data.progress.filter((p) => p.status === 'completed').length },
    { label: 'En progreso', value: data.progress.filter((p) => p.status === 'reading' || p.status === 'rereading').length },
    { label: 'Pendientes', value: data.progress.filter((p) => p.status === 'pending').length },
    { label: 'Páginas leídas', value: pages.toLocaleString('es') },
    { label: 'Tiempo de lectura', value: ms ? formatDuration(ms) : '0 min' },
    { label: 'Racha actual', value: `${currentStreak(new Set(days.keys()))} d` },
    { label: `Páginas en ${new Intl.DateTimeFormat('es', { month: 'long' }).format(new Date())}`, value: pagesThisMonth.toLocaleString('es') },
    { label: `Objetivo ${year}`, value: annual ? `${annualDone}/${annual.target}` : '—' }
  ];

  return (
    <section className="card" aria-labelledby="summary-title">
      <div className="card-title">
        <h2 id="summary-title">Resumen personal</h2>
        <Link to="/estadisticas" className="small">
          Ver estadísticas
        </Link>
      </div>
      <div className="grid stats">
        {stats.map((s) => (
          <div className="stat" key={s.label}>
            <div className="value">{s.value}</div>
            <div className="label">{s.label}</div>
          </div>
        ))}
      </div>
      {annual ? (
        <div style={{ marginTop: 'var(--space-4)' }}>
          <ProgressBar value={(annualDone / annual.target) * 100} label="Objetivo anual" />
        </div>
      ) : (
        <p className="small faint" style={{ marginTop: 'var(--space-3)' }}>
          Sin objetivo anual. <Link to="/estadisticas">Configúralo</Link>. Las cifras excluyen siempre los datos de demostración.
        </p>
      )}
    </section>
  );
}

function RecentActivity({ showDemo }: { showDemo: boolean }) {
  const items = useLiveQuery(async () => {
    const [history, journal, log, books, sections] = await Promise.all([
      db.history.orderBy('at').reverse().limit(30).toArray(),
      db.journal.orderBy('createdAt').reverse().limit(10).toArray(),
      db.progressLog.orderBy('at').reverse().limit(30).toArray(),
      db.books.toArray(),
      db.sections.toArray()
    ]);
    const title = new Map(books.map((b) => [b.id, b.title]));
    const label = new Map(sections.map((s) => [s.id, s.label]));
    const list: { at: string; text: string; icon: 'book' | 'journal' | 'progress'; demo?: boolean }[] = [];
    for (const h of history) if (h.summary && h.table !== 'journal') list.push({ at: h.at, text: h.summary, icon: 'book', demo: h.isDemo });
    for (const j of journal) list.push({ at: j.createdAt, text: `Diario: ${j.title ?? j.body.slice(0, 60)}`, icon: 'journal', demo: j.isDemo });
    for (const l of log) {
      if (l.kind === 'section' && l.lastCompletedSectionId)
        list.push({ at: l.at, text: `${label.get(l.lastCompletedSectionId) ?? 'Sección'} completado · ${title.get(l.bookId) ?? ''}`, icon: 'progress', demo: l.isDemo });
      if (l.kind === 'page' && l.pagesDelta > 0) list.push({ at: l.at, text: `+${l.pagesDelta} páginas · ${title.get(l.bookId) ?? ''}`, icon: 'progress', demo: l.isDemo });
    }
    return list.sort((a, b) => b.at.localeCompare(a.at));
  }, []);
  const visible = (items ?? []).filter((i) => showDemo || !i.demo).slice(0, 7);

  return (
    <section className="card" aria-labelledby="activity-title">
      <div className="card-title">
        <h2 id="activity-title">Actividad reciente</h2>
      </div>
      {!items ? (
        <Skeleton height={100} />
      ) : visible.length === 0 ? (
        <p className="muted small">Aún no hay actividad. Registra tu progreso o escribe en el diario.</p>
      ) : (
        <div className="timeline">
          {visible.map((i, idx) => (
            <div className="activity-item" key={idx}>
              <span className="dot" aria-hidden>
                {i.icon === 'journal' ? <Feather size={14} /> : i.icon === 'progress' ? <CheckCircle2 size={14} /> : <Library size={14} />}
              </span>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="truncate">{i.text}</div>
                <div className="xs faint">
                  {formatRelative(i.at)} {i.demo && '· demo'}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function QuickActions({ current }: { current?: BookView }) {
  const navigate = useNavigate();
  const { run } = useAppState();
  const [completeOpen, setCompleteOpen] = useState(false);
  const q = current ? `?libro=${current.book.id}` : '';
  return (
    <section className="card" aria-labelledby="qa-title">
      <div className="card-title">
        <h2 id="qa-title">Acciones rápidas</h2>
      </div>
      <div className="quick-actions">
        <button
          className="quick-action"
          onClick={() =>
            current
              ? run(async () => {
                  await startSession(current.book.id);
                  navigate('/sesion');
                })
              : navigate('/lectura')
          }
        >
          <Play size={20} /> Iniciar sesión
        </button>
        <button className="quick-action" onClick={() => (current ? setCompleteOpen(true) : navigate('/lectura'))}>
          <CheckCircle2 size={20} /> Completar capítulo
        </button>
        <Link className="quick-action" to={`/companero${q}`}>
          <Sparkles size={20} /> Preguntar a la IA
        </Link>
        <Link className="quick-action" to={`/diario/nuevo?tipo=theory${current ? `&libro=${current.book.id}` : ''}`}>
          <FlaskConical size={20} /> Registrar teoría
        </Link>
        <Link className="quick-action" to={`/diario/nuevo?tipo=note${current ? `&libro=${current.book.id}` : ''}`}>
          <StickyNote size={20} /> Añadir nota
        </Link>
        <Link className="quick-action" to={`/codice?tipo=character${current ? `&libro=${current.book.id}` : ''}`}>
          <Users size={20} /> Consultar personajes
        </Link>
        <Link className="quick-action" to="/biblioteca/nuevo">
          <Plus size={20} /> Añadir libro
        </Link>
        <Link className="quick-action" to="/buscar">
          <Search size={20} /> Buscar
        </Link>
      </div>
      <CompleteChapterDialog view={current} open={completeOpen} onClose={() => setCompleteOpen(false)} />
    </section>
  );
}

function Welcome() {
  const { run } = useAppState();
  return (
    <section className="card" style={{ padding: 'var(--space-8) var(--space-5)' }}>
      <div className="empty" style={{ padding: 0 }}>
        <Logo size={72} />
        <h3 className="display" style={{ fontSize: 'var(--text-2xl)' }}>
          The Reading Codex
        </h3>
        <p className="editorial" style={{ fontStyle: 'italic' }}>
          Cada libro abre un universo.
        </p>
        <p>Tu biblioteca está vacía. Añade tu primer libro o explora la app con un universo ficticio de demostración (podrás eliminarlo cuando quieras).</p>
        <div className="row wrap" style={{ justifyContent: 'center' }}>
          <Link to="/biblioteca/nuevo" className="btn primary">
            <Plus size={18} /> Añadir mi primer libro
          </Link>
          <button className="btn" onClick={() => run(async () => (await import('../../repositories/demo')).seedDemo(), 'Datos de demostración cargados')}>
            <BookMarked size={18} /> Cargar demostración
          </button>
        </div>
        <p className="xs faint">Tus datos se guardan solo en este dispositivo. Exporta copias de seguridad desde Configuración.</p>
      </div>
    </section>
  );
}

export function Dashboard() {
  const lib = useLibrary();
  const prefs = usePrefs();
  const current = useMemo(() => pickCurrent(lib.views, prefs.showDemo), [lib.views, prefs.showDemo]);
  const greeting = useMemo(() => {
    const h = new Date().getHours();
    return h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
  }, []);

  return (
    <div className="stack lg">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div className="stack" style={{ gap: 6 }}>
          <div className="eyebrow">{greeting}</div>
          <h1>Tu biblioteca</h1>
        </div>
        <div className="row">
          <Link to="/buscar" className="icon-btn" aria-label="Búsqueda global">
            <Search size={20} />
          </Link>
          <Link to="/biblioteca/nuevo" className="btn primary sm">
            <Plus size={16} /> Añadir libro
          </Link>
        </div>
      </header>

      {lib.loading ? (
        <Skeleton height={260} />
      ) : lib.views.length === 0 ? (
        <Welcome />
      ) : current ? (
        <ContinueReading view={current} />
      ) : (
        <section className="card">
          <EmptyState
            icon={<BookOpen />}
            title="Ningún libro en curso"
            action={
              <Link to="/biblioteca" className="btn">
                Elegir un libro
              </Link>
            }
          >
            Elige un libro de tu biblioteca y márcalo como «Leyendo» para verlo aquí.
          </EmptyState>
        </section>
      )}

      {lib.views.length > 0 && <QuickActions current={current} />}

      <div className="grid cols-2">
        <Summary />
        <RecentActivity showDemo={prefs.showDemo} />
      </div>

      <p className="xs faint" style={{ textAlign: 'center' }}>
        <Clock size={12} style={{ verticalAlign: '-2px' }} /> Datos guardados localmente en este navegador.
      </p>
    </div>
  );
}
