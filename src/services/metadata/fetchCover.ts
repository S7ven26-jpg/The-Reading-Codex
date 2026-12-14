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
