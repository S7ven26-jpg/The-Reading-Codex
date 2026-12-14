import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ImagePlus, Trash2 } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { Field, StarRating } from '../../components/ui';
import { FORMAT_LABEL, GENRE_LABEL, STATUS_LABEL, THEME_LABEL } from '../../domain/labels';
import type { Book, BookFormat, GenreKey, ReadingStatus, ThemeId } from '../../domain/types';
import type { BookInput } from '../../domain/validation';
import { splitList } from '../../domain/util';
import { findDuplicates } from '../../repositories/books';
import { validateImageFile } from '../../repositories/blobs';
import { useBlobUrl } from '../../hooks/useData';

export interface BookFormValue {
  title: string;
  originalTitle: string;
  authors: string;
  genres: GenreKey[];
  subgenres: string;
  seriesName: string;
  universeName: string;
  seriesOrder: string;
  publicationDate: string;
  synopsis: string;
  rating?: number;
  tags: string;
  notes: string;
  favorite: boolean;
  themeId: ThemeId | '';
  coverUrl: string;
  format: BookFormat;
  pageCount: string;
  audioMinutes: string;
  language: string;
  isbn: string;
  publisher: string;
  editionLabel: string;
  metadataSource?: Book['metadataSource'];
  externalIds?: Book['externalIds'];
  // Solo al crear
  initialStatus: ReadingStatus;
  chapterCount: string;
  prologue: boolean;
  epilogue: boolean;
}

export const EMPTY_FORM: BookFormValue = {
  title: '',
  originalTitle: '',
  authors: '',
  genres: [],
  subgenres: '',
  seriesName: '',
  universeName: '',
  seriesOrder: '',
  publicationDate: '',
  synopsis: '',
  tags: '',
  notes: '',
  favorite: false,
  themeId: '',
  coverUrl: '',
  format: 'physical',
  pageCount: '',
  audioMinutes: '',
  language: 'es',
  isbn: '',
  publisher: '',
  editionLabel: '',
  initialStatus: 'pending',
  chapterCount: '',
  prologue: false,
  epilogue: false
};

const num = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(',', '.')));

export function formToInput(v: BookFormValue): BookInput {
  return {
    title: v.title,
    originalTitle: v.originalTitle,
    authors: splitList(v.authors),
    genres: v.genres,
    subgenres: splitList(v.subgenres),
    seriesName: v.seriesName,
    universeName: v.universeName,
    seriesOrder: num(v.seriesOrder),
    publicationDate: v.publicationDate,
    synopsis: v.synopsis,
    rating: v.rating,
    tags: splitList(v.tags),
    notes: v.notes,
    favorite: v.favorite,
    themeId: v.themeId || undefined,
    coverUrl: v.coverUrl,
    metadataSource: v.metadataSource,
    externalIds: v.externalIds,
    edition: {
      format: v.format,
      pageCount: num(v.pageCount),
      audioMinutes: num(v.audioMinutes),
      language: v.language,
      isbn: v.isbn,
      publisher: v.publisher,
      label: v.editionLabel
    }
  };
}

