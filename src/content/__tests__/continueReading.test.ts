import { pickContinueReading, type ProgressEntry } from '../continueReading';

describe('pickContinueReading', () => {
  it('returns null for empty list', () => {
    expect(pickContinueReading([])).toBeNull();
  });

  it('returns null when all notes are 100%', () => {
    const entries: ProgressEntry[] = [
      { path: 'a.md', read_pct: 100 },
      { path: 'b.md', read_pct: 100 },
    ];
    expect(pickContinueReading(entries)).toBeNull();
  });

  it('returns the first entry under 100% (most recent first)', () => {
    const entries: ProgressEntry[] = [
      { path: 'recent.md', read_pct: 60 },
      { path: 'older.md', read_pct: 30 },
    ];
    expect(pickContinueReading(entries)).toEqual({ path: 'recent.md', read_pct: 60 });
  });

  it('skips 100% notes even when they come first', () => {
    const entries: ProgressEntry[] = [
      { path: 'done.md', read_pct: 100 },
      { path: 'in-progress.md', read_pct: 45 },
    ];
    expect(pickContinueReading(entries)).toEqual({ path: 'in-progress.md', read_pct: 45 });
  });

  it('treats 99.9% as not complete', () => {
    const entries: ProgressEntry[] = [{ path: 'almost.md', read_pct: 99.9 }];
    expect(pickContinueReading(entries)).toEqual({ path: 'almost.md', read_pct: 99.9 });
  });
});
