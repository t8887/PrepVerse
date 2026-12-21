import type { Db } from '../Db';

/** A card included in an interview-tomorrow pack. */
export interface PackCard {
  id: string;
  question: string;
  answer_md: string;
  domain: string;
  lapses: number;
  /** ISO string when due, or null for never-reviewed cards. */
  due: string | null;
  /** 'file' = from the company note itself; 'weak' = weakest cards from the same domain. */
  source: 'file' | 'weak';
}

/** A topic note linked from the company file. */
export interface LinkedNote {
  path: string;
  title: string;
  domain: string;
}

/** All content assembled for one company file's interview pack. */
export interface PackData {
  fileTitle: string;
  /** File's own cards (due first) + up to 10 weakest domain cards. */
  cards: PackCard[];
  linkedNotes: LinkedNote[];
}

/** Assembles the interview-tomorrow pack for a company file. */
export const packRepo = {
  async forFile(db: Db, filePath: string): Promise<PackData> {
    const fileRow = await db.get<{ title: string }>(
      `SELECT title FROM files WHERE path = ?`,
      [filePath],
    );
    const fileTitle = fileRow?.title ?? filePath;

    const fileCards = await db.all<Omit<PackCard, 'source'>>(
      `SELECT c.id, c.question, c.answer_md, f.domain,
              COALESCE(cs.lapses, 0) AS lapses, cs.due
       FROM cards c
       JOIN files f ON f.path = c.path
       LEFT JOIN card_state cs ON cs.card_id = c.id
       WHERE c.path = ? AND c.active = 1
       ORDER BY CASE WHEN cs.due IS NULL THEN 1 ELSE 0 END, cs.due ASC`,
      [filePath],
    );

    const linkedNotes = await db.all<LinkedNote>(
      `SELECT DISTINCT f.path, f.title, f.domain
       FROM links l
       JOIN files f ON f.path = l.to_path
       WHERE l.from_path = ? AND f.is_private = 0
       ORDER BY f.path`,
      [filePath],
    );

    const fileCardIds = new Set(fileCards.map((c) => c.id));

    const weakCards = await db.all<Omit<PackCard, 'source'>>(
      `SELECT c.id, c.question, c.answer_md, f.domain,
              cs.lapses, cs.due
       FROM cards c
       JOIN files f ON f.path = c.path
       JOIN card_state cs ON cs.card_id = c.id
       WHERE f.domain = (SELECT domain FROM files WHERE path = ?)
         AND c.path != ?
         AND c.active = 1
       ORDER BY cs.lapses DESC
       LIMIT 10`,
      [filePath, filePath],
    );

    const cards: PackCard[] = [
      ...fileCards.map((c) => ({ ...c, source: 'file' as const })),
      ...weakCards
        .filter((c) => !fileCardIds.has(c.id))
        .map((c) => ({ ...c, source: 'weak' as const })),
    ];

    return { fileTitle, cards, linkedNotes };
  },
};
