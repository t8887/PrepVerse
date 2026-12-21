import { fsrs } from 'ts-fsrs';
import { Rating, State, createEmptyCard, scheduler, cardFromRow, rowFromCard } from '../scheduler';

const NOW = new Date('2026-01-15T10:00:00Z');

describe('scheduler constants', () => {
  it('uses request_retention 0.9', () => {
    expect(scheduler.parameters.request_retention).toBe(0.9);
  });

  it('uses maximum_interval 365', () => {
    expect(scheduler.parameters.maximum_interval).toBe(365);
  });

  it('enables fuzz and short_term', () => {
    expect(scheduler.parameters.enable_fuzz).toBe(true);
    expect(scheduler.parameters.enable_short_term).toBe(true);
  });
});

describe('createEmptyCard', () => {
  it('returns a New card', () => {
    const card = createEmptyCard(NOW);
    expect(card.state).toBe(State.New);
    expect(card.reps).toBe(0);
    expect(card.lapses).toBe(0);
  });
});

describe('scheduler.repeat (preview)', () => {
  it('returns entries for all four grades', () => {
    const card = createEmptyCard(NOW);
    const preview = scheduler.repeat(card, NOW);
    expect(preview[Rating.Again]).toBeDefined();
    expect(preview[Rating.Hard]).toBeDefined();
    expect(preview[Rating.Good]).toBeDefined();
    expect(preview[Rating.Easy]).toBeDefined();
  });

  it('Good leaves card in Learning or Review state for a new card', () => {
    const card = createEmptyCard(NOW);
    const { card: next } = scheduler.next(card, NOW, Rating.Good);
    expect(next.state === State.Learning || next.state === State.Review).toBe(true);
  });
});

describe('scheduler.next', () => {
  it('Again on a new card keeps state in Learning', () => {
    const card = createEmptyCard(NOW);
    const { card: next } = scheduler.next(card, NOW, Rating.Again);
    expect(next.state).toBe(State.Learning);
  });

  it('applies a rating and returns a log', () => {
    const card = createEmptyCard(NOW);
    const { card: next, log } = scheduler.next(card, NOW, Rating.Good);
    expect(next.reps).toBe(1);
    expect(log.rating).toBe(Rating.Good);
  });

  it('interval stays close to maximum_interval', () => {
    // ts-fsrs applies maximum_interval as a soft cap: scheduled_days can exceed
    // it by ~2 days after the first cap is hit (observed in ts-fsrs 5.4.2).
    // We allow a +5 day margin to remain correct across patch versions.
    const noFuzz = fsrs({ request_retention: 0.9, maximum_interval: 365, enable_fuzz: false });
    let card = createEmptyCard(NOW);
    for (let i = 0; i < 10; i++) {
      const d = new Date(card.due.getTime() + 1000);
      card = noFuzz.next(card, d, Rating.Easy).card;
    }
    expect(card.scheduled_days).toBeLessThanOrEqual(370);
  });
});

describe('cardFromRow', () => {
  it('reconstructs a Card from DB row fields', () => {
    const row = {
      due: '2026-01-20T00:00:00.000Z',
      stability: 2.5,
      difficulty: 5.0,
      elapsed_days: 0,
      scheduled_days: 5,
      reps: 1,
      lapses: 0,
      state: State.Review,
      last_review: '2026-01-15T10:00:00.000Z',
    };
    const card = cardFromRow(row);
    expect(card.due).toEqual(new Date(row.due));
    expect(card.stability).toBe(2.5);
    expect(card.state).toBe(State.Review);
    expect(card.last_review).toEqual(new Date(row.last_review!));
    expect(card.learning_steps).toBe(0); // default for missing column
  });

  it('handles null last_review', () => {
    const row = {
      due: '2026-01-20T00:00:00.000Z',
      stability: 1.0,
      difficulty: 5.0,
      elapsed_days: 0,
      scheduled_days: 1,
      reps: 0,
      lapses: 0,
      state: State.New,
      last_review: null,
    };
    const card = cardFromRow(row);
    expect(card.last_review).toBeUndefined();
  });
});

describe('rowFromCard', () => {
  it('converts a ts-fsrs Card to a DB row', () => {
    const card = createEmptyCard(NOW);
    const { card: next } = scheduler.next(card, NOW, Rating.Good);
    const row = rowFromCard('card-1', next);
    expect(row.card_id).toBe('card-1');
    expect(typeof row.due).toBe('string');
    expect(typeof row.stability).toBe('number');
    expect(typeof row.difficulty).toBe('number');
    expect(row.reps).toBe(1);
    expect(typeof row.state).toBe('number');
  });

  it('roundtrips through cardFromRow', () => {
    const card = createEmptyCard(NOW);
    const { card: next } = scheduler.next(card, NOW, Rating.Good);
    const row = rowFromCard('card-1', next);
    const restored = cardFromRow(row);
    expect(restored.due).toEqual(next.due);
    expect(restored.stability).toBe(next.stability);
    expect(restored.difficulty).toBe(next.difficulty);
    expect(restored.state).toBe(next.state);
  });
});
