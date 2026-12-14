/**
 * Modelo de dominio de The Reading Codex.
 *
 * Principios:
 *  - Cada entidad vive en su propia tabla (nada de "un objeto gigante").
 *  - Todo registro tiene id, createdAt, updatedAt y rev (versión del registro).
 *  - Los datos narrativos llevan una DiscoveryRef (referencia de descubrimiento)
 *    que el motor anti-spoilers evalúa. Ver docs/SPOILER_ENGINE.md.
 *  - isDemo separa los datos de demostración de la biblioteca personal.
 */

export type ID = string;
export type ISODate = string; // ISO 8601

export interface BaseRecord {
  id: ID;
  createdAt: ISODate;
  updatedAt: ISODate;
  /** Contador de versión del registro; se incrementa en cada actualización. */
  rev: number;
  /** true = dato de demostración (nunca se mezcla con la biblioteca personal). */
  isDemo?: boolean;
}

/* ───────────────────────── Catálogo ───────────────────────── */

export interface Author extends BaseRecord {
  name: string;
  /** Nombre normalizado para detección de duplicados. */
  key: string;
}

export interface Universe extends BaseRecord {
  name: string;
  key: string;
  description?: string;
}

export interface Series extends BaseRecord {
  name: string;
  key: string;
  universeId?: ID;
  description?: string;
}

export type ReadingStatus =
  | 'pending'
  | 'reading'
  | 'paused'
  | 'completed'
  | 'abandoned'
  | 'rereading';

export type BookFormat = 'physical' | 'ebook' | 'audiobook';

export type GenreKey =
  | 'epic-fantasy'
  | 'fantasy'
  | 'science-fiction'
  | 'mystery'
  | 'historical'
  | 'self-help'
  | 'science'
  | 'nonfiction'
  | 'other';

export interface Book extends BaseRecord {
  title: string;
  originalTitle?: string;
  authorIds: ID[];
  genres: GenreKey[];
  subgenres: string[];
  seriesId?: ID;
  universeId?: ID;
  /** Orden de lectura dentro de la saga (admite decimales: 2.5 para novelas cortas). */
  seriesOrder?: number;
  publicationDate?: string;
  /** Sinopsis SIN spoilers. */
  synopsis?: string;
  rating?: number; // 0–5, admite medias estrellas
  tags: string[]; // también funcionan como colecciones
  notes?: string;
  favorite: boolean;
  /** Edición activa usada para páginas, capítulos y contexto IA. */
  activeEditionId?: ID;
  /** Tema visual opcional para el espacio de este libro. */
  themeId?: ThemeId;
  /** Portada: blob local (preferente, offline) o URL remota. */
  coverBlobId?: ID;
  coverUrl?: string;
  /** Origen de los metadatos importados. */
  metadataSource?: 'manual' | 'openlibrary' | 'googlebooks' | 'import';
  externalIds?: { openLibrary?: string; googleBooks?: string };
}

export interface Edition extends BaseRecord {
  bookId: ID;
  label?: string; // "Nova, tapa dura 2022"
  publisher?: string;
  language?: string; // es, en…
  isbn?: string;
  format: BookFormat;
  pageCount?: number;
  /** Duración total del audiolibro en minutos. */
  audioMinutes?: number;
}

export type SectionKind =
  | 'prologue'
  | 'chapter'
  | 'interlude'
  | 'epilogue'
  | 'appendix'
  | 'part'
  | 'other';

/** Unidad estructural de un libro (capítulo, prólogo, interludio…). */
export interface BookSection extends BaseRecord {
  bookId: ID;
  editionId?: ID;
  /** Posición de lectura (0, 1, 2…). Es la base del orden de descubrimiento. */
  order: number;
  kind: SectionKind;
  /** Etiqueta corta: "Capítulo 12", "Interludio 3", "Prólogo". */
  label: string;
  title?: string;
  pageStart?: number;
  /** Las "partes" agrupan; no se cuentan como unidades de lectura. */
  countsAsReadingUnit: boolean;
}

export interface ReadingProgress extends BaseRecord {
  /** Igual al bookId: un registro de progreso por libro. */
  bookId: ID;
  status: ReadingStatus;
  /** Capítulo/sección que estoy leyendo ahora. */
  currentSectionId?: ID;
  /** Último capítulo COMPLETAMENTE leído (base del motor anti-spoilers). */
  lastCompletedSectionId?: ID;
  currentPage?: number;
  /** Página más alta alcanzada (evita contar dos veces páginas releídas tras un retroceso). */
  maxPage?: number;
  /** Porcentaje 0–100 introducido manualmente (si no hay páginas). */
  percent?: number;
  audioPositionMin?: number;
  startedAt?: ISODate;
  finishedAt?: ISODate;
  /** Se ha completado al menos una vez (relevante para el modo Relectura). */
  everCompleted: boolean;
  lastActivityAt?: ISODate;
}

