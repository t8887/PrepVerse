import { storiesRepo, storyToAnswerMd } from '../stories';
import { openMigratedDb } from '../../__tests__/testDb';

// ─── storyToAnswerMd ──────────────────────────────────────────────────────────

describe('storyToAnswerMd', () => {
  it('formats all STAR fields with bold headings', () => {
    const md = storyToAnswerMd({
      title: 'Led migration',
      star_s: 'Team was on a monolith.',
      star_t: 'Migrate auth to microservice.',
      star_a: 'Wrote adapter, ran dual writes.',
      star_r: 'Zero downtime.',
      metrics: 'Latency -30%, errors 0',
    });
    expect(md).toContain('**Situation:** Team was on a monolith.');
    expect(md).toContain('**Task:** Migrate auth to microservice.');
    expect(md).toContain('**Action:** Wrote adapter, ran dual writes.');
    expect(md).toContain('**Result:** Zero downtime.');
    expect(md).toContain('**Metrics:** Latency -30%, errors 0');
  });

  it('omits sections that are null or absent', () => {
    const md = storyToAnswerMd({ title: 'T', star_a: 'Did a thing.' });
    expect(md).not.toContain('**Situation:**');
    expect(md).toContain('**Action:** Did a thing.');
  });

  it('returns empty string when all STAR fields are absent', () => {
    expect(storyToAnswerMd({ title: 'T' })).toBe('');
  });
});

// ─── storiesRepo ──────────────────────────────────────────────────────────────

describe('storiesRepo.create', () => {
  it('inserts a story and returns a numeric id', async () => {
    const db = await openMigratedDb();
    const id = await storiesRepo.create(db, {
      title: 'Led migration',
      star_s: 'Monolith.',
      star_r: 'Zero downtime.',
    });
    expect(typeof id).toBe('number');
    expect(id).toBeGreaterThan(0);
    db.close();
  });

  it('creates a local card with id story-<id>', async () => {
    const db = await openMigratedDb();
    const id = await storiesRepo.create(db, { title: 'My story', star_a: 'Did X.' });
    const card = await db.get<{ id: string; source: string; pattern: string; active: number }>(
      `SELECT id, source, pattern, active FROM cards WHERE id = ?`,
      [`story-${id}`],
    );
    expect(card).toBeDefined();
    expect(card!.source).toBe('local');
    expect(card!.pattern).toBe('LN');
    expect(card!.active).toBe(1);
    db.close();
  });

  it('sets the card question to the story title', async () => {
    const db = await openMigratedDb();
    const id = await storiesRepo.create(db, { title: 'Big win', star_r: 'Revenue +20%.' });
    const card = await db.get<{ question: string }>(`SELECT question FROM cards WHERE id = ?`, [
      `story-${id}`,
    ]);
    expect(card!.question).toBe('Big win');
    db.close();
  });

  it('sets short_answer_md from metrics when present', async () => {
    const db = await openMigratedDb();
    const id = await storiesRepo.create(db, {
      title: 'T',
      star_r: 'Some long result text here.',
      metrics: 'Latency -30%',
    });
    const card = await db.get<{ short_answer_md: string }>(
      `SELECT short_answer_md FROM cards WHERE id = ?`,
      [`story-${id}`],
    );
    expect(card!.short_answer_md).toBe('Latency -30%');
    db.close();
  });

  it('falls back to star_r for short_answer_md when metrics is absent', async () => {
    const db = await openMigratedDb();
    const id = await storiesRepo.create(db, { title: 'T', star_r: 'Result text.' });
    const card = await db.get<{ short_answer_md: string }>(
      `SELECT short_answer_md FROM cards WHERE id = ?`,
      [`story-${id}`],
    );
    expect(card!.short_answer_md).toBe('Result text.');
    db.close();
  });
});

describe('storiesRepo.list', () => {
  it('returns all stories newest first', async () => {
    const db = await openMigratedDb();
    await storiesRepo.create(db, { title: 'First' });
    await storiesRepo.create(db, { title: 'Second' });
    const rows = await storiesRepo.list(db);
    expect(rows).toHaveLength(2);
    expect(rows[0].title).toBe('Second');
    expect(rows[1].title).toBe('First');
    db.close();
  });

  it('returns an empty array when no stories exist', async () => {
    const db = await openMigratedDb();
    const rows = await storiesRepo.list(db);
    expect(rows).toHaveLength(0);
    db.close();
  });
});

describe('storiesRepo.get', () => {
  it('returns the story by id', async () => {
    const db = await openMigratedDb();
    const id = await storiesRepo.create(db, { title: 'Found', star_s: 'Situation.' });
    const row = await storiesRepo.get(db, id);
    expect(row).not.toBeNull();
    expect(row!.title).toBe('Found');
    expect(row!.star_s).toBe('Situation.');
    db.close();
  });

  it('returns null for a missing id', async () => {
    const db = await openMigratedDb();
    const row = await storiesRepo.get(db, 9999);
    expect(row).toBeNull();
    db.close();
  });
});

describe('storiesRepo.update', () => {
  it('updates the story row', async () => {
    const db = await openMigratedDb();
    const id = await storiesRepo.create(db, { title: 'Original' });
    await storiesRepo.update(db, id, { title: 'Updated', star_r: 'New result.' });
    const row = await storiesRepo.get(db, id);
    expect(row!.title).toBe('Updated');
    expect(row!.star_r).toBe('New result.');
    db.close();
  });

  it('refreshes the local card after update', async () => {
    const db = await openMigratedDb();
    const id = await storiesRepo.create(db, { title: 'Old title' });
    await storiesRepo.update(db, id, { title: 'New title', star_a: 'Action.' });
    const card = await db.get<{ question: string; answer_md: string }>(
      `SELECT question, answer_md FROM cards WHERE id = ?`,
      [`story-${id}`],
    );
    expect(card!.question).toBe('New title');
    expect(card!.answer_md).toContain('**Action:** Action.');
    db.close();
  });
});

describe('storiesRepo.delete', () => {
  it('removes both the story and its local card', async () => {
    const db = await openMigratedDb();
    const id = await storiesRepo.create(db, { title: 'To delete' });
    await storiesRepo.delete(db, id);
    expect(await storiesRepo.get(db, id)).toBeNull();
    const card = await db.get(`SELECT id FROM cards WHERE id = ?`, [`story-${id}`]);
    expect(card).toBeNull();
    db.close();
  });
});

describe('storiesRepo.restoreCards', () => {
  it('upserts local cards for all stories', async () => {
    const db = await openMigratedDb();
    const id1 = await storiesRepo.create(db, { title: 'S1' });
    const id2 = await storiesRepo.create(db, { title: 'S2' });
    // Simulate post-import state: cards deleted, stories remain
    await db.run(`DELETE FROM cards WHERE source = 'local'`);
    await storiesRepo.restoreCards(db);
    const c1 = await db.get(`SELECT id FROM cards WHERE id = ?`, [`story-${id1}`]);
    const c2 = await db.get(`SELECT id FROM cards WHERE id = ?`, [`story-${id2}`]);
    expect(c1).toBeDefined();
    expect(c2).toBeDefined();
    db.close();
  });
});
