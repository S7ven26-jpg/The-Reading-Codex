import { readingUnits } from '../../../domain/progress';
import { useLibrary } from '../../../hooks/useData';

/**
 * «Ver como en el capítulo…»: solo ofrece capítulos ya leídos (nunca títulos futuros).
 * Restringe la vista; no puede desbloquear nada.
 */
export function ChapterFilter({ bookId, value, onChange }: { bookId?: string; value: number | null; onChange: (v: number | null) => void }) {
  const lib = useLibrary();
  const view = bookId ? lib.byId.get(bookId) : undefined;
  if (!view) return null;
  const units = readingUnits(view.sections);
  const done = view.progress?.status === 'completed' || view.progress?.everCompleted;
  const lastOrder = view.sections.find((s) => s.id === view.progress?.lastCompletedSectionId)?.order ?? -1;
  const options = units.filter((s) => done || s.order <= lastOrder);
  if (!options.length) return null;
  return (
    <select
      className="select"
      style={{ width: 'auto', minHeight: 40, borderRadius: 999, background: 'var(--c-fill)', borderColor: 'transparent', fontSize: 14 }}
      aria-label="Ver lo conocido hasta un capítulo"
      value={value === null ? '' : String(value)}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
    >
      <option value="">Todo lo que he leído</option>
      {options.map((s) => (
        <option key={s.id} value={s.order}>
          Hasta {s.label}
        </option>
      ))}
    </select>
  );
}
