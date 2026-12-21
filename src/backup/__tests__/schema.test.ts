import { BackupSchema } from '../schema';

function minimalBackup() {
  return {
    version: 1 as const,
    contentCommit: 'abc123',
    exportedAt: '2026-12-22T15:00:00.000Z',
    progress: [],
    cardStates: [],
    reviewLogs: [],
    bookmarks: [],
    highlights: [],
    gaps: [],
    activity: [],
    stories: [],
    askThreads: [],
    askMessages: [],
    settings: {
      theme: 'system' as const,
      showPrivate: true,
      autoSyncWifi: true,
      newCardsPerDay: 15,
      reminderTime: null,
      defaultGenerator: null,
      includeMeta: false,
      allowMobileDataDownloads: false,
    },
  };
}

test('valid minimal backup parses', () => {
  expect(() => BackupSchema.parse(minimalBackup())).not.toThrow();
});

test('wrong version is rejected', () => {
  const data = { ...minimalBackup(), version: 2 };
  expect(BackupSchema.safeParse(data).success).toBe(false);
});

test('missing contentCommit is rejected', () => {
  const { contentCommit: _, ...data } = minimalBackup();
  expect(BackupSchema.safeParse(data).success).toBe(false);
});

test('invalid theme value is rejected', () => {
  const data = { ...minimalBackup(), settings: { ...minimalBackup().settings, theme: 'blue' } };
  expect(BackupSchema.safeParse(data).success).toBe(false);
});

test('progress rows with nullable fields are accepted', () => {
  const data = {
    ...minimalBackup(),
    progress: [{ path: 'foo.md', last_opened_at: null, read_pct: 0.5, last_anchor: null }],
  };
  const result = BackupSchema.parse(data);
  expect(result.progress[0]!.read_pct).toBe(0.5);
});

test('card_state row parses correctly', () => {
  const data = {
    ...minimalBackup(),
    cardStates: [{
      card_id: 'c1', due: '2026-12-23T00:00:00Z', stability: 2.5, difficulty: 0.3,
      elapsed_days: 1, scheduled_days: 2, reps: 3, lapses: 0, state: 2, last_review: null,
    }],
  };
  expect(BackupSchema.parse(data).cardStates).toHaveLength(1);
});

test('ask message role must be user or assistant', () => {
  const data = {
    ...minimalBackup(),
    askMessages: [{ id: 1, thread_id: 1, role: 'system', text: 'x', citations: null, model_id: null, created_at: '2026-12-22T00:00:00Z' }],
  };
  expect(BackupSchema.safeParse(data).success).toBe(false);
});
