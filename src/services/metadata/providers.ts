/**
 * Proveedores OPCIONALES de metadatos bibliográficos.
 * - Open Library: API pública sin clave, CORS habilitado. https://openlibrary.org/developers/api
 * - Google Books: búsqueda pública sin clave para volúmenes bajos (con límites de uso).
 * La app funciona igual sin ellos: siempre se puede añadir un libro a mano.
 * Solo se envía el texto de búsqueda; ningún otro dato personal.
 */
import type { BookFormat } from '../../domain/types';

export interface MetadataResult {
  provider: 'openlibrary' | 'googlebooks';
  externalId: string;
  title: string;
  authors: string[];
  publicationDate?: string;
  isbn?: string;
  pageCount?: number;
  language?: string;
  publisher?: string;
  coverUrl?: string;
  description?: string;
  subjects: string[];
  format?: BookFormat;
}

export interface MetadataProvider {
  id: MetadataResult['provider'];
  name: string;
  search(query: string, signal?: AbortSignal): Promise<MetadataResult[]>;
}

const stripHtml = (s?: string) =>
  s
    ?.replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const isIsbn = (q: string) => /^[0-9Xx-]{10,17}$/.test(q.trim()) && q.replace(/[^0-9Xx]/g, '').length >= 10;

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`El servicio respondió ${res.status}`);
  return res.json();
}

const LANG_MAP: Record<string, string> = { spa: 'es', eng: 'en', fre: 'fr', ger: 'de', ita: 'it', por: 'pt' };

export const openLibrary: MetadataProvider = {
  id: 'openlibrary',
  name: 'Open Library',
  async search(query, signal) {
    const q = query.trim();
    const params = new URLSearchParams({
      fields: 'key,title,author_name,first_publish_year,isbn,number_of_pages_median,cover_i,subject,language,publisher',
      limit: '12'
    });
    if (isIsbn(q)) params.set('isbn', q.replace(/[^0-9Xx]/g, ''));
    else params.set('q', q);
    const data = (await getJson(`https://openlibrary.org/search.json?${params}`, signal)) as { docs?: Record<string, unknown>[] };
    return (data.docs ?? []).map((d) => {
      const isbns = (d.isbn as string[] | undefined) ?? [];
      const langs = (d.language as string[] | undefined) ?? [];
      return {
        provider: 'openlibrary' as const,
        externalId: String(d.key ?? ''),
        title: String(d.title ?? 'Sin título'),
        authors: (d.author_name as string[] | undefined) ?? [],
        publicationDate: d.first_publish_year ? String(d.first_publish_year) : undefined,
        isbn: isbns.find((i) => i.length === 13) ?? isbns[0],
        pageCount: typeof d.number_of_pages_median === 'number' ? d.number_of_pages_median : undefined,
        language: langs.includes('spa') ? 'es' : langs[0] ? LANG_MAP[langs[0]] ?? langs[0] : undefined,
        publisher: ((d.publisher as string[] | undefined) ?? [])[0],
        coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : undefined,
        subjects: ((d.subject as string[] | undefined) ?? []).slice(0, 8)
      };
    });
  }
};

export const googleBooks: MetadataProvider = {
  id: 'googlebooks',
  name: 'Google Books',
  async search(query, signal) {
    const q = query.trim();
    const params = new URLSearchParams({ q: isIsbn(q) ? `isbn:${q.replace(/[^0-9Xx]/g, '')}` : q, maxResults: '12', printType: 'books' });
    const data = (await getJson(`https://www.googleapis.com/books/v1/volumes?${params}`, signal)) as { items?: { id: string; volumeInfo: Record<string, unknown> }[] };
    return (data.items ?? []).map(({ id, volumeInfo: v }) => {
      const ids = (v.industryIdentifiers as { type: string; identifier: string }[] | undefined) ?? [];
      const images = v.imageLinks as Record<string, string> | undefined;
      const cover = images?.thumbnail ?? images?.smallThumbnail;
      return {
        provider: 'googlebooks' as const,
        externalId: id,
        title: [v.title, v.subtitle].filter(Boolean).join(': ') || 'Sin título',
        authors: (v.authors as string[] | undefined) ?? [],
        publicationDate: v.publishedDate as string | undefined,
        isbn: ids.find((i) => i.type === 'ISBN_13')?.identifier ?? ids.find((i) => i.type === 'ISBN_10')?.identifier,
        pageCount: typeof v.pageCount === 'number' && v.pageCount > 0 ? v.pageCount : undefined,
        language: v.language as string | undefined,
        publisher: v.publisher as string | undefined,
        coverUrl: cover?.replace(/^http:/, 'https:'),
        description: stripHtml(v.description as string | undefined),
        subjects: ((v.categories as string[] | undefined) ?? []).slice(0, 8)
      };
    });
  }
};

export const PROVIDERS = { openLibrary, googleBooks };
