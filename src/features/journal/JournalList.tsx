import { Link } from 'react-router-dom';
import { Bot, Star } from 'lucide-react';
import type { BookSection, JournalEntry } from '../../domain/types';
import { JOURNAL_TYPE_LABEL } from '../../domain/labels';
import { formatDate } from '../../domain/util';
import { DemoBadge, StarRating } from '../../components/ui';

export function JournalList({ entries, bookTitles, sections }: { entries: JournalEntry[]; bookTitles: Map<string, string>; sections: Map<string, BookSection> }) {
  return (
    <div className="stack">
      {entries.map((e) => (
        <Link key={e.id} to={`/diario/${e.id}`} className={`journal-entry ${e.type === 'quote' ? 'quote' : ''}`}>
          <div className="row between" style={{ gap: 8 }}>
            <div className="row wrap" style={{ gap: 6, minWidth: 0 }}>
              <span className="badge">{JOURNAL_TYPE_LABEL[e.type]}</span>
              {e.authorship === 'ai' && (
                <span className="badge ai">
                  <Bot size={11} /> IA
                </span>
              )}
              {e.isDemo && <DemoBadge />}
              {e.favorite && <Star size={14} fill="var(--c-accent)" color="var(--c-accent)" aria-label="Favorita" />}
            </div>
            <span className="xs faint nowrap">{formatDate(e.createdAt)}</span>
          </div>
          {e.title && (
            <div className="title-serif" style={{ fontSize: 'var(--text-lg)', marginTop: 6 }}>
              {e.title}
            </div>
          )}
          <div className="body">{e.body}</div>
          <div className="row wrap xs faint" style={{ marginTop: 8, gap: 8 }}>
            {e.bookId && <span>{bookTitles.get(e.bookId) ?? 'Libro eliminado'}</span>}
            {e.sectionId && sections.get(e.sectionId) && <span>· {sections.get(e.sectionId)!.label}</span>}
            {e.page != null && <span>· p. {e.page}</span>}
            {e.rating ? <StarRating value={e.rating} size={11} /> : null}
            {e.tags.map((t) => (
              <span key={t}>#{t}</span>
            ))}
          </div>
        </Link>
      ))}
    </div>
  );
}
