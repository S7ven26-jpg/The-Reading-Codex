import { z } from 'zod';

/** Esquemas de validación de entrada (formularios, importaciones, respuestas IA futuras). */

const optionalTrimmed = z
  .string()
  .trim()
  .max(4000)
  .optional()
  .transform((v) => (v ? v : undefined));

const optionalPositiveInt = z
  .number()
  .int('Debe ser un número entero')
  .positive('Debe ser mayor que cero')
  .max(100000)
  .optional();

export const editionInputSchema = z.object({
  label: optionalTrimmed,
  publisher: optionalTrimmed,
  language: optionalTrimmed,
  isbn: optionalTrimmed,
  format: z.enum(['physical', 'ebook', 'audiobook']),
  pageCount: optionalPositiveInt,
  audioMinutes: optionalPositiveInt
});

export const bookInputSchema = z.object({
  title: z.string().trim().min(1, 'El título es obligatorio').max(300),
  originalTitle: optionalTrimmed,
  authors: z.array(z.string().trim().min(1).max(200)).max(20),
  genres: z.array(
    z.enum([
      'epic-fantasy',
      'fantasy',
      'science-fiction',
      'mystery',
      'historical',
      'self-help',
      'science',
      'nonfiction',
      'other'
    ])
  ),
  subgenres: z.array(z.string().trim().max(80)).max(20),
  seriesName: optionalTrimmed,
  universeName: optionalTrimmed,
  seriesOrder: z.number().min(0).max(1000).optional(),
  publicationDate: optionalTrimmed,
  synopsis: optionalTrimmed,
  rating: z.number().min(0).max(5).optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(40),
  notes: optionalTrimmed,
  favorite: z.boolean(),
  themeId: z
    .enum(['auto', 'dark-academia', 'epic-fantasy', 'minimal-reader', 'parchment', 'light', 'dark', 'amoled'])
    .optional(),
  coverUrl: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^https:\/\//i.test(v), 'La URL de portada debe empezar por https://')
    .transform((v) => (v ? v : undefined)),
  metadataSource: z.enum(['manual', 'openlibrary', 'googlebooks', 'import']).optional(),
  externalIds: z.object({ openLibrary: z.string().optional(), googleBooks: z.string().optional() }).optional(),
  edition: editionInputSchema
});

export type BookInput = z.input<typeof bookInputSchema>;
export type BookInputParsed = z.output<typeof bookInputSchema>;

export function firstError(error: z.ZodError): string {
  const issue = error.issues[0];
  return issue ? `${issue.path.join('.') ? issue.path.join('.') + ': ' : ''}${issue.message}` : 'Datos no válidos';
}
