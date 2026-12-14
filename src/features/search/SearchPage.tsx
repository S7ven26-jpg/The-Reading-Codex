import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookMarked, Feather, Library, Search } from 'lucide-react';
import { db } from '../../db/db';
import { TopBar } from '../../components/layout/AppShell';
import { DemoBadge, EmptyState } from '../../components/ui';
import { CODEX_KIND_LABEL, JOURNAL_TYPE_LABEL } from '../../domain/labels';
import { searchAll } from '../../domain/search';
import { useLibrary, usePrefs } from '../../hooks/useData';
import { useAuthorizedCodex } from '../codex/shared';

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const lib = useLibrary();
  const prefs = usePrefs();
  const codex = useAuthorizedCodex();
  const journal = useLiveQuery(() => db.journal.toArray(), []);

  const books = useMemo(
    () =>
      lib.views.map((v) => ({
        id: v.book.id,
        title: v.book.title,
        subtitle: [v.authors.join(', '), v.series?.name].filter(Boolean).join(' · '),
        haystack: [v.book.title, v.book.originalTitle, ...v.authors, v.series?.name, v.universe?.name, ...v.book.tags].filter(Boolean).join(' '),
        isDemo: v.book.isDemo
      })),
    [lib.views]
  );
  const results = useMemo(
    () => searchAll(query, { books, codex: codex ?? [], journal: journal ?? [], includeDemo: prefs.showDemo }),
    [query, books, codex, journal, prefs.showDemo]
  );
  const total = results.books.length + results.codex.length + results.journal.length;

  return (
    <div>
      <TopBar title="Buscar" back />
      <div className="search-input" style={{ marginBottom: 'var(--space-6)' }}>
        <Search size={18} />
        <input className="input" type="search" autoFocus placeholder="Libros, personajes, lugares, notas…" aria-label="Búsqueda global" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {query.trim().length < 2 ? (
        <p className="small faint">Escribe al menos dos letras. Los registros del Living Codex que aún no has descubierto nunca aparecen en los resultados.</p>
      ) : total === 0 ? (
        <EmptyState icon={<Search />} title="Sin resultados">
          Nada coincide con «{query}» entre lo que ya has descubierto.
        </EmptyState>
      ) : (
        <div className="stack lg">
          {results.books.length > 0 && (
            <section className="stack">
              <h2 className="section-title">
                <Library size={13} style={{ verticalAlign: '-2px' }} /> Libros
              </h2>
              <div className="list">
                {results.books.map((b) => (
                  <Link key={b.id} to={`/libro/${b.id}`} className="list-item">
                    <div className="grow">
                      <div className="title-serif" style={{ fontSize: 'var(--text-lg)' }}>
                        {b.title}
                      </div>
                      <div className="xs muted">{b.subtitle}</div>
                    </div>
                    {b.isDemo && <DemoBadge />}
                  </Link>
                ))}
              </div>
            </section>
          )}
          {results.codex.length > 0 && (
            <section className="stack">
              <h2 className="section-title">
                <BookMarked size={13} style={{ verticalAlign: '-2px' }} /> Living Codex
              </h2>
              <div className="list">
                {results.codex.map((v) => (
                  <Link key={v.entity.id} to={`/codice/${v.entity.id}`} className="list-item">
                    <span className="monogram" style={{ width: 32, height: 32 }}>
                      {v.entity.name.charAt(0)}
                    </span>
                    <div className="grow">
                      <div>{v.entity.name}</div>
                      <div className="xs muted">{CODEX_KIND_LABEL[v.entity.kind]}</div>
                    </div>
                    {v.entity.isDemo && <DemoBadge />}
                  </Link>
                ))}
              </div>
            </section>
          )}
          {results.journal.length > 0 && (
            <section className="stack">
              <h2 className="section-title">
                <Feather size={13} style={{ verticalAlign: '-2px' }} /> Diario
              </h2>
              <div className="list">
                {results.journal.map((j) => (
                  <Link key={j.id} to={`/diario/${j.id}`} className="list-item">
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="truncate">{j.title ?? j.body}</div>
                      <div className="xs muted">{JOURNAL_TYPE_LABEL[j.type]}</div>
                    </div>
                    {j.isDemo && <DemoBadge />}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
