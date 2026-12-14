import type { BaseRecord, ID, ISODate } from './types';

export function newId(): ID {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // Respaldo para navegadores antiguos (Safari < 15.4).
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export const nowISO = (): ISODate => new Date().toISOString();

/** Clave normalizada: minúsculas, sin acentos, sin artículos iniciales ni puntuación. */
export function normalizeKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^(el|la|los|las|the|a|an|un|una)\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizeIsbn(isbn?: string): string | undefined {
  if (!isbn) return undefined;
  const clean = isbn.replace(/[^0-9Xx]/g, '').toUpperCase();
  return clean.length === 10 || clean.length === 13 ? clean : undefined;
}

export function stamp<T extends object>(data: T, isDemo?: boolean): T & BaseRecord {
  const now = nowISO();
  return { id: newId(), createdAt: now, updatedAt: now, rev: 1, ...(isDemo ? { isDemo } : {}), ...data } as T &
    BaseRecord;
}

/** Fecha local AAAA-MM-DD (para rachas y calendarios en la zona horaria del usuario). */
export function localDay(iso: ISODate | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDate(iso?: ISODate, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('es', opts).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function formatRelative(iso?: ISODate): string {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  const min = Math.round(diff / 60000);
  if (Math.abs(min) < 60) return rtf.format(-min, 'minute');
  const h = Math.round(min / 60);
  if (Math.abs(h) < 24) return rtf.format(-h, 'hour');
  const d = Math.round(h / 24);
  if (Math.abs(d) < 30) return rtf.format(-d, 'day');
  return formatDate(iso);
}

export function formatDuration(ms: number): string {
  const totalMin = Math.round(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function splitList(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function uniq<T>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}
