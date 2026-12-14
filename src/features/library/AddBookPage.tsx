import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Globe, Loader2, PenLine, Search } from 'lucide-react';
import { TopBar } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui';
import { useOnline, usePrefs } from '../../hooks/useData';
import { useAppState } from '../../app/AppState';
import { googleBooks, openLibrary, type MetadataProvider, type MetadataResult } from '../../services/metadata/providers';
import { BookForm, EMPTY_FORM, formToInput, tryFetchCover, type BookFormValue } from './BookForm';
import { createBook, generateChapterDrafts, saveSections, ValidationError } from '../../repositories/books';
import { setStatus } from '../../repositories/progress';
import type { GenreKey } from '../../domain/types';

function guessGenres(subjects: string[]): GenreKey[] {
  const s = subjects.join(' ').toLowerCase();
  const g = new Set<GenreKey>();
  if (/epic fantasy|fantasía épica/.test(s)) g.add('epic-fantasy');
  else if (/fantas/.test(s)) g.add('fantasy');
  if (/science fiction|ciencia ficci/.test(s)) g.add('science-fiction');
  if (/myster|detective|crime|misterio|policiac/.test(s)) g.add('mystery');
  if (/histor/.test(s)) g.add('historical');
  if (/self-help|personal development|autoayuda/.test(s)) g.add('self-help');
  return Array.from(g);
}

function MetadataSearch({ onPick }: { onPick: (r: MetadataResult) => void }) {
  const prefs = usePrefs();
  const online = useOnline();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MetadataResult[]>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const abortRef = useRef<AbortController | null>(null);
  const providers: MetadataProvider[] = [
    ...(prefs.metadataProviders.openLibrary ? [openLibrary] : []),
    ...(prefs.metadataProviders.googleBooks ? [googleBooks] : [])
  ];

  const search = async () => {
    if (!query.trim()) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError(undefined);
    const settled = await Promise.allSettled(providers.map((p) => p.search(query, ctrl.signal)));
    if (ctrl.signal.aborted) return;
    const ok = settled.flatMap((s) => (s.status === 'fulfilled' ? s.value : []));
    const failed = settled.filter((s) => s.status === 'rejected').length;
    setResults(ok);
    if (failed && !ok.length) setError('No se pudo contactar con los servicios bibliográficos. Puedes añadir el libro manualmente.');
    setLoading(false);
  };

  if (!providers.length)
    return <p className="small muted">La búsqueda de metadatos está desactivada en Configuración. Añade el libro manualmente.</p>;
  if (!online) return <p className="small muted">Sin conexión: la búsqueda en línea no está disponible. Añade el libro manualmente.</p>;

  return (
    <div className="stack">
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <div className="search-input">
          <Search size={18} />
          <input className="input" type="search" placeholder="Título, autor o ISBN" aria-label="Buscar metadatos" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <button className="btn primary" type="submit" disabled={loading}>
          {loading ? <Loader2 size={18} className="spin" /> : 'Buscar'}
        </button>
      </form>
      <p className="xs faint">
        Fuentes: {providers.map((p) => p.name).join(' y ')}. Solo se envía el texto de búsqueda.
      </p>
      {error && <p className="error-text">{error}</p>}
      {results && results.length === 0 && !error && <p className="small muted">Sin resultados. Prueba con otro término o añádelo manualmente.</p>}
      {results && results.length > 0 && (
        <div className="list">
          {results.map((r) => (
            <button key={`${r.provider}-${r.externalId}`} className="list-item" style={{ background: 'none', border: 0, borderBottom: '1px solid var(--c-border)', textAlign: 'left' }} onClick={() => onPick(r)}>
              <div className="cover" style={{ width: 44 }}>
                {r.coverUrl ? <img src={r.coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : null}
              </div>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="title-serif truncate" style={{ fontSize: 'var(--text-lg)' }}>
                  {r.title}
                </div>
                <div className="xs muted truncate">
                  {r.authors.join(', ') || 'Autor desconocido'} {r.publicationDate && `· ${r.publicationDate}`} {r.pageCount && `· ${r.pageCount} págs.`}
                </div>
              </div>
              <span className="badge">{r.provider === 'openlibrary' ? 'Open Library' : 'Google'}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AddBookPage() {
  const navigate = useNavigate();
  const { toast } = useAppState();
  const [step, setStep] = useState<'search' | 'form'>('search');
  const [value, setValue] = useState<BookFormValue>(EMPTY_FORM);
  const [coverFile, setCoverFile] = useState<Blob | null | undefined>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const pick = (r: MetadataResult) => {
    setValue({
      ...EMPTY_FORM,
      title: r.title,
      authors: r.authors.join(', '),
      publicationDate: r.publicationDate ?? '',
      isbn: r.isbn ?? '',
      pageCount: r.pageCount ? String(r.pageCount) : '',
      language: r.language ?? 'es',
      publisher: r.publisher ?? '',
      coverUrl: r.coverUrl ?? '',
      synopsis: r.description ?? '',
      genres: guessGenres(r.subjects),
      metadataSource: r.provider,
      externalIds: r.provider === 'openlibrary' ? { openLibrary: r.externalId } : { googleBooks: r.externalId }
    });
    setStep('form');
  };

  const save = async () => {
    setError(undefined);
    setSaving(true);
    try {
      let file = coverFile ?? undefined;
      if (!file && value.coverUrl) file = await tryFetchCover(value.coverUrl);
      const id = await createBook(formToInput(value), { coverFile: file, initialStatus: value.initialStatus === 'completed' ? 'pending' : value.initialStatus });
      const count = Number(value.chapterCount);
      if (count > 0 || value.prologue || value.epilogue) {
        await saveSections(id, generateChapterDrafts({ count: Number.isFinite(count) ? count : 0, prologue: value.prologue, epilogue: value.epilogue }));
      }
      if (value.initialStatus === 'completed') await setStatus(id, 'completed');
      toast('Libro añadido a tu biblioteca');
      navigate(`/libro/${id}`, { replace: true });
    } catch (e) {
      setError(e instanceof ValidationError || e instanceof Error ? e.message : 'No se pudo guardar');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <TopBar title="Añadir libro" back="/biblioteca" />
      {step === 'search' ? (
        <div className="stack lg">
          <section className="card">
            <div className="card-title">
              <h2>
                <Globe size={14} style={{ verticalAlign: '-2px' }} /> Buscar en catálogos públicos
              </h2>
            </div>
            <MetadataSearch onPick={pick} />
          </section>
          <section className="card">
            <EmptyState
              icon={<PenLine />}
              title="¿Prefieres hacerlo a mano?"
              action={
                <button className="btn" onClick={() => setStep('form')}>
                  Añadir manualmente
                </button>
              }
            >
              Todos los campos son editables. Ningún servicio externo es obligatorio.
            </EmptyState>
          </section>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <BookForm mode="create" value={value} onChange={setValue} coverFile={coverFile} onCoverFile={setCoverFile} error={error} />
          <div className="row wrap" style={{ justifyContent: 'flex-end', marginTop: 'var(--space-6)' }}>
            <button type="button" className="btn ghost" onClick={() => setStep('search')}>
              Volver a buscar
            </button>
            <button type="submit" className="btn primary" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar libro'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