export function BookForm(props: {
  value: BookFormValue;
  onChange: (v: BookFormValue) => void;
  mode: 'create' | 'edit';
  bookId?: string;
  existingCoverBlobId?: string;
  coverFile: Blob | null | undefined;
  onCoverFile: (f: Blob | null | undefined) => void;
  error?: string;
}) {
  const { value: v, onChange } = props;
  const set = <K extends keyof BookFormValue>(k: K, val: BookFormValue[K]) => onChange({ ...v, [k]: val });
  const seriesList = useLiveQuery(() => db.series.toArray(), []) ?? [];
  const universes = useLiveQuery(() => db.universes.toArray(), []) ?? [];
  const existingCover = useBlobUrl(props.coverFile === undefined ? props.existingCoverBlobId : undefined);
  const [previewUrl, setPreviewUrl] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string>();

  useEffect(() => {
    if (!props.coverFile) {
      setPreviewUrl(undefined);
      return;
    }
    const u = URL.createObjectURL(props.coverFile);
    setPreviewUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [props.coverFile]);

  // Detección de duplicados en vivo.
  const dupKey = `${v.title}|${v.authors}|${v.isbn}`;
  const duplicates = useLiveQuery(
    () => (v.title.trim().length > 1 || v.isbn.trim() ? findDuplicates({ title: v.title, authors: splitList(v.authors), isbn: v.isbn }, props.bookId) : Promise.resolve([])),
    [dupKey, props.bookId]
  );

  const shownCover = previewUrl ?? (props.coverFile === null ? undefined : existingCover) ?? (v.coverUrl || undefined);
  const genreOptions = useMemo(() => Object.entries(GENRE_LABEL) as [GenreKey, string][], []);

  return (
    <div className="stack lg">
      {props.error && (
        <div className="notice danger" role="alert">
          <AlertTriangle size={16} /> {props.error}
        </div>
      )}
      {duplicates && duplicates.length > 0 && (
        <div className="notice warn" role="status">
          <AlertTriangle size={16} />
          <span>
            Posible duplicado: ya tienes <strong>{duplicates.map((d) => d.title).join(', ')}</strong>. Puedes guardarlo igualmente si es otra edición.
          </span>
        </div>
      )}

      <section className="card">
        <div className="card-title">
          <h2>Datos principales</h2>
        </div>
        <div className="form-grid">
          <Field label="Título *" className="span-2">
            {(id) => <input id={id} className="input" value={v.title} onChange={(e) => set('title', e.target.value)} required maxLength={300} />}
          </Field>
          <Field label="Autor(es)" hint="Separa varios con comas">
            {(id) => <input id={id} className="input" value={v.authors} onChange={(e) => set('authors', e.target.value)} />}
          </Field>
          <Field label="Título original">
            {(id) => <input id={id} className="input" value={v.originalTitle} onChange={(e) => set('originalTitle', e.target.value)} />}
          </Field>
          <Field label="Saga">
            {(id) => (
              <>
                <input id={id} className="input" list="series-list" value={v.seriesName} onChange={(e) => set('seriesName', e.target.value)} />
                <datalist id="series-list">
                  {seriesList.map((s) => (
                    <option key={s.id} value={s.name} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label="Orden en la saga" hint="Admite decimales (2.5)">
            {(id) => <input id={id} className="input" inputMode="decimal" value={v.seriesOrder} onChange={(e) => set('seriesOrder', e.target.value)} />}
          </Field>
          <Field label="Universo literario" hint="Agrupa sagas que comparten mundo">
            {(id) => (
              <>
                <input id={id} className="input" list="universe-list" value={v.universeName} onChange={(e) => set('universeName', e.target.value)} />
                <datalist id="universe-list">
                  {universes.map((u) => (
                    <option key={u.id} value={u.name} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label="Fecha de publicación">
            {(id) => <input id={id} className="input" placeholder="2024 o 2024-05-12" value={v.publicationDate} onChange={(e) => set('publicationDate', e.target.value)} />}
          </Field>
          <fieldset className="field span-2">
            <legend className="label">Género</legend>
            <div className="chips">
              {genreOptions.map(([k, l]) => (
                <button
                  type="button"
                  key={k}
                  className="chip"
                  aria-pressed={v.genres.includes(k)}
                  onClick={() => set('genres', v.genres.includes(k) ? v.genres.filter((g) => g !== k) : [...v.genres, k])}
                >
                  {l}
                </button>
              ))}
            </div>
          </fieldset>
          <Field label="Subgéneros" hint="Separados por comas">
            {(id) => <input id={id} className="input" value={v.subgenres} onChange={(e) => set('subgenres', e.target.value)} />}
          </Field>
          <Field label="Etiquetas y colecciones" hint="Separadas por comas">
            {(id) => <input id={id} className="input" value={v.tags} onChange={(e) => set('tags', e.target.value)} />}
          </Field>
          <Field label="Sinopsis sin spoilers" className="span-2" hint="Revisa las sinopsis importadas: a veces revelan demasiado.">
            {(id) => <textarea id={id} className="textarea" value={v.synopsis} onChange={(e) => set('synopsis', e.target.value)} maxLength={4000} />}
          </Field>
        </div>
      </section>

      <section className="card">
        <div className="card-title">
          <h2>Edición</h2>
        </div>
        <div className="form-grid">
          <Field label="Formato">
            {(id) => (
              <select id={id} className="select" value={v.format} onChange={(e) => set('format', e.target.value as BookFormat)}>
                {Object.entries(FORMAT_LABEL).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {v.format === 'audiobook' ? (
            <Field label="Duración (minutos)">
              {(id) => <input id={id} className="input" inputMode="numeric" value={v.audioMinutes} onChange={(e) => set('audioMinutes', e.target.value)} />}
            </Field>
          ) : (
            <Field label="Número de páginas">
              {(id) => <input id={id} className="input" inputMode="numeric" value={v.pageCount} onChange={(e) => set('pageCount', e.target.value)} />}
            </Field>
          )}
          <Field label="ISBN">
            {(id) => <input id={id} className="input" inputMode="numeric" value={v.isbn} onChange={(e) => set('isbn', e.target.value)} />}
          </Field>
          <Field label="Idioma">
            {(id) => <input id={id} className="input" value={v.language} onChange={(e) => set('language', e.target.value)} placeholder="es" />}
          </Field>
          <Field label="Editorial">
            {(id) => <input id={id} className="input" value={v.publisher} onChange={(e) => set('publisher', e.target.value)} />}
          </Field>
          <Field label="Descripción de la edición">
            {(id) => <input id={id} className="input" value={v.editionLabel} onChange={(e) => set('editionLabel', e.target.value)} placeholder="Tapa dura, 2022" />}
          </Field>
        </div>
      </section>

      <section className="card">
        <div className="card-title">
          <h2>Portada</h2>
        </div>
        <div className="row wrap" style={{ alignItems: 'flex-start', gap: 'var(--space-5)' }}>
          <div className="cover" style={{ width: 110 }}>
            {shownCover ? <img src={shownCover} alt="Vista previa de la portada" referrerPolicy="no-referrer" /> : <div className="cover-fallback" style={{ background: 'var(--c-surface-2)' }} />}
          </div>
          <div className="stack grow" style={{ minWidth: 220 }}>
            <div className="row wrap">
              <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
                <ImagePlus size={18} /> Subir imagen
              </button>
              {(shownCover || props.existingCoverBlobId) && (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    props.onCoverFile(null);
                    set('coverUrl', '');
                  }}
                >
                  <Trash2 size={16} /> Quitar
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  const problem = validateImageFile(f);
                  setFileError(problem ?? undefined);
                  if (!problem) props.onCoverFile(f);
                }}
              />
            </div>
            {fileError && <p className="error-text">{fileError}</p>}
            <Field label="O URL de imagen (https)" hint="Se guarda una copia local cuando el servidor lo permite.">
              {(id) => <input id={id} className="input" type="url" value={v.coverUrl} onChange={(e) => set('coverUrl', e.target.value)} placeholder="https://…" />}
            </Field>
            <p className="xs faint">Usa portadas propias o de fuentes con permiso. Se reducen y se eliminan sus metadatos (EXIF) al guardarlas.</p>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-title">
          <h2>Personal</h2>
        </div>
        <div className="form-grid">
          {props.mode === 'create' && (
            <Field label="Estado inicial">
              {(id) => (
                <select id={id} className="select" value={v.initialStatus} onChange={(e) => set('initialStatus', e.target.value as ReadingStatus)}>
                  {(['pending', 'reading', 'completed', 'paused', 'abandoned'] as ReadingStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          <div className="field">
            <span className="label">Valoración</span>
            <StarRating value={v.rating} onChange={(r) => set('rating', r)} />
          </div>
          <Field label="Tema visual del libro" hint="Opcional: cambia la apariencia en su espacio">
            {(id) => (
              <select id={id} className="select" value={v.themeId} onChange={(e) => set('themeId', e.target.value as ThemeId | '')}>
                <option value="">El tema general</option>
                {Object.entries(THEME_LABEL).filter(([k]) => k !== 'auto').map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <label className="checkbox">
            <input type="checkbox" checked={v.favorite} onChange={(e) => set('favorite', e.target.checked)} /> Favorito
          </label>
          <Field label="Notas" className="span-2">
            {(id) => <textarea id={id} className="textarea" style={{ minHeight: 90 }} value={v.notes} onChange={(e) => set('notes', e.target.value)} />}
          </Field>
        </div>
      </section>

      {props.mode === 'create' && (
        <section className="card">
          <div className="card-title">
            <h2>Estructura (opcional)</h2>
          </div>
          <p className="small muted" style={{ marginBottom: 'var(--space-4)' }}>
            Crea ya los capítulos para registrar progreso por capítulo. Podrás renombrarlos, añadir interludios o pegar el índice completo después.
          </p>
          <div className="form-grid">
            <Field label="Número de capítulos">
              {(id) => <input id={id} className="input" inputMode="numeric" value={v.chapterCount} onChange={(e) => set('chapterCount', e.target.value)} />}
            </Field>
            <div className="row wrap">
              <label className="checkbox">
                <input type="checkbox" checked={v.prologue} onChange={(e) => set('prologue', e.target.checked)} /> Prólogo
              </label>
              <label className="checkbox">
                <input type="checkbox" checked={v.epilogue} onChange={(e) => set('epilogue', e.target.checked)} /> Epílogo
              </label>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

/** Intenta descargar una portada remota para guardarla offline. Si el servidor no lo permite, devuelve undefined. */
export async function tryFetchCover(url: string): Promise<Blob | undefined> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(url, { signal: ctrl.signal, mode: 'cors', referrerPolicy: 'no-referrer' });
    clearTimeout(t);
    if (!res.ok) return undefined;
    const blob = await res.blob();
    return blob.type.startsWith('image/') && blob.size > 1000 ? blob : undefined;
  } catch {
    return undefined;
  }
}
