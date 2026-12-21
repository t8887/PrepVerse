import { buildQueue, type QueueCard } from '../queue';
import { State } from '../scheduler';

const TODAY = '2026-01-15';
const NOW = new Date('2026-01-15T10:00:00Z');

function makeNew(overrides: Partial<QueueCard> = {}): QueueCard {
  return {
    id: `card-${Math.random()}`,
    path: '01-JS/file.md',
    folder_no: 1,
    start_line: 10,
    difficulty: null,
    is_private: 0,
    domain: 'JavaScript',
    next_review: null,
    due: null,
    state: null,
    ...overrides,
  };
}

function makeDue(state: State, dueIso: string, overrides: Partial<QueueCard> = {}): QueueCard {
  return {
    id: `card-${Math.random()}`,
    path: '01-JS/file.md',
    folder_no: 1,
    start_line: 10,
    difficulty: null,
    is_private: 0,
    domain: 'JavaScript',
    next_review: null,
    due: dueIso,
    state,
    ...overrides,
  };
}

describe('buildQueue — ordering', () => {
  it('returns empty array when no cards', () => {
    expect(buildQueue([], { now: NOW, today: TODAY })).toEqual([]);
  });

  it('places overdue (Review) cards before learning cards before new', () => {
    const newCard = makeNew({ id: 'new' });
    const learning = makeDue(State.Learning, '2026-01-15T09:00:00Z', { id: 'learning' });
    const overdue = makeDue(State.Review, '2026-01-14T00:00:00Z', { id: 'overdue' });
    const result = buildQueue([newCard, learning, overdue], { now: NOW, today: TODAY });
    expect(result.map(c => c.id)).toEqual(['overdue', 'learning', 'new']);
  });

  it('places relearning before new cards', () => {
    const newCard = makeNew({ id: 'new' });
    const relearning = makeDue(State.Relearning, '2026-01-15T09:00:00Z', { id: 'relearning' });
    const result = buildQueue([newCard, relearning], { now: NOW, today: TODAY });
    expect(result[0].id).toBe('relearning');
    expect(result[1].id).toBe('new');
  });

  it('sorts overdue cards by due ASC (oldest first)', () => {
    const older = makeDue(State.Review, '2026-01-10T00:00:00Z', { id: 'older' });
    const newer = makeDue(State.Review, '2026-01-14T00:00:00Z', { id: 'newer' });
    const result = buildQueue([newer, older], { now: NOW, today: TODAY });
    expect(result[0].id).toBe('older');
    expect(result[1].id).toBe('newer');
  });

  it('excludes due cards not yet due', () => {
    const future = makeDue(State.Review, '2026-01-16T00:00:00Z', { id: 'future' });
    const result = buildQueue([future], { now: NOW, today: TODAY });
    expect(result).toHaveLength(0);
  });
});

