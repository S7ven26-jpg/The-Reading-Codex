import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bot, Pencil, Star, Trash2, User } from 'lucide-react';
import { db } from '../../db/db';
import { TopBar } from '../../components/layout/AppShell';
import { DemoBadge, Field, Skeleton, StarRating } from '../../components/ui';
import { JOURNAL_TYPE_LABEL } from '../../domain/labels';
import type { JournalEntryType } from '../../domain/types';
import { formatDate, splitList } from '../../domain/util';
import { useLibrary } from '../../hooks/useData';
import { useAppState } from '../../app/AppState';
import { createEntry, deleteEntry, MAX_QUOTE_CHARS, toggleEntryFavorite, updateEntry } from '../../repositories/journal';
import { SectionSelect } from '../codex/shared';

const TYPES = Object.keys(JOURNAL_TYPE_LABEL) as JournalEntryType[];

export default function JournalEntryPage() {
  const { entryId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const lib = useLibrary();
  const { run, confirm } = useAppState();
  const existing = useLiveQuery(async () => (entryId ? (await db.journal.get(entryId)) ?? null : null), [entryId]);
  const [editing, setEditing] = useState(!entryId);
  const [type, setType] = useState<JournalEntryType>((params.get('tipo') as JournalEntryType) || 'reflection');
  const [bookId, setBookId] = useState(params.get('libro') ?? '');
  const [sectionId, setSectionId] = useState('');
  const [sectionTouched, setSectionTouched] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [rating, setRating] = useState<number>();
  const [page, setPage] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (existing) {
      setType(existing.type);
      setBookId(existing.bookId ?? '');
      setSectionId(existing.sectionId ?? '');
      setTitle(existing.title ?? '');
      setBody(existing.body);
      setTags(existing.tags.join(', '));
      setFavorite(existing.favorite);
      setRating(existing.rating);
      setPage(existing.page != null ? String(existing.page) : '');
    }
  }, [existing]);

  useEffect(() => {
    if (!entryId && bookId && !sectionTouched) {
      const p = lib.byId.get(bookId)?.progress;
      setSectionId(p?.currentSectionId ?? p?.lastCompletedSectionId ?? '');
    }
  }, [bookId, entryId, lib.byId, sectionTouched]);

  if (entryId && existing === undefined) return <Skeleton height={300} />;
  if (entryId && existing === null) return <p className="muted">Esta entrada no existe.</p>;

  const save = async () => {
    setError(undefined);
    const input = {
      type,
      bookId: bookId || undefined,
      sectionId: bookId && sectionId ? sectionId : undefined,
      title,
      body,
      tags: splitList(tags),
      favorite,
      rating: type === 'chapter-rating' ? rating : undefined,
      page: page.trim() ? Number(page) : undefined,
      linkedEntityIds: existing?.linkedEntityIds ?? []
    };
    try {
      if (existing) {
        await updateEntry(existing.id, input);
        setEditing(false);
      } else {
        const id = await createEntry(input, { isDemo: lib.byId.get(bookId)?.book.isDemo });
        navigate(`/diario/${id}`, { replace: true });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
    }
  };

  const remove = async () => {
    if (!existing) return;
    if (await confirm({ title: 'Eliminar entrada', message: 'La entrada se eliminará del diario.', confirmLabel: 'Eliminar', danger: true })) {
      await run(() => deleteEntry(existing.id), 'Entrada eliminada');
      navigate('/diario', { replace: true });
    }
  };

  if (existing && !editing) {
    const book = existing.bookId ? lib.byId.get(existing.bookId) : undefined;
    const section = book?.sections.find((s) => s.id === existing.sectionId);
    return (
      <div>
        <TopBar
          title={JOURNAL_TYPE_LABEL[existing.type]}
          back="/diario"
          actions={
            <>
              <button className={`icon-btn ${existing.favorite ? 'active' : ''}`} aria-label="Favorita" aria-pressed={existing.favorite} onClick={() => toggleEntryFavorite(existing.id)}>
                <Star size={18} fill={existing.favorite ? 'currentColor' : 'none'} />
              </button>
              <button className="icon-btn" aria-label="Editar" onClick={() => setEditing(true)}>
                <Pencil size={18} />
              </button>
            </>
          }
        />
        <article className="card stack lg" style={{ maxWidth: 760, margin: '0 auto' }}>
          <div className="row wrap" style={{ gap: 6 }}>
            <span className="badge">{JOURNAL_TYPE_LABEL[existing.type]}</span>
            {existing.authorship === 'ai' ? (
              <span className="badge ai">
                <Bot size={11} /> Generado por IA
              </span>
            ) : (
              <span className="badge">
                <User size={11} /> Escrito por ti
              </span>
            )}
            {existing.isDemo && <DemoBadge />}
          </div>
          {existing.title && <h2 className="title-serif" style={{ fontSize: 'var(--text-2xl)' }}>{existing.title}</h2>}
          {existing.rating ? <StarRating value={existing.rating} /> : null}
          <div className="prose" style={existing.type === 'quote' ? { fontStyle: 'italic', borderLeft: '2px solid var(--c-accent)', paddingLeft: 16 } : undefined}>
            {existing.body}
          </div>
          <div className="small faint stack" style={{ gap: 4 }}>
            {book && (
              <span>
                {book.book.title}
                {section && ` · ${section.label}`}
                {existing.page != null && ` · p. ${existing.page}`}
              </span>
            )}
            <span>
              Creada {formatDate(existing.createdAt, { dateStyle: 'long', timeStyle: 'short' })}
              {existing.updatedAt !== existing.createdAt && ` · editada ${formatDate(existing.updatedAt)}`}
            </span>
            {existing.tags.length > 0 && <span>{existing.tags.map((t) => `#${t}`).join(' ')}</span>}
          </div>
          <button className="btn danger" style={{ alignSelf: 'flex-start' }} onClick={remove}>
            <Trash2 size={16} /> Eliminar
          </button>
        </article>
      </div>
    );
  }

  return (
    <div>
      <TopBar title={existing ? 'Editar entrada' : 'Nueva entrada'} back={existing ? undefined : '/diario'} />
      <form
        className="card stack lg"
        style={{ maxWidth: 760, margin: '0 auto' }}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <div className="chips" role="group" aria-label="Tipo de entrada">
          {TYPES.map((t) => (
            <button type="button" key={t} className="chip" aria-pressed={type === t} onClick={() => setType(t)}>
              {JOURNAL_TYPE_LABEL[t]}
            </button>
          ))}
        </div>
        <div className="form-grid">
          <Field label="Libro">
            {(id) => (
              <select
                id={id}
                className="select"
                value={bookId}
                onChange={(e) => {
                  setBookId(e.target.value);
                  setSectionTouched(false);
                }}
              >
                <option value="">Sin libro</option>
                {lib.views.map((v) => (
                  <option key={v.book.id} value={v.book.id}>
                    {v.book.title}
                    {v.book.isDemo ? ' (demo)' : ''}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {bookId && lib.byId.get(bookId)?.sections.length ? (
            <SectionSelect
              bookId={bookId}
              value={sectionId}
              onChange={(v) => {
                setSectionTouched(true);
                setSectionId(v);
              }}
              label="Sección"
            />
          ) : (
            <div />
          )}
          <Field label="Título (opcional)" className="span-2">
            {(id) => <input id={id} className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />}
          </Field>
        </div>
        {type === 'chapter-rating' && (
          <div className="field">
            <span className="label">Valoración del capítulo</span>
            <StarRating value={rating} onChange={setRating} />
          </div>
        )}
        <Field
          label={type === 'quote' ? 'Cita breve' : 'Texto'}
          hint={type === 'quote' ? `Fragmentos breves (máx. ${MAX_QUOTE_CHARS} caracteres): ${body.length}/${MAX_QUOTE_CHARS}` : undefined}
        >
          {(id) => <textarea id={id} className="textarea" style={{ minHeight: 220 }} value={body} onChange={(e) => setBody(e.target.value)} required />}
        </Field>
        <div className="form-grid">
          {type === 'quote' && (
            <Field label="Página">{(id) => <input id={id} className="input" inputMode="numeric" value={page} onChange={(e) => setPage(e.target.value)} />}</Field>
          )}
          <Field label="Etiquetas" hint="Separadas por comas">
            {(id) => <input id={id} className="input" value={tags} onChange={(e) => setTags(e.target.value)} />}
          </Field>
          <label className="checkbox">
            <input type="checkbox" checked={favorite} onChange={(e) => setFavorite(e.target.checked)} /> Favorita
          </label>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost" onClick={() => (existing ? setEditing(false) : navigate(-1))}>
            Cancelar
          </button>
          <button type="submit" className="btn primary">
            Guardar
          </button>
        </div>
      </form>
    </div>
  );
}
