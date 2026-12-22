import { z } from 'zod';

// ─── row schemas ──────────────────────────────────────────────────────────────

const ProgressRow = z.object({
  path: z.string(),
  last_opened_at: z.string().nullable(),
  read_pct: z.number(),
  last_anchor: z.string().nullable(),
});

const CardStateRow = z.object({
  card_id: z.string(),
  due: z.string(),
  stability: z.number(),
  difficulty: z.number(),
  elapsed_days: z.number(),
  scheduled_days: z.number(),
  reps: z.number(),
  lapses: z.number(),
  state: z.number(),
  last_review: z.string().nullable(),
});

const ReviewLogRow = z.object({
  id: z.number(),
  card_id: z.string(),
  rating: z.number(),
  reviewed_at: z.string(),
  log: z.string(),
});

const BookmarkRow = z.object({
  id: z.number(),
  path: z.string(),
  anchor: z.string(),
  label: z.string().nullable(),
  created_at: z.string(),
});

const HighlightRow = z.object({
  id: z.number(),
  path: z.string(),
  anchor: z.string(),
  quote: z.string(),
  note: z.string().nullable(),
  created_at: z.string(),
});

const GapRow = z.object({
  id: z.number(),
  question: z.string(),
  asked_at: z.string(),
  resolved: z.number(),
});

const ActivityRow = z.object({
  day: z.string(),
  actions: z.number(),
  xp: z.number(),
});

const StoryRow = z.object({
  id: z.number(),
  title: z.string(),
  star_s: z.string().nullable(),
  star_t: z.string().nullable(),
  star_a: z.string().nullable(),
  star_r: z.string().nullable(),
  metrics: z.string().nullable(),
  tags: z.string().nullable(),
  updated_at: z.string(),
});

const AskThreadRow = z.object({
  id: z.number(),
  title: z.string().nullable(),
  created_at: z.string(),
});

const AskMessageRow = z.object({
  id: z.number(),
  thread_id: z.number(),
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  citations: z.string().nullable(),
  model_id: z.string().nullable(),
  created_at: z.string(),
});

const AchievementBackupRow = z.object({
  id: z.string(),
  unlocked_at: z.number(),
});

const XpEventBackupRow = z.object({
  id: z.number(),
  amount: z.number(),
  source: z.string(),
  day: z.string(),
  earned_at: z.number(),
});

const SettingsRow = z.object({
  theme: z.enum(['system', 'dark', 'light', 'comic']),
  showPrivate: z.boolean(),
  autoSyncWifi: z.boolean(),
  newCardsPerDay: z.number(),
  reminderTime: z.string().nullable(),
  defaultGenerator: z.string().nullable(),
  includeMeta: z.boolean(),
  allowMobileDataDownloads: z.boolean(),
  gameSounds: z.boolean().optional(),
  gameHaptics: z.boolean().optional(),
  gameAnimations: z.boolean().optional(),
  dailyGoal: z.number().optional(),
});

// ─── top-level schema ─────────────────────────────────────────────────────────

/** Zod schema for the PrepVerse backup file (§15). */
export const BackupSchema = z.object({
  version: z.literal(1),
  contentCommit: z.string(),
  exportedAt: z.string(),
  progress: z.array(ProgressRow),
  cardStates: z.array(CardStateRow),
  reviewLogs: z.array(ReviewLogRow),
  bookmarks: z.array(BookmarkRow),
  highlights: z.array(HighlightRow),
  gaps: z.array(GapRow),
  activity: z.array(ActivityRow),
  stories: z.array(StoryRow),
  askThreads: z.array(AskThreadRow),
  askMessages: z.array(AskMessageRow),
  achievements: z.array(AchievementBackupRow).optional(),
  xpEvents: z.array(XpEventBackupRow).optional(),
  settings: SettingsRow,
});

/** Inferred TypeScript type for a valid backup. */
export type Backup = z.infer<typeof BackupSchema>;
