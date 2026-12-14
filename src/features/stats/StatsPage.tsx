import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BarChart3, Download, Plus, Target, Trash2 } from 'lucide-react';
import { db } from '../../db/db';
import { EmptyState, Field, PageHeader, ProgressBar, Skeleton } from '../../components/ui';
import { Modal } from '../../components/ui/Modal';
import { GENRE_LABEL } from '../../domain/labels';
import type { ReadingGoal } from '../../domain/types';
import {
  activityDays,
  averageRating,
  booksPerYear,
  completedInYear,
  currentStreak,
  genreDistribution,
  goalProgress,
  longestStreak,
  minutesByMonth,
  pagesByMonth,
  seriesProgress,
  topAuthors,
  withoutDemo
} from '../../domain/stats';
import { formatDuration, localDay, stamp } from '../../domain/util';
import { booksCsv, downloadText, sessionsCsv } from '../../services/backup/exporters';
import { useAppState } from '../../app/AppState';

const MONTHS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const METRIC_LABEL: Record<ReadingGoal['metric'], string> = { books: 'libros', pages: 'páginas', minutes: 'minutos' };

function Bars({ values, unit }: { values: number[]; unit: string }) {
  const max = Math.max(1, ...values);
  return (
    <div className="bars" role="img" aria-label={`Distribución mensual: ${values.map((v, i) => `${MONTHS[i]} ${v} ${unit}`).join(', ')}`}>
      {values.map((v, i) => (
        <div className="bar" key={i} title={`${v} ${unit}`}>
          <div className={`fill ${v === 0 ? 'zero' : ''}`} style={{ height: `${(v / max) * 100}%` }} />
          <span className="lbl">{MONTHS[i]}</span>
        </div>
      ))}
    </div>
  );
}

function Heatmap({ days }: { days: Map<string, { pages: number; minutes: number }> }) {
  const cells = useMemo(() => {
    const out: { day: string; level: number; label: string }[] = [];
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - 364 - start.getDay());
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const key = localDay(d);
      const a = days.get(key);
      const score = a ? a.pages + a.minutes : 0;
      const level = !a ? 0 : score === 0 ? 1 : score < 20 ? 1 : score < 50 ? 2 : score < 100 ? 3 : 4;
      out.push({ day: key, level, label: a ? `${key}: ${a.pages} págs., ${a.minutes} min` : `${key}: sin lectura` });
    }
    return out;
  }, [days]);
  return (
    <div className="heatmap" role="img" aria-label="Calendario de actividad del último año">
      {cells.map((c) => (
        <span key={c.day} data-l={c.level} title={c.label} />
      ))}
    </div>
  );
}

