import { Link, Navigate } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { useLibrary, usePrefs } from '../../hooks/useData';
import { pickCurrent } from '../dashboard/Dashboard';
import { BookCover, EmptyState, PageHeader, ProgressBar, Skeleton } from '../../components/ui';
import { STATUS_LABEL } from '../../domain/labels';

/** "Lectura actual": abre el libro en curso o deja elegir uno. */
export default function CurrentReading() {
  const lib = useLibrary();
  const prefs = usePrefs();
  if (lib.loading) return <Skeleton height={300} />;
  const reading = lib.views.filter((v) => (v.progress?.status === 'reading' || v.progress?.status === 'rereading') && (prefs.showDemo || !v.book.isDemo));
  if (reading.length === 1) return <Navigate to={`/libro/${reading[0].book.id}`} replace />;
  const current = pickCurrent(lib.views, prefs.showDemo);

  return (
    <div>
      <PageHeader eyebrow="Lectura actual" title={reading.length ? 'Libros en curso' : 'Nada en curso'} />
      {reading.length === 0 ? (
        <EmptyState icon={<BookOpen />} title="No estás leyendo ningún libro" action={<Link className="btn primary" to="/biblioteca">Elegir de la biblioteca</Link>}>
          Abre un libro y cambia su estado a «Leyendo».
        </EmptyState>
      ) : (
        <div className="book-list">
          {reading
            .sort((a, b) => (a.book.id === current?.book.id ? -1 : b.book.id === current?.book.id ? 1 : 0))
            .map((v) => (
              <Link key={v.book.id} to={`/libro/${v.book.id}`} className="book-row">
                <BookCover book={v.book} authors={v.authors} />
                <div className="grow stack" style={{ gap: 4 }}>
                  <strong className="title-serif" style={{ fontSize: 'var(--text-lg)' }}>
                    {v.book.title}
                  </strong>
                  <span className="xs muted">
                    {STATUS_LABEL[v.progress!.status]} · {v.percent}%
                  </span>
                  <ProgressBar value={v.percent} />
                </div>
              </Link>
            ))}
        </div>
      )}
    </div>
  );
}
