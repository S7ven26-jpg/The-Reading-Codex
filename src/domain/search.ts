import type { AuthorizedEntityView } from '../repositories/codex';
import type { JournalEntry } from './types';
import { normalizeKey } from './util';

export interface SearchableBook {
  id: string;
  title: string;
  subtitle: string;
  haystack: string;
  isDemo?: boolean;
}

export interface SearchResults {
  books: SearchableBook[];
  codex: AuthorizedEntityView[];
  journal: JournalEntry[];
}

/**
 * Búsqueda global. IMPORTANTE: `codex` debe ser la salida de authorizedCodex():
 * esta función nunca recibe registros bloqueados, por lo que no puede filtrarlos.
 */
export function searchAll(
  query: string,
  input: { books: SearchableBook[]; codex: AuthorizedEntityView[]; journal: JournalEntry[]; includeDemo: boolean }
): SearchResults {
  const q = normalizeKey(query);
  if (q.length < 2) return { books: [], codex: [], journal: [] };
  const terms = q.split(' ').filter(Boolean);
  const match = (text: string) => {
    const t = normalizeKey(text);
    return terms.every((term) => t.includes(term));
  };
  const demoOk = (x: { isDemo?: boolean }) => input.includeDemo || !x.isDemo;
  return {
    books: input.books.filter((b) => demoOk(b) && match(b.haystack)).slice(0, 20),
    codex: input.codex
      .filter((v) => demoOk(v.entity) && match([v.entity.name, ...v.facts.map((f) => f.value)].join(' ')))
      .slice(0, 20),
    journal: input.journal.filter((j) => demoOk(j) && match([j.title ?? '', j.body, ...j.tags].join(' '))).slice(0, 20)
  };
}
