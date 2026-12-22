import type { Db } from '../Db';

/** A row from the `stories` table. */
export interface StoryRow {
  id: number;
  title: string;
  star_s: string | null;
  star_t: string | null;
  star_a: string | null;
  star_r: string | null;
  metrics: string | null;
  tags: string | null;
  updated_at: string;
}

/** Fields accepted by create/update (all optional except title). */
export interface StoryFields {
  title: string;
  star_s?: string | null;
  star_t?: string | null;
  star_a?: string | null;
  star_r?: string | null;
  metrics?: string | null;
  tags?: string | null;
}

/** Format the STAR fields as review-card markdown. */
export function storyToAnswerMd(fields: StoryFields): string {
  const parts: string[] = [];
  if (fields.star_s) parts.push(`**Situation:** ${fields.star_s}`);
  if (fields.star_t) parts.push(`**Task:** ${fields.star_t}`);
  if (fields.star_a) parts.push(`**Action:** ${fields.star_a}`);
  if (fields.star_r) parts.push(`**Result:** ${fields.star_r}`);
  if (fields.metrics) parts.push(`**Metrics:** ${fields.metrics}`);
  return parts.join('\n\n');
}

/** Derive the short answer shown in the review deck. */
function shortAnswer(fields: StoryFields): string {
  if (fields.metrics?.trim()) return fields.metrics.trim();
  const r = fields.star_r?.trim() ?? '';
  return r.length > 60 ? r.slice(0, 60) + '…' : r;
}

/** Upsert the local card derived from a story row (insert or replace). */
async function upsertCard(db: Db, id: number, fields: StoryFields): Promise<void> {
  const cardId = `story-${id}`;
  const answerMd = storyToAnswerMd(fields);
  const short = shortAnswer(fields);
  await db.run(
    `INSERT INTO cards(id, path, anchor, start_line, pattern, series, question, answer_md,
       answer_label, short_answer_md, difficulty, where_asked, why_asked, tip, follow_ups,
       trap, keyword_flow, has_answer, is_private, source, active)
     VALUES (?, 'local/stories.md', ?, 0, 'LN', NULL, ?, ?, NULL, ?, NULL, NULL, NULL, NULL,
       '[]', NULL, NULL, 1, 0, 'local', 1)
     ON CONFLICT(id) DO UPDATE SET
       question = excluded.question,
       answer_md = excluded.answer_md,
       short_answer_md = excluded.short_answer_md,
       active = 1`,
    [cardId, cardId, fields.title, answerMd, short],
  );
}

/** CRUD for the `stories` table. Each story is mirrored as a local card. */
export const storiesRepo = {
  /** Insert a new story and its local card. Returns the new row id. */
  async create(db: Db, fields: StoryFields): Promise<number> {
    return db.tx(async (d) => {
      const now = new Date().toISOString();
      const result = await d.run(
        `INSERT INTO stories(title, star_s, star_t, star_a, star_r, metrics, tags, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          fields.title,
          fields.star_s ?? null,
          fields.star_t ?? null,
          fields.star_a ?? null,
          fields.star_r ?? null,
          fields.metrics ?? null,
          fields.tags ?? null,
          now,
        ],
      );
      const id = result.lastInsertRowId;
      await upsertCard(d, id, fields);
      return id;
    });
  },

  /** Update a story and refresh its local card. */
  async update(db: Db, id: number, fields: StoryFields): Promise<void> {
    return db.tx(async (d) => {
      const now = new Date().toISOString();
      await d.run(
        `UPDATE stories SET title=?, star_s=?, star_t=?, star_a=?, star_r=?, metrics=?, tags=?, updated_at=?
         WHERE id=?`,
        [
          fields.title,
          fields.star_s ?? null,
          fields.star_t ?? null,
          fields.star_a ?? null,
          fields.star_r ?? null,
          fields.metrics ?? null,
          fields.tags ?? null,
          now,
          id,
        ],
      );
      await upsertCard(d, id, fields);
    });
  },

  /** Delete a story and its local card. */
  async delete(db: Db, id: number): Promise<void> {
    return db.tx(async (d) => {
      await d.run(`DELETE FROM stories WHERE id = ?`, [id]);
      await d.run(`DELETE FROM cards WHERE id = ?`, [`story-${id}`]);
    });
  },

  /** All stories, newest first. */
  async list(db: Db): Promise<StoryRow[]> {
    return db.all<StoryRow>(
      `SELECT id, title, star_s, star_t, star_a, star_r, metrics, tags, updated_at
       FROM stories ORDER BY id DESC`,
    );
  },

  /** One story by id, or null. */
  async get(db: Db, id: number): Promise<StoryRow | null> {
    return (
      (await db.get<StoryRow>(
        `SELECT id, title, star_s, star_t, star_a, star_r, metrics, tags, updated_at
         FROM stories WHERE id = ?`,
        [id],
      )) ?? null
    );
  },

  /** Re-create local cards for all stories (used after backup import). */
  async restoreCards(db: Db): Promise<void> {
    const rows = await db.all<StoryRow>(
      `SELECT id, title, star_s, star_t, star_a, star_r, metrics, tags, updated_at FROM stories`,
    );
    for (const row of rows) {
      await upsertCard(db, row.id, row);
    }
  },
};
