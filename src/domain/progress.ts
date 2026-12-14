import type { BookSection, Edition, ReadingProgress, ReadingSession } from './types';
import { clamp } from './util';

export function readingUnits(sections: readonly BookSection[]): BookSection[] {
  return sections.filter((s) => s.countsAsReadingUnit).sort((a, b) => a.order - b.order);
}

/**
 * Porcentaje de progreso con la mejor fuente disponible:
 * completado → páginas → audio → secciones completadas → porcentaje manual.
 */
export function computePercent(
  progress: ReadingProgress | undefined,
  edition: Edition | undefined,
  sections: readonly BookSection[]
): number {
  if (!progress) return 0;
  if (progress.status === 'completed') return 100;
  if (edition?.pageCount && progress.currentPage != null) {
    return clamp(Math.round((progress.currentPage / edition.pageCount) * 100), 0, 100);
  }
  if (edition?.audioMinutes && progress.audioPositionMin != null) {
    return clamp(Math.round((progress.audioPositionMin / edition.audioMinutes) * 100), 0, 100);
  }
  const units = readingUnits(sections);
  if (units.length && progress.lastCompletedSectionId) {
    const idx = units.findIndex((s) => s.id === progress.lastCompletedSectionId);
    if (idx >= 0) return clamp(Math.round(((idx + 1) / units.length) * 100), 0, 100);
  }
  return clamp(Math.round(progress.percent ?? 0), 0, 100);
}

/** Siguiente unidad de lectura tras la última completada (o la primera). */
export function nextSection(
  sections: readonly BookSection[],
  lastCompletedId?: string
): BookSection | undefined {
  const units = readingUnits(sections);
  if (!lastCompletedId) return units[0];
  const idx = units.findIndex((s) => s.id === lastCompletedId);
  return idx >= 0 ? units[idx + 1] : units[0];
}

export function sectionLabel(s?: Pick<BookSection, 'label' | 'title'>): string {
  if (!s) return '—';
  return s.title ? `${s.label} · ${s.title}` : s.label;
}

/**
 * Ritmo real (páginas por minuto) calculado a partir de sesiones terminadas con páginas.
 * Devuelve null si no hay datos suficientes: nunca se inventa una estimación.
 */
export function pagesPerMinute(sessions: readonly ReadingSession[]): number | null {
  const usable = sessions.filter(
    (s) =>
      s.state === 'finished' &&
      s.activeMs >= 5 * 60000 &&
      s.startPage != null &&
      s.endPage != null &&
      s.endPage > s.startPage
  );
  if (usable.length < 2) return null;
  const pages = usable.reduce((acc, s) => acc + (s.endPage! - s.startPage!), 0);
  const minutes = usable.reduce((acc, s) => acc + s.activeMs / 60000, 0);
  return minutes > 0 ? pages / minutes : null;
}

export function estimateRemainingMs(
  progress: ReadingProgress | undefined,
  edition: Edition | undefined,
  sessions: readonly ReadingSession[]
): number | null {
  if (!progress || !edition?.pageCount || progress.currentPage == null) return null;
  const rate = pagesPerMinute(sessions);
  if (!rate) return null;
  const remaining = Math.max(0, edition.pageCount - progress.currentPage);
  return (remaining / rate) * 60000;
}

/** Duración efectiva de una sesión, incluyendo el tramo en curso si está activa. */
export function sessionElapsedMs(s: ReadingSession, now = Date.now()): number {
  if (s.state === 'active' && s.resumedAt) return s.activeMs + (now - new Date(s.resumedAt).getTime());
  return s.activeMs;
}
