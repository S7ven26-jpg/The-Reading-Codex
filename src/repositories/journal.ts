import { z } from 'zod';
import { db } from '../db/db';
import type { ID, JournalEntry } from '../domain/types';
import { firstError } from '../domain/validation';
import { stamp } from '../domain/util';
import { bump, logChange } from './history';
import { ValidationError } from './books';

export const journalInputSchema = z.object({
  type: z.enum(['reflection', 'note', 'quote', 'question', 'theory', 'opinion', 'lesson', 'summary', 'chapter-rating']),
  bookId: z.string().optional(),
  sectionId: z.string().optional(),
  title: z.string().trim().max(200).optional(),
  body: z.string().trim().min(1, 'La entrada no puede estar vacía').max(50000),
  tags: z.array(z.string().trim().min(1).max(60)).max(30),
  favorite: z.boolean(),
  rating: z.number().min(1).max(5).optional(),
  page: z.number().int().min(0).optional(),
  linkedEntityIds: z.array(z.string()).max(50).default([])
});

export type JournalInput = z.input<typeof journalInputSchema>;

/** Las citas se limitan a fragmentos breves por respeto a los derechos de autor. */
export const MAX_QUOTE_CHARS = 600;

function parse(input: JournalInput) {
  const r = journalInputSchema.safeParse(input);
  if (!r.success) throw new ValidationError(firstError(r.error));
  if (r.data.type === 'quote' && r.data.body.length > MAX_QUOTE_CHARS) {
    throw new ValidationError(`Las citas deben ser breves (máximo ${MAX_QUOTE_CHARS} caracteres).`);
  }
  return r.data;
}

export async function createEntry(input: JournalInput, opts: { isDemo?: boolean } = {}): Promise<ID> {
  const data = parse(input);
  const entry: JournalEntry = stamp({ ...data, authorship: 'user' as const, title: data.title || undefined }, opts.isDemo);
  await db.journal.add(entry);
  return entry.id;
}

export async function updateEntry(id: ID, input: JournalInput): Promise<void> {
  const data = parse(input);
  const existing = await db.journal.get(id);
  if (!existing) throw new Error('La entrada no existe');
  await db.journal.put(bump(existing, { ...data, title: data.title || undefined }));
  await logChange('journal', id, 'update', { before: existing, isDemo: existing.isDemo });
}

export async function deleteEntry(id: ID): Promise<void> {
  const existing = await db.journal.get(id);
  if (!existing) return;
  await db.journal.delete(id);
  await logChange('journal', id, 'delete', { before: existing, summary: 'Entrada del diario eliminada', isDemo: existing.isDemo });
}

export async function toggleEntryFavorite(id: ID): Promise<void> {
  const e = await db.journal.get(id);
  if (e) await db.journal.put(bump(e, { favorite: !e.favorite }));
}
