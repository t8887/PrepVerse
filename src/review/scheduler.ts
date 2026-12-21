import { fsrs, createEmptyCard, Rating, State } from 'ts-fsrs';
import type { Card, RecordLogItem, Grade } from 'ts-fsrs';

export { createEmptyCard, Rating, State };
export type { Card, RecordLogItem, Grade };

/** FSRS instance per §11.1. */
export const scheduler = fsrs({
  request_retention: 0.9,
  maximum_interval: 365,
  enable_fuzz: true,
  enable_short_term: true,
});

/** Shape of a card_state DB row. */
export interface CardStateRow {
  card_id: string;
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: string | null;
}

/**
 * Reconstruct a ts-fsrs Card from a card_state row.
 * learning_steps defaults to 0 — not persisted, recomputed by ts-fsrs.
 */
export function cardFromRow(row: Omit<CardStateRow, 'card_id'>): Card {
  return {
    due: new Date(row.due),
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: row.elapsed_days,
    scheduled_days: row.scheduled_days,
    learning_steps: 0,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state as State,
    last_review: row.last_review ? new Date(row.last_review) : undefined,
  };
}

/** Flatten a ts-fsrs Card to a card_state DB row. */
export function rowFromCard(cardId: string, card: Card): CardStateRow {
  return {
    card_id: cardId,
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review?.toISOString() ?? null,
  };
}
