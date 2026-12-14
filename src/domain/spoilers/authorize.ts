/**
 * MOTOR ANTI-SPOILERS — función central de autorización narrativa.
 *
 * Es lógica de negocio pura (sin React, sin IndexedDB) y la reutilizan TODOS los
 * módulos: búsqueda, Living Codex, compañero IA, estadísticas, exportaciones parciales…
 * Ningún componente visual decide por su cuenta qué se muestra.
 *
 * Regla de oro: ante la duda, BLOQUEAR.
 */
import type {
  BookProgressInput,
  BookSectionInput,
  SpoilerContext,
  SpoilerDecision
} from './context';
import type { DiscoveryRef, ID, SpoilerMode } from '../types';

export function authorize(ref: DiscoveryRef | undefined, ctx: SpoilerContext): SpoilerDecision {
  // Modo Libre: solo con confirmación explícita y vigente.
  if (ctx.mode === 'free' && ctx.freeConfirmed) return { allowed: true };

  if (!ref || !ref.bookId) return { allowed: false, reason: 'no-reference' };
  if (ref.verificationStatus === 'uncertain') return { allowed: false, reason: 'uncertain' };
  // Datos propuestos (p. ej. por IA) que nadie ha aprobado nunca se tratan como hechos.
  if (ref.verificationStatus === 'unverified' && !ref.userApproved) {
    return { allowed: false, reason: 'not-approved' };
  }

  const book = ctx.books.get(ref.bookId);
  if (!book) return { allowed: false, reason: 'book-not-started' };

  const mode: SpoilerMode = ctx.mode === 'free' ? 'strict' : ctx.mode;
  const bookFullyKnown =
    book.status === 'completed' || (mode === 'reread' && book.everCompleted);

  if (ref.scope === 'book-start' && !ref.sectionId) {
    const started =
      bookFullyKnown ||
      book.status !== 'pending' ||
      book.lastCompletedOrder !== null ||
      book.currentOrder !== null;
    return started ? { allowed: true } : { allowed: false, reason: 'book-not-started' };
  }

  if (!ref.sectionId) return { allowed: false, reason: 'no-reference' };
  const section = ctx.sections.get(ref.sectionId);
  if (!section || section.bookId !== ref.bookId) return { allowed: false, reason: 'unknown-section' };

  if (bookFullyKnown) return { allowed: true };

  if (book.lastCompletedOrder !== null && section.order <= book.lastCompletedOrder) {
    return { allowed: true };
  }

  if (
    mode === 'contextual' &&
    book.currentOrder !== null &&
    section.order === book.currentOrder &&
    ref.userApproved
  ) {
    return { allowed: true };
  }

  return { allowed: false, reason: 'future-section' };
}

export const isAllowed = (ref: DiscoveryRef | undefined, ctx: SpoilerContext): boolean =>
  authorize(ref, ctx).allowed;

/** Filtra cualquier colección usando la referencia de cada elemento. */
export function filterAuthorized<T>(
  items: readonly T[],
  getRef: (item: T) => DiscoveryRef | undefined,
  ctx: SpoilerContext
): T[] {
  return items.filter((item) => isAllowed(getRef(item), ctx));
}

/**
 * Relaciones/aristas: solo visibles si la relación Y sus dos extremos están permitidos.
 * Así un grafo nunca muestra un nodo bloqueado "por la puerta de atrás".
 */
export function filterAuthorizedEdges<T extends { fromId: ID; toId: ID }>(
  edges: readonly T[],
  getRef: (edge: T) => DiscoveryRef | undefined,
  allowedNodeIds: ReadonlySet<ID>,
  ctx: SpoilerContext
): T[] {
  return edges.filter(
    (e) => allowedNodeIds.has(e.fromId) && allowedNodeIds.has(e.toId) && isAllowed(getRef(e), ctx)
  );
}

/** Construye el contexto a partir de datos planos (sin acceso a base de datos). */
export function buildSpoilerContext(input: {
  mode: SpoilerMode;
  freeConfirmed?: boolean;
  sections: readonly BookSectionInput[];
  progress: readonly BookProgressInput[];
}): SpoilerContext {
  const sections = new Map<ID, { bookId: ID; order: number }>();
  for (const s of input.sections) sections.set(s.id, { bookId: s.bookId, order: s.order });

  const books: SpoilerContext['books'] = new Map();
  for (const p of input.progress) {
    const last = p.lastCompletedSectionId ? sections.get(p.lastCompletedSectionId) : undefined;
    const current = p.currentSectionId ? sections.get(p.currentSectionId) : undefined;
    books.set(p.bookId, {
      status: p.status,
      everCompleted: p.everCompleted,
      lastCompletedOrder: last && last.bookId === p.bookId ? last.order : null,
      currentOrder: current && current.bookId === p.bookId ? current.order : null
    });
  }
  return { mode: input.mode, freeConfirmed: input.freeConfirmed ?? false, sections, books };
}

export const REASON_LABEL: Record<Exclude<SpoilerDecision, { allowed: true }>['reason'], string> = {
  'no-reference': 'Sin referencia de descubrimiento',
  uncertain: 'Referencia incierta: pendiente de revisión',
  'not-approved': 'Propuesta no aprobada',
  'unknown-section': 'Sección desconocida',
  'book-not-started': 'Libro no iniciado',
  'future-section': 'Aún no has llegado a este punto'
};
