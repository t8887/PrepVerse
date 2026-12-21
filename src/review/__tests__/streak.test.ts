import { computeStreak, toISTDate } from '../streak';

describe('toISTDate', () => {
  it('returns YYYY-MM-DD in IST from UTC midnight', () => {
    // 2026-12-22 00:00 UTC = 2026-12-22 05:30 IST — same day
    expect(toISTDate(new Date('2026-12-22T00:00:00Z'))).toBe('2026-12-22');
  });

  it('rolls over at 18:30 UTC (midnight IST)', () => {
    // 2026-12-22 18:29 UTC = 2026-12-22 23:59 IST
    expect(toISTDate(new Date('2026-12-22T18:29:00Z'))).toBe('2026-12-22');
    // 2026-12-22 18:30 UTC = 2026-12-23 00:00 IST
    expect(toISTDate(new Date('2026-12-22T18:30:00Z'))).toBe('2026-12-23');
  });

  it('handles end of month rollover', () => {
    // 2026-01-31 18:30 UTC = 2026-02-01 00:00 IST
    expect(toISTDate(new Date('2026-01-31T18:30:00Z'))).toBe('2026-02-01');
  });
});

describe('computeStreak', () => {
  it('returns zero when no active days', () => {
    expect(computeStreak([], '2026-12-22')).toEqual({ current: 0, best: 0 });
  });

  it('current = 1 when only today is active', () => {
    expect(computeStreak(['2026-12-22'], '2026-12-22')).toEqual({ current: 1, best: 1 });
  });

  it('current = 1 when only yesterday is active ("keep it alive")', () => {
    expect(computeStreak(['2026-12-21'], '2026-12-22')).toEqual({ current: 1, best: 1 });
  });

  it('current = 0 when only 2 days ago is active (gap breaks streak)', () => {
    expect(computeStreak(['2026-12-20'], '2026-12-22')).toEqual({ current: 0, best: 1 });
  });

  it('counts consecutive days ending today', () => {
    const days = ['2026-12-20', '2026-12-21', '2026-12-22'];
    expect(computeStreak(days, '2026-12-22')).toEqual({ current: 3, best: 3 });
  });

  it('counts consecutive days ending yesterday (keep-alive)', () => {
    const days = ['2026-12-19', '2026-12-20', '2026-12-21'];
    expect(computeStreak(days, '2026-12-22')).toEqual({ current: 3, best: 3 });
  });

  it('a gap in past does not break current streak', () => {
    const days = ['2026-12-10', '2026-12-21', '2026-12-22'];
    expect(computeStreak(days, '2026-12-22')).toEqual({ current: 2, best: 2 });
  });

  it('best reflects a longer past run', () => {
    const days = ['2026-11-01','2026-11-02','2026-11-03','2026-11-04', '2026-12-22'];
    const result = computeStreak(days, '2026-12-22');
    expect(result.current).toBe(1);
    expect(result.best).toBe(4);
  });

  it('best = current when ongoing streak is longest', () => {
    const days = [
      '2026-11-01','2026-11-02',
      '2026-12-20','2026-12-21','2026-12-22',
    ];
    const result = computeStreak(days, '2026-12-22');
    expect(result.current).toBe(3);
    expect(result.best).toBe(3);
  });

  it('ignores future days', () => {
    // future day should not affect current streak from today
    const days = ['2026-12-22', '2026-12-23'];
    const result = computeStreak(days, '2026-12-22');
    expect(result.current).toBe(1); // only today counts for "ending today"
    expect(result.best).toBe(2);    // best can include consecutive future-past
  });
});
