import type { Db } from '../db/Db';
import type { Settings } from '../settings/settingsStore';
import type { Backup } from './schema';

/** Build a Backup object from the DB and current settings. */
export async function buildBackup(db: Db, settings: Settings): Promise<Backup> {
  const contentCommit = await db.get<{ value: string }>(
    `SELECT value FROM meta WHERE key = 'synced_commit'`,
  );

  const [
    progress, cardStates, reviewLogs, bookmarks, highlights,
    gaps, activity, stories, askThreads, askMessages,
    achievements, xpEvents,
  ] = await Promise.all([
    db.all(`SELECT path, last_opened_at, read_pct, last_anchor FROM progress`),
    db.all(`SELECT card_id, due, stability, difficulty, elapsed_days, scheduled_days, reps, lapses, state, last_review FROM card_state`),
    db.all(`SELECT id, card_id, rating, reviewed_at, log FROM review_log`),
    db.all(`SELECT id, path, anchor, label, created_at FROM bookmarks`),
    db.all(`SELECT id, path, anchor, quote, note, created_at FROM highlights`),
    db.all(`SELECT id, question, asked_at, resolved FROM gaps`),
    db.all(`SELECT day, actions, xp FROM activity`),
    db.all(`SELECT id, title, star_s, star_t, star_a, star_r, metrics, tags, updated_at FROM stories`),
    db.all(`SELECT id, title, created_at FROM ask_threads`),
    db.all(`SELECT id, thread_id, role, text, citations, model_id, created_at FROM ask_messages`),
    db.all(`SELECT id, unlocked_at FROM achievements`),
    db.all(`SELECT id, amount, source, day, earned_at FROM xp_events`),
  ]);

  return {
    version: 1,
    contentCommit: contentCommit?.value ?? '',
    exportedAt: new Date().toISOString(),
    progress: progress as Backup['progress'],
    cardStates: cardStates as Backup['cardStates'],
    reviewLogs: reviewLogs as Backup['reviewLogs'],
    bookmarks: bookmarks as Backup['bookmarks'],
    highlights: highlights as Backup['highlights'],
    gaps: gaps as Backup['gaps'],
    activity: activity as Backup['activity'],
    stories: stories as Backup['stories'],
    askThreads: askThreads as Backup['askThreads'],
    askMessages: askMessages as Backup['askMessages'],
    achievements: achievements as Backup['achievements'],
    xpEvents: xpEvents as Backup['xpEvents'],
    settings: {
      theme: settings.theme,
      showPrivate: settings.showPrivate,
      autoSyncWifi: settings.autoSyncWifi,
      newCardsPerDay: settings.newCardsPerDay,
      reminderTime: settings.reminderTime,
      defaultGenerator: settings.defaultGenerator,
      includeMeta: settings.includeMeta,
      allowMobileDataDownloads: settings.allowMobileDataDownloads,
      gameSounds: settings.gameSounds,
      gameHaptics: settings.gameHaptics,
      gameAnimations: settings.gameAnimations,
      dailyGoal: settings.dailyGoal,
    },
  };
}

/** Counts of rows in a Backup, for the import summary UI. */
export interface BackupCounts {
  progress: number;
  cardStates: number;
  reviewLogs: number;
  bookmarks: number;
  highlights: number;
  gaps: number;
  activity: number;
  stories: number;
  askThreads: number;
}

/** Extract counts from a Backup for display. */
export function backupCounts(b: Backup): BackupCounts {
  return {
    progress: b.progress.length,
    cardStates: b.cardStates.length,
    reviewLogs: b.reviewLogs.length,
    bookmarks: b.bookmarks.length,
    highlights: b.highlights.length,
    gaps: b.gaps.length,
    activity: b.activity.length,
    stories: b.stories.length,
    askThreads: b.askThreads.length,
  };
}
