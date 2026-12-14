import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { TopBar } from '../../components/layout/AppShell';
import { Skeleton } from '../../components/ui';
import { useLibrary } from '../../hooks/useData';
import { useAppState } from '../../app/AppState';
import { BookForm, EMPTY_FORM, formToInput, tryFetchCover, type BookFormValue } from './BookForm';
import { deleteBook, updateBook } from '../../repositories/books';

export default function EditBookPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const lib = useLibrary();
  const view = lib.byId.get(id);
  const { confirm, run, toast } = useAppState();
  const [value, setValue] = useState<BookFormValue>();
  const [coverFile, setCoverFile] = useState<Blob | null | undefined>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!view || value) return;
    const b = view.book;
    const e = view.edition;
    setValue({
      ...EMPTY_FORM,
      title: b.title,
      originalTitle: b.originalTitle ?? '',
      authors: view.authors.join(', '),
      genres: b.genres,
      subgenres: b.subgenres.join(', '),
      seriesName: view.series?.name ?? '',
      universeName: view.universe?.name ?? '',
      seriesOrder: b.seriesOrder != null ? String(b.seriesOrder) : '',
      publicationDate: b.publicationDate ?? '',
      synopsis: b.synopsis ?? '',
      rating: b.rating,
      tags: b.tags.join(', '),
      notes: b.notes ?? '',
      favorite: b.favorite,
      themeId: b.themeId ?? '',
      coverUrl: b.coverUrl ?? '',
      format: e?.format ?? 'physical',
      pageCount: e?.pageCount ? String(e.pageCount) : '',
      audioMinutes: e?.audioMinutes ? String(e.audioMinutes) : '',
      language: e?.language ?? '',
      isbn: e?.isbn ?? '',
      publisher: e?.publisher ?? '',
      editionLabel: e?.label ?? '',
      metadataSource: b.metadataSource,
      externalIds: b.externalIds
    });
  }, [view, value]);

  if (!lib.loading && !view) return <p className="muted">Este libro no existe.</p>;
  if (!view || !value) return <Skeleton height={400} />;

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      let file = coverFile;
      if (file === undefined && value.coverUrl && value.coverUrl !== view.book.coverUrl) file = await tryFetchCover(value.coverUrl);
      await updateBook(id, formToInput(value), { coverFile: file });
      toast('Cambios guardados');
      navigate(`/libro/${id}`, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Eliminar libro',
      message: `Se eliminarán «${view.book.title}» y todo lo asociado: progreso, sesiones, entradas del diario y registros del Living Codex. Esta acción no se puede deshacer (salvo desde un backup).`,
      confirmLabel: 'Eliminar definitivamente',
      danger: true
    });
    if (!ok) return;
    await run(() => deleteBook(id), 'Libro eliminado');
    navigate('/biblioteca', { replace: true });
  };

  return (
    <div>
      <TopBar title="Editar libro" back={`/libro/${id}`} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <BookForm
          mode="edit"
          bookId={id}
          value={value}
          onChange={setValue}
          existingCoverBlobId={view.book.coverBlobId}
          coverFile={coverFile}
          onCoverFile={setCoverFile}
          error={error}
        />
        <div className="row wrap between" style={{ marginTop: 'var(--space-6)' }}>
          <button type="button" className="btn danger" onClick={remove}>
            <Trash2 size={16} /> Eliminar libro
          </button>
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => navigate(-1)}>
              Cancelar
            </button>
            <button type="submit" className="btn primary" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
