import type { ID, ReadingStatus, SpoilerMode } from '../types';

export interface BookProgressInput {
  bookId: ID;
  status: ReadingStatus;
  everCompleted: boolean;
  lastCompletedSectionId?: ID;
  currentSectionId?: ID;
}

export interface BookSectionInput {
  id: ID;
  bookId: ID;
  order: number;
}

export interface SpoilerContext {
  mode: SpoilerMode;
  /** El modo Libre solo actúa si el usuario lo ha confirmado explícitamente. */
  freeConfirmed: boolean;
  sections: Map<ID, { bookId: ID; order: number }>;
  books: Map<
    ID,
    {
      status: ReadingStatus;
      everCompleted: boolean;
      lastCompletedOrder: number | null;
      currentOrder: number | null;
    }
  >;
}

export type SpoilerDecision =
  | { allowed: true }
  | {
      allowed: false;
      reason:
        | 'no-reference'
        | 'uncertain'
        | 'not-approved'
        | 'unknown-section'
        | 'book-not-started'
        | 'future-section';
    };
