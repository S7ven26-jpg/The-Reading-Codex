import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircle2, HelpCircle, Pause, Play, Square, StickyNote, Trash2 } from 'lucide-react';
import { db } from '../../db/db';
import { TopBar } from '../../components/layout/AppShell';
import { BookCover, EmptyState, Field } from '../../components/ui';
import { Modal } from '../../components/ui/Modal';
import { useLibrary, useNow } from '../../hooks/useData';
import { useAppState } from '../../app/AppState';
import { nextSection, readingUnits, sectionLabel, sessionElapsedMs } from '../../domain/progress';
import { discardSession, finishSession, getOpenSession, pauseSession, resumeSession } from '../../repositories/sessions';
import { createEntry } from '../../repositories/journal';
import type { JournalEntryType } from '../../domain/types';

function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h > 0 ? `${h}:` : ''}${String(m).padStart(h > 0 ? 2 : 1, '0')}:${String(sec).padStart(2, '0')}`;
}

export default function SessionPage() {
  const session = useLiveQuery(async () => (await getOpenSession()) ?? null, []);
  const lib = useLibrary();
  const navigate = useNavigate();
  const { run, confirm } = useAppState();
  const now = useNow(1000, session?.state === 'active');
  const [finishOpen, setFinishOpen] = useState(false);
  const [quick, setQuick] = useState('');
  const [quickType, setQuickType] = useState<JournalEntryType>('note');
  const [endPage, setEndPage] = useState('');
  const [completedId, setCompletedId] = useState('');
  const [notes, setNotes] = useState('');
  const [apply, setApply] = useState(true);
  const view = session ? lib.byId.get(session.bookId) : undefined;
  const questions = useLiveQuery(
    async () => (session ? (await db.journal.where('bookId').equals(session.bookId).toArray()).filter((e) => e.type === 'question').slice(-3) : []),
    [session?.bookId]
  );

  useEffect(() => {
    if (!finishOpen || !view) return;
    setEndPage(view.progress?.currentPage != null ? String(view.progress.currentPage) : '');
    setCompletedId('');
    setApply(true);
  }, [finishOpen, view]);

  if (session === undefined || lib.loading) return null;
  if (!session || !view)
    return (
      <div>
        <TopBar title="Sesión de lectura" back="/" />
        <EmptyState icon={<Play />} title="No hay ninguna sesión abierta" action={<Link className="btn primary" to="/lectura">Elegir libro</Link>}>
          Inicia una sesión desde un libro para cronometrar tu lectura.
        </EmptyState>
      </div>
    );

  const elapsed = sessionElapsedMs(session, now);
  const last = view.sections.find((s) => s.id === view.progress?.lastCompletedSectionId);
  const next = nextSection(view.sections, view.progress?.lastCompletedSectionId);
  const units = readingUnits(view.sections);
  const lastIdx = units.findIndex((u) => u.id === last?.id);
  const candidates = units.slice(lastIdx + 1);

  const saveQuick = async () => {
    if (!quick.trim()) return;
    await run(
      () => createEntry({ type: quickType, bookId: view.book.id, sectionId: view.progress?.currentSectionId, body: quick, tags: [], favorite: false }, { isDemo: view.book.isDemo }),
      'Guardado en el diario'
    );
    setQuick('');
  };

  const finish = async () => {
    const page = endPage.trim() ? Number(endPage) : undefined;
    const ok = await run(
      () => finishSession(session.id, { endPage: page, completedSectionId: completedId || undefined, notes, applyProgress: apply }).then(() => true),
      apply ? 'Sesión terminada y progreso actualizado' : 'Sesión terminada'
    );
    if (ok) {
      setFinishOpen(false);
      navigate(`/libro/${view.book.id}`);
    }
  };

  return (
    <div>
      <TopBar title="Sesión de lectura" back />
      <div className="grid cols-2">
        <section className="card stack lg" style={{ alignItems: 'center', textAlign: 'center' }}>
          <BookCover book={view.book} authors={view.authors} width={110} eager />
          <div>
            <div className="title-serif" style={{ fontSize: 'var(--text-xl)' }}>
              {view.book.title}
            </div>
            <div className="small muted">{next ? `Leyendo: ${sectionLabel(next)}` : 'Sin índice de capítulos'}</div>
          </div>
          <div className="timer" aria-live="off" aria-label={`Tiempo de lectura ${clock(elapsed)}`}>
            {clock(elapsed)}
          </div>
          <div className="small faint">{session.state === 'active' ? 'Cronometrando' : 'En pausa'}</div>
          <div className="row wrap" style={{ justifyContent: 'center' }}>
            {session.state === 'active' ? (
              <button className="btn" onClick={() => pauseSession(session.id)}>
                <Pause size={18} /> Pausar
              </button>
            ) : (
              <button className="btn primary" onClick={() => resumeSession(session.id)}>
                <Play size={18} /> Retomar
              </button>
            )}
            <button className="btn primary" onClick={() => setFinishOpen(true)}>
              <Square size={16} /> Terminar
            </button>
            <button
              className="btn ghost"
              onClick={async () => {
                if (await confirm({ title: 'Descartar sesión', message: 'La sesión no se guardará en tus estadísticas.', confirmLabel: 'Descartar', danger: true })) {
                  await discardSession(session.id);
                  navigate(-1);
                }
              }}
            >
              <Trash2 size={16} /> Descartar
            </button>
          </div>
          <p className="xs faint">Puedes cerrar la app: la sesión sigue abierta y se puede retomar.</p>
        </section>

        <div className="stack lg">
          <section className="card">
            <div className="card-title">
              <h2>Antes de seguir</h2>
            </div>
            <dl className="kv">
              <dt>Último completado</dt>
              <dd>{last ? sectionLabel(last) : 'Ninguno'}</dd>
              {view.progress?.currentPage != null && (
                <>
                  <dt>Página</dt>
                  <dd>{view.progress.currentPage}</dd>
                </>
              )}
              {session.goal && (
                <>
                  <dt>Objetivo</dt>
                  <dd>{session.goal}</dd>
                </>
              )}
            </dl>
            {questions && questions.length > 0 && (
              <div className="stack" style={{ marginTop: 'var(--space-4)', gap: 6 }}>
                <span className="xs faint">Preguntas pendientes</span>
                {questions.map((q) => (
                  <div key={q.id} className="row small" style={{ alignItems: 'flex-start' }}>
                    <HelpCircle size={14} style={{ marginTop: 3, flex: 'none' }} className="faint" /> <span>{q.body}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="row wrap" style={{ marginTop: 'var(--space-4)' }}>
              <Link className="btn sm ghost" to={`/companero?libro=${view.book.id}&modo=memory`}>
                Repaso con IA
              </Link>
              <Link className="btn sm ghost" to={`/libro/${view.book.id}/codice`}>
                Personajes conocidos
              </Link>
            </div>
          </section>

          <section className="card">
            <div className="card-title">
              <h2>Durante la lectura</h2>
            </div>
            <div className="stack">
              <div className="chips" role="group" aria-label="Tipo de anotación">
                {(
                  [
                    ['note', 'Nota'],
                    ['quote', 'Cita breve'],
                    ['question', 'Pregunta'],
                    ['theory', 'Teoría']
                  ] as [JournalEntryType, string][]
                ).map(([t, l]) => (
                  <button key={t} className="chip" aria-pressed={quickType === t} onClick={() => setQuickType(t)}>
                    {l}
                  </button>
                ))}
              </div>
              <textarea className="textarea" style={{ minHeight: 100 }} aria-label="Anotación rápida" value={quick} onChange={(e) => setQuick(e.target.value)} placeholder="Escribe sin salir de la sesión…" />
              <button className="btn" style={{ alignSelf: 'flex-end' }} onClick={saveQuick} disabled={!quick.trim()}>
                <StickyNote size={16} /> Guardar en el diario
              </button>
            </div>
          </section>
        </div>
      </div>

      <Modal
        open={finishOpen}
        onClose={() => setFinishOpen(false)}
        title="Terminar sesión"
        footer={
          <>
            <button className="btn ghost" onClick={() => setFinishOpen(false)}>
              Volver
            </button>
            <button className="btn primary" onClick={finish}>
              <CheckCircle2 size={18} /> Terminar
            </button>
          </>
        }
      >
        <div className="stack">
          <p className="muted">Has leído {clock(elapsed)}.</p>
          {view.edition?.format !== 'audiobook' && (
            <Field label="¿En qué página te has quedado?" hint={session.startPage != null ? `Empezaste en la ${session.startPage}` : undefined}>
              {(id) => <input id={id} className="input" inputMode="numeric" value={endPage} onChange={(e) => setEndPage(e.target.value)} />}
            </Field>
          )}
          {candidates.length > 0 && (
            <Field label="Último capítulo que has terminado por completo">
              {(id) => (
                <select id={id} className="select" value={completedId} onChange={(e) => setCompletedId(e.target.value)}>
                  <option value="">Ninguno nuevo</option>
                  {candidates.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          <Field label="Notas de la sesión (opcional)">
            {(id) => <textarea id={id} className="textarea" style={{ minHeight: 80 }} value={notes} onChange={(e) => setNotes(e.target.value)} />}
          </Field>
          <label className="checkbox">
            <input type="checkbox" checked={apply} onChange={(e) => setApply(e.target.checked)} />
            Actualizar mi progreso con estos datos
          </label>
        </div>
      </Modal>
    </div>
  );
}
