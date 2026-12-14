import type {
  BookFormat,
  CodexKind,
  GenreKey,
  JournalEntryType,
  ReadingStatus,
  RelationshipType,
  SectionKind,
  SpoilerMode,
  ThemeId
} from './types';

/** Textos de interfaz en español. Preparado para añadir 'en' en src/i18n más adelante. */

export const STATUS_LABEL: Record<ReadingStatus, string> = {
  pending: 'Pendiente',
  reading: 'Leyendo',
  paused: 'En pausa',
  completed: 'Completado',
  abandoned: 'Abandonado',
  rereading: 'Relectura'
};

export const STATUS_ORDER: ReadingStatus[] = [
  'reading',
  'rereading',
  'paused',
  'pending',
  'completed',
  'abandoned'
];

export const FORMAT_LABEL: Record<BookFormat, string> = {
  physical: 'Físico',
  ebook: 'Digital',
  audiobook: 'Audiolibro'
};

export const GENRE_LABEL: Record<GenreKey, string> = {
  'epic-fantasy': 'Fantasía épica',
  fantasy: 'Fantasía',
  'science-fiction': 'Ciencia ficción',
  mystery: 'Misterio',
  historical: 'Histórica',
  'self-help': 'Desarrollo personal',
  science: 'Divulgación científica',
  nonfiction: 'No ficción',
  other: 'Otro'
};

export const SECTION_KIND_LABEL: Record<SectionKind, string> = {
  prologue: 'Prólogo',
  chapter: 'Capítulo',
  interlude: 'Interludio',
  epilogue: 'Epílogo',
  appendix: 'Apéndice',
  part: 'Parte',
  other: 'Otra sección'
};

export const JOURNAL_TYPE_LABEL: Record<JournalEntryType, string> = {
  reflection: 'Reflexión',
  note: 'Nota',
  quote: 'Cita breve',
  question: 'Pregunta',
  theory: 'Teoría',
  opinion: 'Opinión',
  lesson: 'Lección aprendida',
  summary: 'Resumen personal',
  'chapter-rating': 'Valoración de capítulo'
};

export const SPOILER_MODE_LABEL: Record<SpoilerMode, string> = {
  strict: 'Estricto',
  contextual: 'Contextual',
  reread: 'Relectura',
  free: 'Libre'
};

export const SPOILER_MODE_HELP: Record<SpoilerMode, string> = {
  strict: 'Solo información confirmada hasta el último capítulo completado.',
  contextual: 'Además, fragmentos que tú aportes del capítulo que estás leyendo.',
  reread: 'Permite el contenido de libros que ya completaste alguna vez.',
  free: 'Desactiva temporalmente las restricciones. Puede revelar spoilers.'
};

export const CODEX_KIND_LABEL: Record<CodexKind, string> = {
  character: 'Personaje',
  location: 'Lugar',
  culture: 'Cultura',
  organization: 'Organización',
  family: 'Familia',
  creature: 'Criatura',
  artifact: 'Artefacto',
  'magic-system': 'Sistema de magia',
  ability: 'Habilidad',
  religion: 'Religión',
  term: 'Terminología',
  event: 'Acontecimiento',
  object: 'Objeto importante',
  mystery: 'Misterio',
  concept: 'Concepto',
  technology: 'Tecnología',
  species: 'Especie',
  planet: 'Planeta',
  civilization: 'Civilización',
  clue: 'Pista',
  suspect: 'Sospechoso',
  evidence: 'Evidencia',
  alibi: 'Coartada',
  hypothesis: 'Hipótesis',
  context: 'Contexto histórico',
  idea: 'Idea principal',
  definition: 'Definición',
  model: 'Modelo',
  example: 'Ejemplo',
  application: 'Aplicación práctica',
  lesson: 'Lección aprendida'
};

export const IMPORTANCE_LABEL = { main: 'Principal', secondary: 'Secundario', minor: 'Menor' } as const;

export const MARKER_LAYER_LABEL = { places: 'Lugares', organizations: 'Organizaciones', events: 'Acontecimientos', notes: 'Notas' } as const;

/** Enlaces entre registros: campo del dato → texto. */
export const LINK_FIELD_LABEL: Record<string, string> = {
  'located-at': 'Está en',
  'member-of': 'Miembro de',
  participant: 'Participante',
  'happened-at': 'Ocurrió en',
  related: 'Relacionado con'
};

export const RELATIONSHIP_LABEL: Record<RelationshipType, string> = {
  family: 'Familia',
  friendship: 'Amistad',
  alliance: 'Alianza',
  rivalry: 'Rivalidad',
  enmity: 'Enemistad',
  mentorship: 'Mentoría',
  romance: 'Relación sentimental',
  affiliation: 'Afiliación',
  dependency: 'Dependencia',
  acquaintance: 'Conocimiento mutuo',
  unknown: 'Relación desconocida'
};

export const FACT_FIELD_LABEL: Record<string, string> = {
  alias: 'Alias',
  description: 'Descripción',
  appearance: 'Descripción física',
  personality: 'Personalidad',
  origin: 'Origen',
  occupation: 'Ocupación',
  affiliation: 'Afiliación',
  ability: 'Habilidad',
  motivation: 'Motivación',
  location: 'Localización conocida',
  note: 'Nota',
  'located-at': 'Está en',
  'member-of': 'Miembro de',
  participant: 'Participante',
  'happened-at': 'Ocurrió en',
  related: 'Relacionado con'
};

export const THEME_LABEL: Record<ThemeId, string> = {
  auto: 'Automático',
  'dark-academia': 'Dark Academia',
  'epic-fantasy': 'Epic Fantasy',
  'minimal-reader': 'Minimal Reader',
  parchment: 'Pergamino',
  light: 'Claro',
  dark: 'Oscuro',
  amoled: 'AMOLED'
};
