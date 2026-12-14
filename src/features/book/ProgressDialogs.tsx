import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Field, Segmented } from '../../components/ui';
import { useAppState } from '../../app/AppState';
import type { BookView } from '../../hooks/useData';
import { nextSection, readingUnits, sectionLabel } from '../../domain/progress';
import { setAudioPosition, setLastCompleted, setPage, setPercent, setStatus } from '../../repositories/progress';

/** Marca como completado el siguiente capítulo (con confirmación explícita). */
export function CompleteChapterDialog({ view, open, onClose }: { view?: BookView; open: boolean; onClose: () => void }) {
  const { run } = useAppState();
  const [finishBook, setFinishBook] = useState(false);
  const units = view ? readingUnits(view.sections) : [];
  const next = view ? nextSection(view.sections, view.progress?.lastCompletedSectionId) : undefined;
  const isLast = !!next && units.at(-1)?.id === next.id;
  const allDone = !!view?.progress?.lastCompletedSectionId && units.at(-1)?.id === view.progress.lastCompletedSectionId;

  useEffect(() => setFinishBook(isLast), [isLast, open]);

  if (!view) return null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Completar capítulo"
      footer={
        next ? (
          <>
            <button className="btn ghost" onClick={onClose}>
              Cancelar
            </button>
            <button
              className="btn primary"
              onClick={async () => {
                await run(async () => {
                  await setLastCompleted(view.book.id, next.id);
                  if (isLast && finishBook) await setStatus(view.book.id, 'completed');
                }, isLast && finishBook ? '¡Libro completado!' : `${next.label} completado`);
                onClose();
              }}
            >
              <CheckCircle2 size={18} /> Confirmar
            </button>
          </>
        ) : undefined
      }
    >
      {units.length === 0 ? (
        <p className="muted">
          Este libro aún no tiene índice. Añade sus capítulos en la pestaña <strong>Capítulos</strong> para registrar el progreso por capítulo (y activar la
          protección contra spoilers).
        </p>
      ) : allDone || !next ? (
        <p className="muted">Ya has completado todas las secciones de este libro.</p>
      ) : (
        <div className="stack">
          <p className="title-serif" style={{ fontSize: 'var(--text-xl)' }}>
            {view.book.title}
          </p>
          <p>
            ¿Has terminado de leer <strong>{sectionLabel(next)}</strong>?
          </p>
          <p className="small muted">
            Se registrará como tu último capítulo completamente leído. Desbloqueará el contenido del Living Codex asociado a este punto.
          </p>
          {isLast && (
            <label className="checkbox">
              <input type="checkbox" checked={finishBook} onChange={(e) => setFinishBook(e.target.checked)} />
              Es la última sección: marcar también el libro como completado
            </label>
          )}
        </div>
      )}
    </Modal>
  );
}

type Mode = 'page' | 'percent' | 'audio';

/** Registro manual de progreso por página, porcentaje o tiempo de audiolibro. */
export function ProgressDialog({ view, open, onClose }: { view: BookView; open: boolean; onClose: () => void }) {
  const { run } = useAppState();
  const isAudio = view.edition?.format === 'audiobook';
  const [mode, setMode] = useState<Mode>(isAudio ? 'audio' : view.edition?.pageCount ? 'page' : 'percent');
  const [value, setValue] = useState('');

  useEffect(() => {
    if (!open) return;
    const p = view.progress;
    setValue(String((mode === 'page' ? p?.currentPage : mode === 'audio' ? p?.audioPositionMin : p?.percent) ?? ''));
  }, [open, mode, view.progress]);

  const save = async () => {
    const n = Number(value.replace(',', '.'));
    await run(async () => {
      if (value.trim() === '' || !Number.isFinite(n)) throw new Error('Introduce un número');
      if (mode === 'page') await setPage(view.book.id, n);
      else if (mode === 'percent') await setPercent(view.book.id, n);
      else await setAudioPosition(view.book.id, n);
    }, 'Progreso actualizado');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Registrar progreso"
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" onClick={save}>
            Guardar
          </button>
        </>
      }
    >
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Segmented<Mode>
          label="Tipo de progreso"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'page', label: 'Página' },
            { value: 'percent', label: 'Porcentaje' },
            { value: 'audio', label: 'Audiolibro' }
          ]}
        />
        <Field
          label={mode === 'page' ? 'Página actual' : mode === 'percent' ? 'Porcentaje leído' : 'Minuto actual del audiolibro'}
          hint={
            mode === 'page'
              ? view.edition?.pageCount
                ? `de ${view.edition.pageCount} páginas`
                : 'Añade el número de páginas en la ficha para calcular el porcentaje'
              : mode === 'audio'
                ? view.edition?.audioMinutes
                  ? `de ${view.edition.audioMinutes} minutos`
                  : 'Indica la duración total en la ficha del libro'
                : '0 – 100'
          }
        >
          {(id) => <input id={id} className="input" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />}
        </Field>
        <p className="small faint">
          La página indica dónde estás; la protección contra spoilers se basa en el <strong>último capítulo completado</strong>.
        </p>
      </form>
    </Modal>
  );
}
