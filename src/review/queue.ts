import { State } from './scheduler';

/** One card's data as needed to build the review queue. */
export interface QueueCard {
  id: string;
  path: string;
  folder_no: number | null;
  start_line: number;
  difficulty: string | null;
  is_private: number;
  domain: string;
  /** Frontmatter date 'YYYY-MM-DD' or null. */
  next_review: string | null;
  /** ISO string from card_state.due, or null for a card never reviewed (New). */
  due: string | null;
  /** State enum value from card_state, or null for a New card. */
  state: number | null;
}

/** Options for buildQueue. */
export interface QueueOptions {
  now: Date;
  /** Local date in Asia/Kolkata: 'YYYY-MM-DD'. */
  today: string;
  /** Max new cards this session. Default 15. */
  newPerDay?: number;
  /** Max total reviews per day. Default 150. */
  cap?: number;
  /** New cards already rated today. Default 0. */
  newReviewedToday?: number;
  /** All cards already rated today (counts against the daily cap). Default 0. */
  totalReviewedToday?: number;
  /** Include private cards. Default false. */
  showPrivate?: boolean;
  /** Optional session-scoped narrowing. */
  filter?: {
    domain?: string;
    companyPath?: string;
    difficulty?: string;
  };
}

/**
 * Build an ordered review queue from a flat card list.
 * Order: overdue Review-state (oldest first) → Learning/Relearning (oldest first) → New.
 */
export function buildQueue(cards: QueueCard[], opts: QueueOptions): QueueCard[] {
  const {
    now, today,
    newPerDay = 15, cap = 150,
    newReviewedToday = 0, totalReviewedToday = 0,
    showPrivate = false,
    filter,
  } = opts;

  const remaining = cap - totalReviewedToday;
  if (remaining <= 0) return [];

  let eligible = showPrivate ? cards : cards.filter(c => c.is_private === 0);

  if (filter?.domain) eligible = eligible.filter(c => c.domain === filter.domain);
  if (filter?.companyPath) {
    const cp = filter.companyPath;
    eligible = eligible.filter(c => c.path === cp || c.path.startsWith(cp + '/'));
  }
  if (filter?.difficulty) eligible = eligible.filter(c => c.difficulty === filter.difficulty);

  const nowTs = now.getTime();
  const dueCards = eligible.filter(c => c.due !== null && new Date(c.due).getTime() <= nowTs);
  const newCards = eligible.filter(c => c.due === null);

  const byDueAsc = (a: QueueCard, b: QueueCard) =>
    new Date(a.due!).getTime() - new Date(b.due!).getTime();

  const overdue = dueCards.filter(c => c.state === State.Review).sort(byDueAsc);
  const learning = dueCards
    .filter(c => c.state === State.Learning || c.state === State.Relearning)
    .sort(byDueAsc);

  const newAllowed = Math.max(0, newPerDay - newReviewedToday);
  const sortedNew = newCards
    .sort((a, b) => {
      const aTier = a.next_review !== null && a.next_review <= today ? 0 : 1;
      const bTier = b.next_review !== null && b.next_review <= today ? 0 : 1;
      if (aTier !== bTier) return aTier - bTier;
      const aFn = a.folder_no ?? 999;
      const bFn = b.folder_no ?? 999;
      if (aFn !== bFn) return aFn - bFn;
      return a.start_line - b.start_line;
    })
    .slice(0, newAllowed);

  return [...overdue, ...learning, ...sortedNew].slice(0, remaining);
}
