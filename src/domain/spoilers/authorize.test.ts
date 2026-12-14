import { describe, expect, it } from 'vitest';
import { authorize, buildSpoilerContext, filterAuthorizedEdges } from './authorize';
import type { DiscoveryRef, SpoilerMode } from '../types';

const sections = [
  { id: 'a0', bookId: 'A', order: 0 },
  { id: 'a1', bookId: 'A', order: 1 },
  { id: 'a2', bookId: 'A', order: 2 },
  { id: 'a3', bookId: 'A', order: 3 },
  { id: 'b0', bookId: 'B', order: 0 }
];

const ref = (sectionId: string | undefined, extra: Partial<DiscoveryRef> = {}): DiscoveryRef => ({
  bookId: 'A',
  sectionId,
  scope: 'section',
  spoilerLevel: 1,
  verificationStatus: 'verified',
  userApproved: true,
  ...extra
});

const ctx = (mode: SpoilerMode = 'strict', lastCompleted?: string, extra: { status?: 'reading' | 'completed' | 'rereading'; everCompleted?: boolean; current?: string; free?: boolean } = {}) =>
  buildSpoilerContext({
    mode,
    freeConfirmed: extra.free,
    sections,
    progress: [
      {
        bookId: 'A',
        status: extra.status ?? 'reading',
        everCompleted: extra.everCompleted ?? false,
        lastCompletedSectionId: lastCompleted,
        currentSectionId: extra.current
      }
    ]
  });

describe('motor anti-spoilers: authorize()', () => {
  it('permite lo descubierto hasta el último capítulo completado (incluido)', () => {
    const c = ctx('strict', 'a1');
    expect(authorize(ref('a0'), c).allowed).toBe(true);
    expect(authorize(ref('a1'), c).allowed).toBe(true);
  });

  it('bloquea capítulos futuros', () => {
    expect(authorize(ref('a2'), ctx('strict', 'a1'))).toEqual({ allowed: false, reason: 'future-section' });
  });

  it('bloquea todo si aún no se ha completado ninguna sección', () => {
    expect(authorize(ref('a0'), ctx('strict', undefined)).allowed).toBe(false);
  });

  it('bloquea datos sin referencia, con sección desconocida o incierta', () => {
    const c = ctx('strict', 'a3');
    expect(authorize(undefined, c).allowed).toBe(false);
    expect(authorize(ref(undefined), c).allowed).toBe(false);
    expect(authorize(ref('zz'), c)).toEqual({ allowed: false, reason: 'unknown-section' });
    expect(authorize(ref('a0', { verificationStatus: 'uncertain' }), c)).toEqual({ allowed: false, reason: 'uncertain' });
  });

  it('bloquea una sección que pertenece a otro libro aunque el id exista', () => {
    expect(authorize(ref('b0'), ctx('strict', 'a3')).allowed).toBe(false);
  });

  it('bloquea propuestas no aprobadas (p. ej. IA)', () => {
    expect(authorize(ref('a0', { verificationStatus: 'unverified', userApproved: false }), ctx('strict', 'a3')))
      .toEqual({ allowed: false, reason: 'not-approved' });
  });

  it('bloquea libros no iniciados (otros libros de la saga)', () => {
    expect(authorize(ref('b0', { bookId: 'B' }), ctx('strict', 'a3'))).toEqual({ allowed: false, reason: 'book-not-started' });
  });

  it('retroceder el progreso vuelve a ocultar el contenido', () => {
    expect(authorize(ref('a3'), ctx('strict', 'a3')).allowed).toBe(true);
    expect(authorize(ref('a3'), ctx('strict', 'a1')).allowed).toBe(false);
  });

  it('libro completado: todo su contenido es visible', () => {
    expect(authorize(ref('a3'), ctx('strict', undefined, { status: 'completed' })).allowed).toBe(true);
  });

  it('modo contextual: permite el capítulo actual solo si el usuario lo aportó', () => {
    const c = ctx('contextual', 'a1', { current: 'a2' });
    expect(authorize(ref('a2'), c).allowed).toBe(true);
    expect(authorize(ref('a2', { userApproved: false, verificationStatus: 'verified' }), c).allowed).toBe(false);
    expect(authorize(ref('a3'), c).allowed).toBe(false);
    expect(authorize(ref('a2'), ctx('strict', 'a1', { current: 'a2' })).allowed).toBe(false);
  });

  it('modo relectura: permite libros completados alguna vez aunque se esté releyendo', () => {
    const rereading = { status: 'rereading' as const, everCompleted: true };
    expect(authorize(ref('a3'), ctx('reread', undefined, rereading)).allowed).toBe(true);
    expect(authorize(ref('a3'), ctx('strict', undefined, rereading)).allowed).toBe(false);
  });

  it('modo libre solo actúa con confirmación explícita', () => {
    expect(authorize(ref('a3'), ctx('free', 'a0')).allowed).toBe(false);
    expect(authorize(ref('a3'), ctx('free', 'a0', { free: true })).allowed).toBe(true);
  });

  it('scope book-start: visible solo si el libro está iniciado', () => {
    const r = ref(undefined, { scope: 'book-start' });
    expect(authorize(r, ctx('strict', 'a0')).allowed).toBe(true);
    const pending = buildSpoilerContext({ mode: 'strict', sections, progress: [{ bookId: 'A', status: 'pending', everCompleted: false }] });
    expect(authorize(r, pending).allowed).toBe(false);
  });
});

describe('filterAuthorizedEdges()', () => {
  it('oculta relaciones cuyo extremo está bloqueado aunque la relación esté permitida', () => {
    const edges = [
      { id: 'r1', fromId: 'x', toId: 'y', discovery: ref('a0') },
      { id: 'r2', fromId: 'x', toId: 'z', discovery: ref('a0') }
    ];
    const visible = filterAuthorizedEdges(edges, (e) => e.discovery, new Set(['x', 'y']), ctx('strict', 'a1'));
    expect(visible.map((e) => e.id)).toEqual(['r1']);
  });
});
