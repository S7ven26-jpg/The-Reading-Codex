import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, Feather, Plus, Search } from 'lucide-react';
import { db } from '../../db/db';
import { EmptyState, PageHeader, Skeleton } from '../../components/ui';
import { JOURNAL_TYPE_LABEL } from '../../domain/labels';
import type { JournalEntryType } from '../../domain/types';
import { localDay, normalizeKey } from '../../domain/util';
import { usePrefs } from '../../hooks/useData';
import { journalToMarkdown, downloadText } from '../../services/backup/exporters';
import { useAppState } from '../../app/AppState';
import { JournalList } from './JournalList';

export default function JournalPage() {
  const prefs = usePrefs();
  const { run } = useAppState();
  const data = useLiveQuery(async () => ({
    entries: await db.journal.orderBy('createdAt').reverse().toArray(),
    books: await db.books.toArray(),
    sections: await db.sections.toArray()
  }), []);
  const [query, setQuery] = useState('');
  const [type, setType] = useState<JournalEntryType | ''>('');
  const [bookId, setBookId] = useState('');
  const [favOnly, setFavOnly] = useState(false);

  const titles = useMemo(() => new Map((data?.books ?? []).map((b) => [b.id, b.title])), [data]);
  const sections = useMemo(() => new Map((data?.sections ?? []).map((s) => [s.id, s])), [data]);
  const filtered = useMemo(() => {
    const q = normalizeKey(query);
    return (data?.entries ?? []).filter((e) => {
      if (e.isDemo && !prefs.showDemo) return false;
      if (type && e.type !== type) return false;
      if (bookId && e.bookId !== bookId) return false;
      if (favOnly && !e.favorite) return false;
      if (q && !normalizeKey([e.title, e.body, ...e.tags].join(' ')).includes(q)) return false;
      return true;
    });
  }, [data, query, type, bookId, favOnly, prefs.showDemo]);

  return (
    <div>
      <PageHeader
        eyebrow="Diario de lectura"
        title="Tus reflexiones"
        actions={
          <>
            <button
              className="btn ghost"
              onClick={() =>
                run(async () => downloadText(`diario-codex-${localDay(new Date())}.md`, await journalToMarkdown({ includeDemo: false }), 'text/markdown'), 'Diario exportado en Markdown')
              }
            >
              <Download size={16} /> Markdown
            </button>
            <Link to="/diario/nuevo" className="btn primary">
              <Plus size={18} /> Nueva entrada
            </Link>
          </>
        }
      />
      {!data ? (
        <Skeleton height={300} />
      ) : data.entries.length === 0 ? (
        <EmptyState icon={<Feather />} title="Tu diario está en blanco" action={<Link to="/diario/nuevo" className="btn primary">Escribir la primera entrada</Link>}>
          Reflexiones, citas breves, preguntas, teorías y lecciones aprendidas. Todo queda en tu dispositivo.
        </EmptyState>
      ) : (
        <>
          <div className="toolbar">
            <div className="search-input">
              <Search size={18} />
              <input className="input" type="search" placeholder="Buscar en el diario…" aria-label="Buscar en el diario" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <select className="select" style={{ width: 'auto' }} aria-label="Tipo" value={type} onChange={(e) => setType(e.target.value as JournalEntryType | '')}>
              <option value="">Todos los tipos</option>
              {Object.entries(JOURNAL_TYPE_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
            <select className="select" style={{ width: 'auto', maxWidth: 220 }} aria-label="Libro" value={bookId} onChange={(e) => setBookId(e.target.value)}>
              <option value="">Todos los libros</option>
              {data.books
                .filter((b) => prefs.showDemo || !b.isDemo)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
            </select>
            <button className="chip" aria-pressed={favOnly} onClick={() => setFavOnly((f) => !f)}>
              Favoritas
            </button>
          </div>
          {filtered.length === 0 ? (
            <EmptyState icon={<Search />} title="Sin resultados" />
          ) : (
            <JournalList entries={filtered} bookTitles={titles} sections={sections} />
          )}
        </>
      )}
    </div>
  );
}
