/**
 * Buscador de portadas (Open Library y, opcionalmente, Google Books).
 * Se ejecuta en el navegador del usuario; solo envía título, autor o ISBN.
 * Prioriza ediciones en español. Las portadas pertenecen a sus editoriales: se usan
 * como referencia visual de tu propia biblioteca, nunca se redistribuyen.
 */

export interface CoverCandidate {
  id: string;
  url: string; // tamaño grande
  thumb: string; // miniatura para elegir
  source: 'openlibrary' | 'googlebooks';
  spanish: boolean;
  label: string;
}

const OL_COVER = (id: number, size: 'M' | 'L') => `https://covers.openlibrary.org/b/id/${id}-${size}.jpg`;

interface OLDoc {
  key?: string;
  title?: string;
  cover_i?: number;
  language?: string[];
  editions?: { docs?: { key?: string; title?: string; cover_i?: number; language?: string[] }[] };
}

/** Convierte una respuesta de búsqueda de Open Library en candidatas (español primero, sin duplicados). */
export function parseOpenLibrary(data: { docs?: OLDoc[] }): CoverCandidate[] {
  const out: CoverCandidate[] = [];
  const seen = new Set<number>();
  const push = (cover: number | undefined, spanish: boolean, label: string) => {
    if (!cover || cover < 0 || seen.has(cover)) return;
    seen.add(cover);
    out.push({ id: `ol-${cover}`, url: OL_COVER(cover, 'L'), thumb: OL_COVER(cover, 'M'), source: 'openlibrary', spanish, label });
  };
  for (const doc of data.docs ?? []) {
    for (const ed of doc.editions?.docs ?? []) {
      const es = (ed.language ?? []).includes('spa');
      push(ed.cover_i, es, es ? `Edición en español${ed.title ? ` · ${ed.title}` : ''}` : `Edición${ed.title ? ` · ${ed.title}` : ''}`);
    }
    push(doc.cover_i, false, `Portada principal${doc.title ? ` · ${doc.title}` : ''}`);
  }
  return out.sort((a, b) => Number(b.spanish) - Number(a.spanish));
}

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`El servicio respondió ${res.status}`);
  return res.json();
}

const OL_FIELDS = 'key,title,cover_i,language,editions,editions.key,editions.title,editions.cover_i,editions.language';

async function olQuery(params: Record<string, string>, signal?: AbortSignal): Promise<CoverCandidate[]> {
  const search = new URLSearchParams({ fields: OL_FIELDS, limit: '5', lang: 'es', ...params });
  const data = (await getJson(`https://openlibrary.org/search.json?${search}`, signal)) as { docs?: OLDoc[] };
  return parseOpenLibrary(data);
}

/**
 * Estrategias en cascada: muchos libros están catalogados con su título original,
 * así que si la búsqueda exacta (título + autor) no da portadas se prueba una
 * búsqueda general, el título original y, por último, solo el título.
 */
export function searchStrategies(q: { title: string; author?: string; isbn?: string; originalTitle?: string; freeText?: string }): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  if (q.freeText?.trim()) return [{ q: q.freeText.trim() }];
  const isbn = q.isbn?.replace(/[^0-9Xx]/g, '');
  if (isbn && isbn.length >= 10) out.push({ isbn });
  const shortTitle = q.title.includes(':') ? q.title.split(':').slice(1).join(':').trim() : undefined;
  out.push(q.author ? { title: q.title, author: q.author } : { title: q.title });
  out.push({ q: [q.title, q.author].filter(Boolean).join(' ') });
  if (q.originalTitle) out.push(q.author ? { title: q.originalTitle, author: q.author } : { title: q.originalTitle });
  if (shortTitle) out.push({ q: [shortTitle, q.author].filter(Boolean).join(' ') });
  if (q.author) out.push({ title: q.title });
  return out;
}

async function searchOpenLibrary(q: { title: string; author?: string; isbn?: string; originalTitle?: string; freeText?: string }, signal?: AbortSignal) {
  for (const params of searchStrategies(q)) {
    const found = await olQuery(params, signal);
    if (found.length) return found;
  }
  return [];
}

/** Más ediciones de una obra (solo para el selector individual, para tener más opciones). */
async function moreOpenLibraryEditions(title: string, author: string | undefined, signal?: AbortSignal) {
  const params = new URLSearchParams({ title, fields: 'key', limit: '1' });
  if (author) params.set('author', author);
  const found = (await getJson(`https://openlibrary.org/search.json?${params}`, signal)) as { docs?: { key?: string }[] };
  const key = found.docs?.[0]?.key;
  if (!key) return [];
  const eds = (await getJson(`https://openlibrary.org${key}/editions.json?limit=60`, signal)) as {
    entries?: { title?: string; covers?: number[]; languages?: { key: string }[] }[];
  };
  return parseOpenLibrary({
    docs: [
      {
        editions: {
          docs: (eds.entries ?? []).map((e) => ({
            title: e.title,
            cover_i: e.covers?.find((c) => c > 0),
            language: (e.languages ?? []).map((l) => l.key.replace('/languages/', ''))
          }))
        }
      }
    ]
  });
}

async function searchGoogle(q: { title: string; author?: string; isbn?: string; freeText?: string }, signal?: AbortSignal): Promise<CoverCandidate[]> {
  const isbn = q.isbn?.replace(/[^0-9Xx]/g, '');
  const query = q.freeText?.trim() || (isbn && isbn.length >= 10 ? `isbn:${isbn}` : `intitle:${q.title}${q.author ? ` inauthor:${q.author}` : ''}`);
  const params = new URLSearchParams({ q: query, maxResults: '10', printType: 'books', langRestrict: 'es' });
  const data = (await getJson(`https://www.googleapis.com/books/v1/volumes?${params}`, signal)) as {
    items?: { id: string; volumeInfo: { title?: string; language?: string; imageLinks?: Record<string, string> } }[];
  };
  return (data.items ?? [])
    .filter((i) => i.volumeInfo.imageLinks?.thumbnail)
    .map((i) => {
      const thumb = i.volumeInfo.imageLinks!.thumbnail.replace(/^http:/, 'https:').replace('&edge=curl', '');
      return {
        id: `gb-${i.id}`,
        url: thumb.replace(/zoom=\d/, 'zoom=1'),
        thumb,
        source: 'googlebooks' as const,
        spanish: i.volumeInfo.language === 'es',
        label: `Google Books${i.volumeInfo.title ? ` · ${i.volumeInfo.title}` : ''}`
      };
    });
}

export async function findCovers(
  q: { title: string; author?: string; isbn?: string; originalTitle?: string; freeText?: string },
  opts: { openLibrary: boolean; googleBooks: boolean; thorough?: boolean; signal?: AbortSignal }
): Promise<CoverCandidate[]> {
  const tasks: Promise<CoverCandidate[]>[] = [];
  if (opts.openLibrary) {
    tasks.push(searchOpenLibrary(q, opts.signal));
    if (opts.thorough && !q.freeText) tasks.push(moreOpenLibraryEditions(q.title, q.author, opts.signal));
  }
  if (opts.googleBooks) tasks.push(searchGoogle(q, opts.signal));
  const settled = await Promise.allSettled(tasks);
  const all = settled.flatMap((s) => (s.status === 'fulfilled' ? s.value : []));
  if (!all.length && settled.length && settled.every((s) => s.status === 'rejected')) {
    throw new Error('No se pudo contactar con los catálogos de portadas.');
  }
  const seen = new Set<string>();
  return all
    .filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)))
    .sort((a, b) => Number(b.spanish) - Number(a.spanish));
}
