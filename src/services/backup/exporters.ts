import { db } from '../../db/db';
import { JOURNAL_TYPE_LABEL, STATUS_LABEL, FORMAT_LABEL } from '../../domain/labels';
import type { ID } from '../../domain/types';
import { localDay } from '../../domain/util';

/** Evita inyección de fórmulas al abrir el CSV en Excel/Numbers. */
export function csvCell(value: unknown): string {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: unknown[][]): string {
  // BOM para que Excel reconozca UTF-8 (acentos).
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}

export async function journalToMarkdown(opts: { includeDemo?: boolean; bookId?: ID } = {}): Promise<string> {
  const [entries, books, sections] = await Promise.all([db.journal.toArray(), db.books.toArray(), db.sections.toArray()]);
  const bookById = new Map(books.map((b) => [b.id, b]));
  const sectionById = new Map(sections.map((s) => [s.id, s]));
  const filtered = entries
    .filter((e) => (opts.includeDemo || !e.isDemo) && (!opts.bookId || e.bookId === opts.bookId))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const groups = new Map<string, typeof filtered>();
  for (const e of filtered) {
    const key = e.bookId ? bookById.get(e.bookId)?.title ?? 'Libro eliminado' : 'Sin libro';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(e);
  }

  const lines = ['# Diario de lectura — The Reading Codex', '', `_Exportado el ${localDay(new Date())}_`, ''];
  for (const [title, list] of groups) {
    lines.push(`## ${title}`, '');
    for (const e of list) {
      const section = e.sectionId ? sectionById.get(e.sectionId)?.label : undefined;
      const meta = [JOURNAL_TYPE_LABEL[e.type], localDay(e.createdAt), section, e.page != null ? `p. ${e.page}` : undefined, e.rating ? `${e.rating}/5` : undefined, e.authorship === 'ai' ? 'Generado por IA' : undefined]
        .filter(Boolean)
        .join(' · ');
      lines.push(`### ${e.title ?? JOURNAL_TYPE_LABEL[e.type]}${e.favorite ? ' ★' : ''}`, `_${meta}_`, '');
      lines.push(e.type === 'quote' ? e.body.split('\n').map((l) => `> ${l}`).join('\n') : e.body, '');
      if (e.tags.length) lines.push(e.tags.map((t) => `#${t.replace(/\s+/g, '-')}`).join(' '), '');
    }
  }
  if (!filtered.length) lines.push('_No hay entradas._');
  return lines.join('\n');
}

export async function booksCsv(includeDemo = false): Promise<string> {
  const [books, authors, series, progress, editions] = await Promise.all([
    db.books.toArray(),
    db.authors.toArray(),
    db.series.toArray(),
    db.progress.toArray(),
    db.editions.toArray()
  ]);
  const authorName = new Map(authors.map((a) => [a.id, a.name]));
  const seriesName = new Map(series.map((s) => [s.id, s.name]));
  const progressBy = new Map(progress.map((p) => [p.bookId, p]));
  const editionBy = new Map(editions.map((e) => [e.id, e]));
  const rows: unknown[][] = [['Título', 'Autor(es)', 'Saga', 'Orden', 'Estado', 'Formato', 'Páginas', 'Página actual', 'Inicio', 'Fin', 'Valoración', 'Favorito', 'Etiquetas']];
  for (const b of books.filter((b) => includeDemo || !b.isDemo)) {
    const p = progressBy.get(b.id);
    const e = b.activeEditionId ? editionBy.get(b.activeEditionId) : undefined;
    rows.push([
      b.title,
      b.authorIds.map((id) => authorName.get(id)).join('; '),
      b.seriesId ? seriesName.get(b.seriesId) : '',
      b.seriesOrder ?? '',
      p ? STATUS_LABEL[p.status] : '',
      e ? FORMAT_LABEL[e.format] : '',
      e?.pageCount ?? '',
      p?.currentPage ?? '',
      p?.startedAt ? localDay(p.startedAt) : '',
      p?.finishedAt ? localDay(p.finishedAt) : '',
      b.rating ?? '',
      b.favorite ? 'sí' : 'no',
      b.tags.join('; ')
    ]);
  }
  return toCsv(rows);
}

export async function sessionsCsv(includeDemo = false): Promise<string> {
  const [sessions, books] = await Promise.all([db.sessions.toArray(), db.books.toArray()]);
  const title = new Map(books.map((b) => [b.id, b.title]));
  const rows: unknown[][] = [['Fecha', 'Libro', 'Minutos', 'Página inicial', 'Página final', 'Páginas leídas', 'Estado']];
  for (const s of sessions.filter((s) => includeDemo || !s.isDemo).sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    rows.push([
      localDay(s.startedAt),
      title.get(s.bookId) ?? '',
      Math.round(s.activeMs / 60000),
      s.startPage ?? '',
      s.endPage ?? '',
      s.startPage != null && s.endPage != null ? Math.max(0, s.endPage - s.startPage) : '',
      s.state
    ]);
  }
  return toCsv(rows);
}

export function downloadText(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function safeFilename(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9 _.-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60) || 'codex';
}