/** Bitácora inmutable de cambios de progreso: permite estadísticas reales y deshacer. */
export interface ProgressLogEntry {
  id: ID;
  bookId: ID;
  at: ISODate;
  kind: 'page' | 'section' | 'percent' | 'audio' | 'status';
  fromPage?: number;
  toPage?: number;
  /** Páginas avanzadas (solo positivas; los retrocesos no restan estadísticas). */
  pagesDelta: number;
  lastCompletedSectionId?: ID;
  status?: ReadingStatus;
  sessionId?: ID;
  isDemo?: boolean;
}

export type SessionState = 'active' | 'paused' | 'finished';

export interface ReadingSession extends BaseRecord {
  bookId: ID;
  state: SessionState;
  startedAt: ISODate;
  endedAt?: ISODate;
  /** Momento en que se reanudó por última vez (si está activa). */
  resumedAt?: ISODate;
  /** Milisegundos acumulados de lectura efectiva (sin pausas). */
  activeMs: number;
  startPage?: number;
  endPage?: number;
  goal?: string;
  notes?: string;
}

/* ───────────────────────── Diario ───────────────────────── */

export type JournalEntryType =
  | 'reflection'
  | 'note'
  | 'quote'
  | 'question'
  | 'theory'
  | 'opinion'
  | 'lesson'
  | 'summary'
  | 'chapter-rating';

export type Authorship = 'user' | 'ai';

export interface JournalEntry extends BaseRecord {
  type: JournalEntryType;
  bookId?: ID;
  /** Sección a la que se refiere la entrada (también la protege de spoilers). */
  sectionId?: ID;
  title?: string;
  body: string;
  tags: string[];
  favorite: boolean;
  authorship: Authorship;
  /** Valoración de capítulo (1–5) cuando type === 'chapter-rating'. */
  rating?: number;
  /** Página de una cita. */
  page?: number;
  linkedEntityIds: ID[];
}

/* ───────────────────────── Motor anti-spoilers ───────────────────────── */

export type VerificationStatus = 'unverified' | 'uncertain' | 'verified' | 'user-confirmed';

/** 0 = inocuo, 1 = menor, 2 = relevante, 3 = crítico (giros, muertes, identidades). */
export type SpoilerLevel = 0 | 1 | 2 | 3;

/**
 * Referencia de descubrimiento: dónde aprende el lector un dato.
 * Si falta bookId, o si sectionId no existe, o es 'uncertain', el dato queda BLOQUEADO.
 */
export interface DiscoveryRef {
  universeId?: ID;
  seriesId?: ID;
  bookId?: ID;
  /** Sección donde se revela. Obligatoria salvo scope 'book-start'. */
  sectionId?: ID;
  /** 'book-start' = conocido desde la primera página (p. ej. sinopsis de contraportada). */
  scope?: 'section' | 'book-start';
  /** Desempate dentro de una misma sección. */
  revealOrder?: number;
  sourceReference?: string;
  spoilerLevel: SpoilerLevel;
  verificationStatus: VerificationStatus;
  userApproved: boolean;
}

export type SpoilerMode = 'strict' | 'contextual' | 'reread' | 'free';

/* ───────────────────────── Living Codex (bases) ───────────────────────── */

export type CodexKind =
  | 'character'
  | 'location'
  | 'culture'
  | 'organization'
  | 'family'
  | 'creature'
  | 'artifact'
  | 'magic-system'
  | 'ability'
  | 'religion'
  | 'term'
  | 'event'
  | 'object'
  | 'mystery'
  | 'concept'
  | 'technology'
  // Ciencia ficción
  | 'species'
  | 'planet'
  | 'civilization'
  // Misterio
  | 'clue'
  | 'suspect'
  | 'evidence'
  | 'alibi'
  | 'hypothesis'
  // Historia
  | 'context'
  // No ficción
  | 'idea'
  | 'definition'
  | 'model'
  | 'example'
  | 'application'
  | 'lesson';

export type Importance = 'main' | 'secondary' | 'minor';

/** Posición en la cronología INTERNA de la historia (independiente del orden de lectura). */
export interface ChronoInfo {
  /** Número para ordenar (año, día, o un índice relativo). */
  order?: number;
  /** Texto visible: "Año 1023", "Hace mil años", "Antes del prólogo"… */
  label?: string;
  /** La fecha es aproximada o deducida. */
  approximate?: boolean;
}

export type Provenance = 'user' | 'ai-proposal' | 'import' | 'demo';

/** Entidad del Living Codex. Su NOMBRE también está protegido por `discovery`. */
export interface CodexEntity extends BaseRecord {
  kind: CodexKind;
  name: string;
  universeId?: ID;
  /** Libro en el que aparece por primera vez (para filtrar). */
  bookId?: ID;
  discovery: DiscoveryRef;
  provenance: Provenance;
  portraitBlobId?: ID;
  /** Siempre true salvo imagen oficial aportada por el usuario: se etiqueta como interpretación artística. */
  portraitIsInterpretation?: boolean;
  importance?: Importance;
  /** Solo para acontecimientos. */
  chrono?: ChronoInfo;
}