export default function StatsPage() {
  const { run, confirm } = useAppState();
  const [year, setYear] = useState(new Date().getFullYear());
  const [goalOpen, setGoalOpen] = useState(false);
  const [gMetric, setGMetric] = useState<ReadingGoal['metric']>('books');
  const [gTarget, setGTarget] = useState('12');
  const [gMonth, setGMonth] = useState('');

  const data = useLiveQuery(async () => {
    const [books, progress, log, sessions, series, goals, authors] = await Promise.all([
      db.books.toArray(),
      db.progress.toArray(),
      db.progressLog.toArray(),
      db.sessions.toArray(),
      db.series.toArray(),
      db.goals.toArray(),
      db.authors.toArray()
    ]);
    return {
      books: withoutDemo(books),
      progress: withoutDemo(progress),
      log: withoutDemo(log),
      sessions: withoutDemo(sessions),
      series: withoutDemo(series),
      goals: withoutDemo(goals),
      authorNames: new Map(authors.map((a) => [a.id, a.name]))
    };
  }, []);

  const computed = useMemo(() => {
    if (!data) return undefined;
    const days = activityDays(data.log, data.sessions);
    const daySet = new Set(days.keys());
    const yearLog = data.log.filter((e) => new Date(e.at).getFullYear() === year);
    const yearSessions = data.sessions.filter((s) => s.state === 'finished' && new Date(s.startedAt).getFullYear() === year);
    const pagesYear = yearLog.reduce((a, e) => a + e.pagesDelta, 0);
    const today = new Date();
    const daysElapsed = year === today.getFullYear() ? Math.max(1, Math.ceil((today.getTime() - new Date(year, 0, 1).getTime()) / 86400000)) : 365;
    return {
      days,
      streak: currentStreak(daySet),
      longest: longestStreak(daySet),
      completed: completedInYear(data.progress, year).length,
      pagesYear,
      minutesYear: Math.round(yearSessions.reduce((a, s) => a + s.activeMs, 0) / 60000),
      sessionsYear: yearSessions.length,
      avgPagesDay: pagesYear / daysElapsed,
      pagesMonth: pagesByMonth(data.log, year),
      minutesMonth: minutesByMonth(data.sessions, year),
      perYear: booksPerYear(data.progress),
      genres: genreDistribution(data.books, data.progress),
      authors: topAuthors(data.books, data.progress, data.authorNames),
      rating: averageRating(data.books),
      series: seriesProgress(data.books, data.progress, data.series),
      years: Array.from(new Set([today.getFullYear(), ...data.log.map((e) => new Date(e.at).getFullYear()), ...data.sessions.map((s) => new Date(s.startedAt).getFullYear())])).sort((a, b) => b - a)
    };
  }, [data, year]);

  const hasData = !!data && (data.log.length > 0 || data.sessions.length > 0 || data.progress.some((p) => p.finishedAt));

  return (
    <div>
      <PageHeader
        eyebrow="Estadísticas"
        title="Tu año lector"
        actions={
          <>
            {computed && (
              <select className="select" style={{ width: 'auto' }} aria-label="Año" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                {computed.years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}
            <button className="btn ghost" onClick={() => run(async () => downloadText(`codex-libros-${localDay(new Date())}.csv`, await booksCsv(), 'text/csv'), 'CSV de libros exportado')}>
              <Download size={16} /> Libros CSV
            </button>
            <button className="btn ghost" onClick={() => run(async () => downloadText(`codex-sesiones-${localDay(new Date())}.csv`, await sessionsCsv(), 'text/csv'), 'CSV de sesiones exportado')}>
              <Download size={16} /> Sesiones CSV
            </button>
          </>
        }
      >
        <p className="small faint">Calculadas solo con tus registros reales. Los datos de demostración nunca se incluyen.</p>
      </PageHeader>

      {!data || !computed ? (
        <Skeleton height={400} />
      ) : (
        <div className="stack lg">
          <section className="card">
            <div className="card-title">
              <h2>
                <Target size={14} style={{ verticalAlign: '-2px' }} /> Objetivos
              </h2>
              <button className="btn sm" onClick={() => setGoalOpen(true)}>
                <Plus size={14} /> Nuevo objetivo
              </button>
            </div>
            {data.goals.filter((g) => g.year === year).length === 0 ? (
              <p className="small muted">Sin objetivos para {year}. Define uno anual o mensual de libros, páginas o minutos.</p>
            ) : (
              <div className="stack">
                {data.goals
                  .filter((g) => g.year === year)
                  .sort((a, b) => (a.month ?? 0) - (b.month ?? 0))
                  .map((g) => {
                    const done = goalProgress(g, data);
                    return (
                      <div key={g.id} className="stack" style={{ gap: 6 }}>
                        <div className="row between small">
                          <span>
                            {g.month ? new Intl.DateTimeFormat('es', { month: 'long' }).format(new Date(g.year, g.month - 1)) : `Año ${g.year}`} · {g.target} {METRIC_LABEL[g.metric]}
                          </span>
                          <span className="row">
                            <span className="tabular">
                              {done}/{g.target}
                              {done >= g.target ? ' ✓' : ''}
                            </span>
                            <button
                              className="icon-btn"
                              style={{ width: 32, height: 32 }}
                              aria-label="Eliminar objetivo"
                              onClick={async () => {
                                if (await confirm({ title: 'Eliminar objetivo', message: 'Se eliminará este objetivo.', confirmLabel: 'Eliminar', danger: true })) await db.goals.delete(g.id);
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </span>
                        </div>
                        <ProgressBar value={(done / g.target) * 100} />
                      </div>
                    );
                  })}
              </div>
            )}
          </section>

          {!hasData ? (
            <EmptyState icon={<BarChart3 />} title="Todavía no hay datos suficientes">
              Registra páginas, capítulos o sesiones de lectura y aquí aparecerán tus estadísticas reales.
            </EmptyState>
          ) : (
            <>
              <div className="grid stats">
                {[
                  { label: `Libros completados en ${year}`, value: computed.completed },
                  { label: 'Páginas leídas', value: computed.pagesYear.toLocaleString('es') },
                  { label: 'Tiempo de lectura', value: computed.minutesYear ? formatDuration(computed.minutesYear * 60000) : '0 min' },
                  { label: 'Sesiones completadas', value: computed.sessionsYear },
                  { label: 'Promedio páginas/día', value: computed.avgPagesDay.toFixed(1) },
                  { label: 'Racha actual', value: `${computed.streak} días` },
                  { label: 'Racha más larga', value: `${computed.longest} días` },
                  { label: 'Valoración media', value: computed.rating ? `${computed.rating.toFixed(1)} ★` : '—' }
                ].map((s) => (
                  <div key={s.label} className="stat">
                    <div className="value">{s.value}</div>
                    <div className="label">{s.label}</div>
                  </div>
                ))}
              </div>

              <section className="card">
                <div className="card-title">
                  <h2>Actividad del último año</h2>
                </div>
                <Heatmap days={computed.days} />
              </section>

              <div className="grid cols-2">
                <section className="card">
                  <div className="card-title">
                    <h2>Páginas por mes · {year}</h2>
                  </div>
                  <Bars values={computed.pagesMonth} unit="páginas" />
                </section>
                <section className="card">
                  <div className="card-title">
                    <h2>Minutos por mes · {year}</h2>
                  </div>
                  <Bars values={computed.minutesMonth} unit="minutos" />
                </section>
              </div>

              <div className="grid cols-3">
                <section className="card">
                  <div className="card-title">
                    <h2>Libros por año</h2>
                  </div>
                  {computed.perYear.length === 0 ? (
                    <p className="small muted">Sin libros completados.</p>
                  ) : (
                    <div className="stack">
                      {computed.perYear.map((y) => (
                        <div key={y.year} className="hbar">
                          <span>{y.year}</span>
                          <ProgressBar value={(y.count / Math.max(...computed.perYear.map((p) => p.count))) * 100} />
                          <span className="tabular">{y.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
                <section className="card">
                  <div className="card-title">
                    <h2>Géneros</h2>
                  </div>
                  {computed.genres.length === 0 ? (
                    <p className="small muted">Asigna géneros a tus libros.</p>
                  ) : (
                    <div className="stack">
                      {computed.genres.map((g) => (
                        <div key={g.genre} className="hbar">
                          <span className="truncate">{GENRE_LABEL[g.genre]}</span>
                          <ProgressBar value={(g.count / computed.genres[0].count) * 100} />
                          <span className="tabular">{g.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
                <section className="card">
                  <div className="card-title">
                    <h2>Autores más leídos</h2>
                  </div>
                  {computed.authors.length === 0 ? (
                    <p className="small muted">Completa libros para ver este ranking.</p>
                  ) : (
                    <ol className="stack small" style={{ margin: 0, paddingLeft: 18 }}>
                      {computed.authors.map((a) => (
                        <li key={a.name}>
                          {a.name} <span className="faint">· {a.count}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>

              {computed.series.length > 0 && (
                <section className="card">
                  <div className="card-title">
                    <h2>Progreso de sagas</h2>
                  </div>
                  <div className="stack">
                    {computed.series.map((s) => (
                      <div key={s.series.id} className="hbar">
                        <span className="truncate">{s.series.name}</span>
                        <ProgressBar value={(s.completed / s.total) * 100} />
                        <span className="tabular">
                          {s.completed}/{s.total}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="xs faint" style={{ marginTop: 'var(--space-3)' }}>
                    Cuenta los libros de la saga que tienes en tu biblioteca.
                  </p>
                </section>
              )}
            </>
          )}
        </div>
      )}

      <Modal
        open={goalOpen}
        onClose={() => setGoalOpen(false)}
        title={`Nuevo objetivo · ${year}`}
        footer={
          <>
            <button className="btn ghost" onClick={() => setGoalOpen(false)}>
              Cancelar
            </button>
            <button
              className="btn primary"
              onClick={async () => {
                const target = Number(gTarget);
                const ok = await run(async () => {
                  if (!(target > 0)) throw new Error('El objetivo debe ser mayor que cero');
                  const month = gMonth ? Number(gMonth) : undefined;
                  const existing = (await db.goals.where('year').equals(year).toArray()).find((g) => !g.isDemo && g.metric === gMetric && g.month === month);
                  if (existing) await db.goals.update(existing.id, { target, updatedAt: new Date().toISOString(), rev: existing.rev + 1 });
                  else await db.goals.add(stamp({ year, month, metric: gMetric, target }) as ReadingGoal);
                  return true;
                }, 'Objetivo guardado');
                if (ok) setGoalOpen(false);
              }}
            >
              Guardar
            </button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Métrica">
            {(id) => (
              <select id={id} className="select" value={gMetric} onChange={(e) => setGMetric(e.target.value as ReadingGoal['metric'])}>
                <option value="books">Libros completados</option>
                <option value="pages">Páginas</option>
                <option value="minutes">Minutos de lectura</option>
              </select>
            )}
          </Field>
          <Field label="Periodo">
            {(id) => (
              <select id={id} className="select" value={gMonth} onChange={(e) => setGMonth(e.target.value)}>
                <option value="">Todo el año</option>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {new Intl.DateTimeFormat('es', { month: 'long' }).format(new Date(year, i))}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Meta">{(id) => <input id={id} className="input" inputMode="numeric" value={gTarget} onChange={(e) => setGTarget(e.target.value)} />}</Field>
        </div>
      </Modal>
    </div>
  );
}