describe('buildQueue — new card ordering', () => {
  it('puts next_review <= today before next_review > today', () => {
    const dueToday = makeNew({ id: 'due-today', next_review: '2026-01-15', folder_no: 2 });
    const notDue = makeNew({ id: 'not-due', next_review: '2026-01-20', folder_no: 1 });
    const result = buildQueue([notDue, dueToday], { now: NOW, today: TODAY });
    expect(result[0].id).toBe('due-today');
    expect(result[1].id).toBe('not-due');
  });

  it('sorts by folder_no then start_line within same next_review tier', () => {
    const a = makeNew({ id: 'a', folder_no: 2, start_line: 5 });
    const b = makeNew({ id: 'b', folder_no: 1, start_line: 100 });
    const c = makeNew({ id: 'c', folder_no: 1, start_line: 10 });
    const result = buildQueue([a, b, c], { now: NOW, today: TODAY });
    expect(result.map(r => r.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('buildQueue — caps', () => {
  it('caps total queue at 150', () => {
    const cards = Array.from({ length: 200 }, (_, i) =>
      makeDue(State.Review, '2026-01-14T00:00:00Z', { id: `c${i}` }),
    );
    const result = buildQueue(cards, { now: NOW, today: TODAY });
    expect(result).toHaveLength(150);
  });

  it('respects totalReviewedToday when calculating remaining cap', () => {
    const cards = Array.from({ length: 50 }, (_, i) =>
      makeDue(State.Review, '2026-01-14T00:00:00Z', { id: `c${i}` }),
    );
    const result = buildQueue(cards, { now: NOW, today: TODAY, totalReviewedToday: 130 });
    expect(result).toHaveLength(20);
  });

  it('returns empty when totalReviewedToday >= cap', () => {
    const cards = [makeDue(State.Review, '2026-01-14T00:00:00Z')];
    const result = buildQueue(cards, { now: NOW, today: TODAY, totalReviewedToday: 150 });
    expect(result).toHaveLength(0);
  });

  it('limits new cards to newPerDay (default 15)', () => {
    const cards = Array.from({ length: 30 }, (_, i) => makeNew({ id: `n${i}` }));
    const result = buildQueue(cards, { now: NOW, today: TODAY });
    expect(result).toHaveLength(15);
  });

  it('respects newReviewedToday when limiting new cards', () => {
    const cards = Array.from({ length: 15 }, (_, i) => makeNew({ id: `n${i}` }));
    const result = buildQueue(cards, { now: NOW, today: TODAY, newReviewedToday: 10 });
    expect(result).toHaveLength(5);
  });

  it('allows 0 new cards when newReviewedToday >= newPerDay', () => {
    const cards = [makeNew()];
    const result = buildQueue(cards, { now: NOW, today: TODAY, newReviewedToday: 15 });
    expect(result).toHaveLength(0);
  });

  it('custom newPerDay overrides default', () => {
    const cards = Array.from({ length: 30 }, (_, i) => makeNew({ id: `n${i}` }));
    const result = buildQueue(cards, { now: NOW, today: TODAY, newPerDay: 5 });
    expect(result).toHaveLength(5);
  });
});

describe('buildQueue — privacy filter', () => {
  it('excludes private cards by default', () => {
    const priv = makeNew({ id: 'private', is_private: 1 });
    const pub = makeNew({ id: 'public', is_private: 0 });
    const result = buildQueue([priv, pub], { now: NOW, today: TODAY });
    expect(result.map(c => c.id)).toEqual(['public']);
  });

  it('includes private cards when showPrivate is true', () => {
    const priv = makeNew({ id: 'private', is_private: 1 });
    const result = buildQueue([priv], { now: NOW, today: TODAY, showPrivate: true });
    expect(result).toHaveLength(1);
  });
});

describe('buildQueue — session filters', () => {
  it('filters by domain', () => {
    const js = makeNew({ id: 'js', domain: 'JavaScript' });
    const node = makeNew({ id: 'node', domain: 'Node.js' });
    const result = buildQueue([js, node], {
      now: NOW, today: TODAY,
      filter: { domain: 'JavaScript' },
    });
    expect(result.map(c => c.id)).toEqual(['js']);
  });

  it('filters by difficulty', () => {
    const hard = makeNew({ id: 'hard', difficulty: 'Hard' });
    const easy = makeNew({ id: 'easy', difficulty: 'Easy' });
    const result = buildQueue([hard, easy], {
      now: NOW, today: TODAY,
      filter: { difficulty: 'Hard' },
    });
    expect(result.map(c => c.id)).toEqual(['hard']);
  });

  it('filters by company path prefix', () => {
    const company = makeNew({ id: 'co', path: '12-Company/Google.md' });
    const other = makeNew({ id: 'other', path: '01-JS/basics.md' });
    const result = buildQueue([company, other], {
      now: NOW, today: TODAY,
      filter: { companyPath: '12-Company/Google.md' },
    });
    expect(result.map(c => c.id)).toEqual(['co']);
  });
});
