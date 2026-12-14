import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Copy, Info, Sparkles } from 'lucide-react';
import { db } from '../../db/db';
import { EmptyState, Field, PageHeader } from '../../components/ui';
import { useLibrary, usePrefs } from '../../hooks/useData';
import { useAppState } from '../../app/AppState';
import { sectionLabel } from '../../domain/progress';
import { JOURNAL_TYPE_LABEL } from '../../domain/labels';
import { buildCompanionPrompt, COMPANION_MODES, type CompanionMode } from '../../services/ai/promptBuilder';
import { SpoilerShield, useAuthorizedCodex } from '../codex/shared';

export default function CompanionPage() {
  const [params] = useSearchParams();
  const lib = useLibrary();
  const prefs = usePrefs();
  const { toast, freeConfirmed } = useAppState();
  const codex = useAuthorizedCodex();
  const [bookId, setBookId] = useState(params.get('libro') ?? '');
  const [mode, setMode] = useState<CompanionMode>((params.get('modo') as CompanionMode) || 'quick');
  const [question, setQuestion] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [noteIds, setNoteIds] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!bookId && !lib.loading) {
      const first = lib.views.find((v) => v.progress?.status === 'reading') ?? lib.views[0];
      if (first) setBookId(first.book.id);
    }
  }, [bookId, lib.loading, lib.views]);

  const view = lib.byId.get(bookId);
  const notes = useLiveQuery(async () => (bookId ? db.journal.where('bookId').equals(bookId).reverse().sortBy('createdAt') : []), [bookId]) ?? [];
  useEffect(() => setNoteIds([]), [bookId]);

  const effectiveMode = prefs.spoilerMode === 'free' && !freeConfirmed ? 'strict' : prefs.spoilerMode;
  const prompt = useMemo(() => {
    if (!view) return '';
    const relevant = (codex ?? []).filter(
      (c) => c.entity.bookId === view.book.id || (view.book.universeId && c.entity.universeId === view.book.universeId)
    );
    const last = view.sections.find((s) => s.id === view.progress?.lastCompletedSectionId);
    const current = view.sections.find((s) => s.id === view.progress?.currentSectionId);
    return buildCompanionPrompt({
      mode,
      question,
      bookTitle: view.book.title,
      authors: view.authors,
      seriesName: view.series?.name,
      universeName: view.universe?.name,
      editionLabel: view.edition?.label,
      language: view.edition?.language,
      lastCompletedLabel: last ? sectionLabel(last) : view.progress?.status === 'completed' ? 'el libro completo' : undefined,
      currentLabel: current ? sectionLabel(current) : undefined,
      currentPage: view.progress?.currentPage,
      spoilerMode: effectiveMode,
      codex: relevant,
      notes: notes.filter((n) => noteIds.includes(n.id)),
      userExcerpt: excerpt
    });
  }, [view, codex, mode, question, notes, noteIds, excerpt, effectiveMode]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('No se pudo copiar automáticamente. Selecciona el texto y cópialo manualmente.', 'error');
    }
  };

  if (!lib.loading && lib.views.length === 0)
    return (
      <div>
        <PageHeader eyebrow="Compañero IA" title="Tu club de lectura" />
        <EmptyState icon={<Sparkles />} title="Añade un libro primero">
          El compañero necesita saber qué estás leyendo y hasta dónde has llegado.
        </EmptyState>
      </div>
    );

  return (
    <div>
      <PageHeader eyebrow="Compañero IA" title="Pregunta sin spoilers">
        <SpoilerShield />
      </PageHeader>

      <div className="notice" style={{ marginBottom: 'var(--space-5)' }}>
        <Info size={16} />
        <span>
          <strong>Modo AI Companion externo.</strong> La app no tiene ninguna IA integrada todavía y no envía nada a ningún servidor: genera un prompt con tu progreso
          y solo el contexto ya desbloqueado, para que lo pegues en ChatGPT, Claude, Gemini u otra app. Ningún modelo generativo garantiza la ausencia total de
          spoilers; el prompt minimiza el riesgo, pero revisa las respuestas con criterio. La integración directa (con backend seguro) llegará en la Fase 4.
        </span>
      </div>

      <div className="grid cols-2">
        <section className="card stack lg">
          <Field label="Libro">
            {(id) => (
              <select id={id} className="select" value={bookId} onChange={(e) => setBookId(e.target.value)}>
                {lib.views.map((v) => (
                  <option key={v.book.id} value={v.book.id}>
                    {v.book.title}
                    {v.book.isDemo ? ' (demo)' : ''}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <fieldset className="field">
            <legend className="label">Modo de conversación</legend>
            <div className="stack" style={{ gap: 6 }}>
              {(Object.keys(COMPANION_MODES) as CompanionMode[]).map((m) => (
                <label key={m} className="checkbox" style={{ minHeight: 36 }}>
                  <input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} />
                  <span>
                    <strong>{COMPANION_MODES[m].label}</strong> <span className="small muted">— {COMPANION_MODES[m].help}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Tu pregunta">
            {(id) => <textarea id={id} className="textarea" style={{ minHeight: 100 }} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="¿Por qué Odran evita hablar del arrecife?" />}
          </Field>
          {notes.length > 0 && (
            <fieldset className="field">
              <legend className="label">Incluir notas del diario (opcional)</legend>
              <div className="stack" style={{ gap: 2, maxHeight: 200, overflowY: 'auto' }}>
                {notes.map((n) => (
                  <label key={n.id} className="checkbox small" style={{ minHeight: 34 }}>
                    <input type="checkbox" checked={noteIds.includes(n.id)} onChange={(e) => setNoteIds((ids) => (e.target.checked ? [...ids, n.id] : ids.filter((x) => x !== n.id)))} />
                    <span className="truncate">
                      <span className="faint">{JOURNAL_TYPE_LABEL[n.type]}:</span> {n.title ?? n.body}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <Field label="Fragmento del capítulo actual (opcional)" hint="Útil en modo Contextual. Aporta solo fragmentos breves del libro.">
            {(id) => <textarea id={id} className="textarea" style={{ minHeight: 80 }} value={excerpt} maxLength={4000} onChange={(e) => setExcerpt(e.target.value)} />}
          </Field>
        </section>

        <section className="card stack">
          <div className="card-title" style={{ marginBottom: 0 }}>
            <h2>Prompt generado</h2>
            <button className="btn sm primary" onClick={copy} disabled={!prompt}>
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <pre className="prompt" aria-label="Prompt generado">
            {prompt || 'Selecciona un libro.'}
          </pre>
          <p className="xs faint">
            Incluye: libro, edición, último capítulo completado, capítulo actual, modo anti-spoilers, registros del Living Codex permitidos y las notas que elijas. No
            incluye datos personales.
          </p>
        </section>
      </div>
    </div>
  );
}
