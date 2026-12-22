import type { Db } from '../db/Db';
import { BackupSchema } from './schema';
import type { Backup } from './schema';
import { backupCounts } from './export';
import type { BackupCounts } from './export';
import { storiesRepo } from '../db/repositories/stories';

export type { BackupCounts };

/** Parse and validate a JSON string as a Backup; throws on invalid input. */
export function parseBackup(json: string): Backup {
  const data: unknown = JSON.parse(json);
  return BackupSchema.parse(data);
}

/**
 * Replace local progress tables with data from a validated Backup.
 * Cards whose IDs no longer exist are kept as inactive history in card_state/review_log.
 * Returns counts of imported rows.
 */
export async function importBackup(db: Db, backup: Backup): Promise<BackupCounts> {
  // Disable FK checks so card_state/review_log rows for deleted cards are kept as history (§15).
  await db.run('PRAGMA foreign_keys = OFF');
  await db.run('BEGIN');
  try {
    await db.run('DELETE FROM progress');
    await db.run('DELETE FROM card_state');
    await db.run('DELETE FROM review_log');
    await db.run('DELETE FROM bookmarks');
    await db.run('DELETE FROM highlights');
    await db.run('DELETE FROM gaps');
    await db.run('DELETE FROM activity');
    await db.run('DELETE FROM stories');
    await db.run("DELETE FROM cards WHERE source = 'local'");
    await db.run('DELETE FROM ask_threads');
    await db.run('DELETE FROM ask_messages');
    await db.run('DELETE FROM achievements');
    await db.run('DELETE FROM xp_events');

    for (const r of backup.progress) {
      await db.run(
        `INSERT INTO progress(path, last_opened_at, read_pct, last_anchor) VALUES (?, ?, ?, ?)`,
        [r.path, r.last_opened_at, r.read_pct, r.last_anchor],
      );
    }

    for (const r of backup.cardStates) {
      await db.run(
        `INSERT INTO card_state(card_id, due, stability, difficulty, elapsed_days, scheduled_days, reps, lapses, state, last_review)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.card_id, r.due, r.stability, r.difficulty, r.elapsed_days, r.scheduled_days, r.reps, r.lapses, r.state, r.last_review],
      );
    }

    for (const r of backup.reviewLogs) {
      await db.run(
        `INSERT INTO review_log(id, card_id, rating, reviewed_at, log) VALUES (?, ?, ?, ?, ?)`,
        [r.id, r.card_id, r.rating, r.reviewed_at, r.log],
      );
    }

    for (const r of backup.bookmarks) {
      await db.run(
        `INSERT INTO bookmarks(id, path, anchor, label, created_at) VALUES (?, ?, ?, ?, ?)`,
        [r.id, r.path, r.anchor, r.label, r.created_at],
      );
    }

    for (const r of backup.highlights) {
      await db.run(
        `INSERT INTO highlights(id, path, anchor, quote, note, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        [r.id, r.path, r.anchor, r.quote, r.note, r.created_at],
      );
    }

    for (const r of backup.gaps) {
      await db.run(
        `INSERT INTO gaps(id, question, asked_at, resolved) VALUES (?, ?, ?, ?)`,
        [r.id, r.question, r.asked_at, r.resolved],
      );
    }

    for (const r of backup.activity) {
      await db.run(
        `INSERT INTO activity(day, actions, xp) VALUES (?, ?, ?)`,
        [r.day, r.actions, r.xp],
      );
    }

    for (const r of backup.stories) {
      await db.run(
        `INSERT INTO stories(id, title, star_s, star_t, star_a, star_r, metrics, tags, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.title, r.star_s, r.star_t, r.star_a, r.star_r, r.metrics, r.tags, r.updated_at],
      );
    }

    for (const r of backup.askThreads) {
      await db.run(
        `INSERT INTO ask_threads(id, title, created_at) VALUES (?, ?, ?)`,
        [r.id, r.title, r.created_at],
      );
    }

    for (const r of backup.askMessages) {
      await db.run(
        `INSERT INTO ask_messages(id, thread_id, role, text, citations, model_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.thread_id, r.role, r.text, r.citations, r.model_id, r.created_at],
      );
    }

    for (const r of backup.achievements ?? []) {
      await db.run(
        `INSERT INTO achievements(id, unlocked_at) VALUES (?, ?) ON CONFLICT(id) DO NOTHING`,
        [r.id, r.unlocked_at],
      );
    }

    for (const r of backup.xpEvents ?? []) {
      await db.run(
        `INSERT INTO xp_events(id, amount, source, day, earned_at) VALUES (?, ?, ?, ?, ?)`,
        [r.id, r.amount, r.source, r.day, r.earned_at],
      );
    }

    await db.run('COMMIT');
  } catch (err) {
    await db.run('ROLLBACK');
    throw err;
  } finally {
    await db.run('PRAGMA foreign_keys = ON');
  }

  // Re-create local cards from restored stories (cards table was not in the backup).
  await storiesRepo.restoreCards(db);

  return backupCounts(backup);
}

/**
 * Erase all local progress tables. Requires the string `'RESET'` as confirmation.
 * Throws if the confirmation does not match.
 */
export async function eraseProgress(db: Db, confirmation: string): Promise<void> {
  if (confirmation !== 'RESET') throw new Error('Type RESET to confirm');

  await db.run('BEGIN');
  try {
    await db.run('DELETE FROM progress');
    await db.run('DELETE FROM card_state');
    await db.run('DELETE FROM review_log');
    await db.run('DELETE FROM bookmarks');
    await db.run('DELETE FROM highlights');
    await db.run('DELETE FROM gaps');
    await db.run('DELETE FROM activity');
    await db.run('DELETE FROM stories');
    await db.run("DELETE FROM cards WHERE source = 'local'");
    await db.run('DELETE FROM ask_threads');
    await db.run('DELETE FROM ask_messages');
    await db.run('DELETE FROM achievements');
    await db.run('DELETE FROM xp_events');
    await db.run('COMMIT');
  } catch (err) {
    await db.run('ROLLBACK');
    throw err;
  }
}
