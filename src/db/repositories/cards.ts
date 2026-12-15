import type { Card } from '../../content/types';
import type { Db } from '../Db';

/** A row of the `cards` table. */
export interface CardRow {
  id: string;
  path: string;
  anchor: string;
  start_line: number;
  pattern: Card['pattern'];
  series: string | null;
  question: string;
  answer_md: string;
  answer_label: string | null;
  short_answer_md: string | null;
  difficulty: string | null;
  where_asked: string | null;
  why_asked: string | null;
  tip: string | null;
  follow_ups: string;
  trap: string | null;
  keyword_flow: string | null;
  has_answer: number;
  is_private: number;
  source: 'repo' | 'local';
  active: number;
}

/** What `syncForFile` did. */
export interface CardSyncResult {
  added: number;
  updated: number;
  deactivated: number;
}

/** Question cards parsed from the notes. Review history lives in other tables and is never touched. */
export const cardsRepo = {
  /**
   * Upserts a file's repo cards by id (reactivating returned ones) and sets `active = 0` on
   * the file's repo cards that are no longer present. Local cards are left alone.
   */
  async syncForFile(
    db: Db,
    path: string,
    cards: readonly Card[],
    isPrivate: boolean,
  ): Promise<CardSyncResult> {
    return db.tx(async (d) => {
      const existing = await d.all<{ id: string; active: number }>(
        "SELECT id, active FROM cards WHERE path = ? AND source = 'repo'",
        [path],
      );
      const known = new Set(existing.map((r) => r.id));
      const keep = new Set(cards.map((c) => c.id));
      const result: CardSyncResult = { added: 0, updated: 0, deactivated: 0 };

      for (const c of cards) {
        await d.run(
          `INSERT INTO cards(id, path, anchor, start_line, pattern, series, question, answer_md,
             answer_label, short_answer_md, difficulty, where_asked, why_asked, tip, follow_ups,
             trap, keyword_flow, has_answer, is_private, source, active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'repo', 1)
           ON CONFLICT(id) DO UPDATE SET
             path = excluded.path, anchor = excluded.anchor, start_line = excluded.start_line,
             pattern = excluded.pattern, series = excluded.series, question = excluded.question,
             answer_md = excluded.answer_md, answer_label = excluded.answer_label,
             short_answer_md = excluded.short_answer_md, difficulty = excluded.difficulty,
             where_asked = excluded.where_asked, why_asked = excluded.why_asked, tip = excluded.tip,
             follow_ups = excluded.follow_ups, trap = excluded.trap,
             keyword_flow = excluded.keyword_flow, has_answer = excluded.has_answer,
             is_private = excluded.is_private, active = 1`,
          [
            c.id,
            path,
            c.anchor,
            c.startLine,
            c.pattern,
            c.series ?? null,
            c.question,
            c.answerMd,
            c.answerLabel ?? null,
            c.shortAnswerMd ?? null,
            c.difficulty ?? null,
            c.whereAsked ?? null,
            c.whyAsked ?? null,
            c.tip ?? null,
            JSON.stringify(c.followUps),
            c.trap ?? null,
            c.keywordFlow ?? null,
            c.hasAnswer ? 1 : 0,
            isPrivate ? 1 : 0,
          ],
        );
        if (known.has(c.id)) result.updated++;
        else result.added++;
      }

      for (const r of existing) {
        if (!keep.has(r.id) && r.active === 1) {
          await d.run('UPDATE cards SET active = 0 WHERE id = ?', [r.id]);
          result.deactivated++;
        }
      }
      return result;
    });
  },

  /** One card by id. */
  get(db: Db, id: string): Promise<CardRow | null> {
    return db.get<CardRow>('SELECT * FROM cards WHERE id = ?', [id]);
  },

  /** A file's cards in document order (active and inactive). */
  listForPath(db: Db, path: string): Promise<CardRow[]> {
    return db.all<CardRow>('SELECT * FROM cards WHERE path = ? ORDER BY start_line', [path]);
  },

  /** Number of cards currently in the notes or created locally. */
  async countActive(db: Db): Promise<number> {
    const r = await db.get<{ c: number }>('SELECT COUNT(*) AS c FROM cards WHERE active = 1');
    return r?.c ?? 0;
  },

  /** Marks a file's repo cards inactive (the file left the repo); history stays. */
  async deactivateForPath(db: Db, path: string): Promise<void> {
    await db.run("UPDATE cards SET active = 0 WHERE path = ? AND source = 'repo'", [path]);
  },
};