/**
 * Hecho atómico sobre una entidad: cada atributo tiene su propia referencia
 * (un personaje puede cambiar de afiliación, alias o ubicación a lo largo de la historia).
 * Los hechos no se sobrescriben: una nueva versión apunta a la anterior con `supersedesId`.
 */
export interface CodexFact extends BaseRecord {
  entityId: ID;
  field: string; // 'alias', 'description', 'affiliation', 'ability', 'location'…
  value: string;
  discovery: DiscoveryRef;
  provenance: Provenance;
  supersedesId?: ID;
  /**
   * Enlace a otro registro (participante de un acontecimiento, lugar donde está un
   * personaje, organización a la que pertenece…). Solo es visible si el registro
   * enlazado también está autorizado.
   */
  refEntityId?: ID;
}

/* ───────────────────────── Atlas ───────────────────────── */

export interface CodexMap extends BaseRecord {
  name: string;
  bookId?: ID;
  universeId?: ID;
  imageBlobId: ID;
  width?: number;
  height?: number;
  /** Cuándo puede verse el mapa (p. ej. si aparece impreso a mitad del libro). */
  discovery: DiscoveryRef;
  /** El mapa original muestra lugares que quizá aún no conoces: se avisa antes de mostrarlo. */
  mayRevealFuture: boolean;
  /** Procedencia de la imagen (editorial, dibujo propio, IA…). */
  source?: string;
  /** Representación aproximada/no oficial. */
  approximate: boolean;
}

export type MarkerLayer = 'places' | 'organizations' | 'events' | 'notes';

export interface MapMarker extends BaseRecord {
  mapId: ID;
  /** Registro del Códice representado (lugar, organización, acontecimiento…). */
  entityId?: ID;
  label: string;
  /** Coordenadas relativas 0–1 sobre la imagen. */
  x: number;
  y: number;
  layer: MarkerLayer;
  note?: string;
  /** Ubicación deducida o aproximada (se dibuja distinta). */
  approximate: boolean;
  discovery: DiscoveryRef;
}

export type RelationshipType =
  | 'family'
  | 'friendship'
  | 'alliance'
  | 'rivalry'
  | 'enmity'
  | 'mentorship'
  | 'romance'
  | 'affiliation'
  | 'dependency'
  | 'acquaintance'
  | 'unknown';

export interface Relationship extends BaseRecord {
  fromId: ID;
  toId: ID;
  type: RelationshipType;
  description?: string;
  discovery: DiscoveryRef;
  provenance: Provenance;
}

/* ───────────────────────── Objetivos, preferencias, historial ───────────────────────── */

export interface ReadingGoal extends BaseRecord {
  year: number;
  month?: number; // 1–12; ausente = objetivo anual
  metric: 'books' | 'pages' | 'minutes';
  target: number;
}

export type ThemeId =
  | 'auto'
  | 'dark-academia'
  | 'epic-fantasy'
  | 'minimal-reader'
  | 'parchment'
  | 'light'
  | 'dark'
  | 'amoled';

export interface UserPreferences {
  id: 'prefs';
  /** Versión del sistema de diseño con la que se guardaron las preferencias. */
  designVersion?: number;
  theme: ThemeId;
  fontScale: number; // 0.9 – 1.3
  reducedMotion: 'system' | 'on' | 'off';
  language: 'es' | 'en';
  spoilerMode: SpoilerMode;
  showDemo: boolean;
  libraryView: 'grid' | 'list' | 'shelf';
  metadataProviders: { openLibrary: boolean; googleBooks: boolean };
  comprehensionEnabled: boolean;
  onboardingDone: boolean;
  updatedAt: ISODate;
}

export interface ChangeHistoryEntry {
  id: ID;
  at: ISODate;
  table: string;
  recordId: ID;
  action: 'create' | 'update' | 'delete' | 'restore';
  /** Instantánea previa (para poder restaurar versiones). */
  before?: unknown;
  summary?: string;
  isDemo?: boolean;
}

/** Binarios (portadas, retratos, mapas) guardados en IndexedDB. */
export interface StoredBlob {
  id: ID;
  createdAt: ISODate;
  mime: string;
  data: Blob;
  width?: number;
  height?: number;
  source?: string;
  isDemo?: boolean;
}

/* Reservados para fases 3–4 (tablas ya creadas en el esquema). */
export interface AIConversation extends BaseRecord {
  bookId?: ID;
  mode: string;
  provider: 'external' | string;
  messages: { role: 'user' | 'assistant'; content: string; at: ISODate; authorship: Authorship }[];
}

export interface AIProposal extends BaseRecord {
  bookId?: ID;
  status: 'pending' | 'approved' | 'rejected' | 'edited';
  payload: unknown;
  source: 'external-import' | 'integrated';
}
