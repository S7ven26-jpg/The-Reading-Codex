import Dexie, { type EntityTable } from 'dexie';
import type {
  AIConversation,
  AIProposal,
  Author,
  CodexMap,
  MapMarker,
  Book,
  BookSection,
  ChangeHistoryEntry,
  CodexEntity,
  CodexFact,
  Edition,
  JournalEntry,
  ProgressLogEntry,
  ReadingGoal,
  ReadingProgress,
  ReadingSession,
  Relationship,
  Series,
  StoredBlob,
  Universe,
  UserPreferences
} from '../domain/types';

/**
 * Esquema IndexedDB (Dexie). Cada versión es una MIGRACIÓN: nunca edites una versión
 * publicada; añade db.version(n + 1) con los cambios. Ver docs/DATA_MODEL.md.
 */
export const DB_NAME = 'reading-codex';
export const SCHEMA_VERSION = 2;

export class CodexDB extends Dexie {
  authors!: EntityTable<Author, 'id'>;
  universes!: EntityTable<Universe, 'id'>;
  series!: EntityTable<Series, 'id'>;
  books!: EntityTable<Book, 'id'>;
  editions!: EntityTable<Edition, 'id'>;
  sections!: EntityTable<BookSection, 'id'>;
  progress!: EntityTable<ReadingProgress, 'id'>;
  progressLog!: EntityTable<ProgressLogEntry, 'id'>;
  sessions!: EntityTable<ReadingSession, 'id'>;
  journal!: EntityTable<JournalEntry, 'id'>;
  goals!: EntityTable<ReadingGoal, 'id'>;
  codexEntities!: EntityTable<CodexEntity, 'id'>;
  codexFacts!: EntityTable<CodexFact, 'id'>;
  relationships!: EntityTable<Relationship, 'id'>;
  history!: EntityTable<ChangeHistoryEntry, 'id'>;
  blobs!: EntityTable<StoredBlob, 'id'>;
  preferences!: EntityTable<UserPreferences, 'id'>;
  aiConversations!: EntityTable<AIConversation, 'id'>;
  aiProposals!: EntityTable<AIProposal, 'id'>;
  maps!: EntityTable<CodexMap, 'id'>;
  mapMarkers!: EntityTable<MapMarker, 'id'>;

  constructor(name = DB_NAME) {
    super(name);
    this.version(1).stores({
      authors: 'id, &key, isDemo',
      universes: 'id, &key, isDemo',
      series: 'id, &key, universeId, isDemo',
      books: 'id, title, seriesId, universeId, favorite, updatedAt, isDemo, *tags, *authorIds, *genres',
      editions: 'id, bookId, isbn, isDemo',
      sections: 'id, bookId, [bookId+order], isDemo',
      progress: 'id, &bookId, status, lastActivityAt, isDemo',
      progressLog: 'id, bookId, at, sessionId, isDemo',
      sessions: 'id, bookId, state, startedAt, isDemo',
      journal: 'id, bookId, type, sectionId, favorite, createdAt, updatedAt, isDemo, *tags',
      goals: 'id, year, [year+month], isDemo',
      codexEntities: 'id, kind, bookId, universeId, name, isDemo',
      codexFacts: 'id, entityId, field, supersedesId, isDemo',
      relationships: 'id, fromId, toId, type, isDemo',
      history: 'id, at, table, recordId, isDemo',
      blobs: 'id, isDemo',
      preferences: 'id',
      aiConversations: 'id, bookId, isDemo',
      aiProposals: 'id, bookId, status, isDemo'
    });

    // v2 — Fase 2 (Living Codex): atlas y enlaces entre registros. Solo añade; no transforma datos.
    this.version(2).stores({
      codexFacts: 'id, entityId, field, supersedesId, refEntityId, isDemo',
      maps: 'id, bookId, universeId, isDemo',
      mapMarkers: 'id, mapId, entityId, isDemo'
    });
  }
}

export const db = new CodexDB();

/** Tablas incluidas en un backup completo (orden = orden de restauración). */
export const BACKUP_TABLES = [
  'preferences',
  'authors',
  'universes',
  'series',
  'books',
  'editions',
  'sections',
  'progress',
  'progressLog',
  'sessions',
  'journal',
  'goals',
  'codexEntities',
  'codexFacts',
  'relationships',
  'history',
  'blobs',
  'aiConversations',
  'aiProposals',
  'maps',
  'mapMarkers'
] as const;

export type BackupTable = (typeof BACKUP_TABLES)[number];
