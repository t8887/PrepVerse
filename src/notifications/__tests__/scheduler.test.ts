import {
  notificationBody,
  formatISTDateTime,
  buildDailyIds,
  weekdayToExpo,
  ONEOFF_CHANNEL,
  DAILY_CHANNEL,
  DAILY_ID_PREFIX,
  ONEOFF_ID_PREFIX,
} from '../scheduler';

// ─── notificationBody ─────────────────────────────────────────────────────────

describe('notificationBody', () => {
  it('shows singular card count', () => {
    expect(notificationBody(1, 3)).toBe('1 card due · 3-day streak');
  });

  it('shows plural card count', () => {
    expect(notificationBody(5, 1)).toBe('5 cards due · 1-day streak');
  });

  it('shows zero cards', () => {
    const body = notificationBody(0, 7);
    expect(body).toContain('0 cards due');
  });

  it('never contains a slash (note paths)', () => {
    const body = notificationBody(3, 2);
    expect(body).not.toContain('/');
  });

  it('never contains folder or file names from private folders', () => {
    const body = notificationBody(10, 30);
    // Private folder IDs must never appear
    const privateIds = ['06-SQL', '12-Company', '16-DSA', '21-Mock', '22-Revision'];
    for (const id of privateIds) {
      expect(body).not.toContain(id);
    }
  });

  it('shows zero streak without crash', () => {
    const body = notificationBody(2, 0);
    expect(body).toBeTruthy();
    expect(body).not.toContain('undefined');
    expect(body).not.toContain('NaN');
  });
});

// ─── formatISTDateTime ───────────────────────────────────────────────────────

describe('formatISTDateTime', () => {
  it('formats a UTC timestamp in IST (+5:30)', () => {
    // 2026-12-22 00:00:00 UTC = 2026-12-22 05:30:00 IST
    const utcMidnight = new Date('2026-12-22T00:00:00Z').getTime();
    const result = formatISTDateTime(utcMidnight);
    expect(result).toContain('05:30');
  });

  it('formats a time that crosses midnight IST', () => {
    // 2026-12-22 19:30:00 UTC = 2026-12-23 01:00:00 IST
    const ts = new Date('2026-12-22T19:30:00Z').getTime();
    const result = formatISTDateTime(ts);
    expect(result).toContain('01:00');
  });

  it('returns a non-empty string', () => {
    expect(formatISTDateTime(Date.now())).toBeTruthy();
  });
});

// ─── weekdayToExpo ────────────────────────────────────────────────────────────

describe('weekdayToExpo', () => {
  it('maps 0 (Sunday) → 1', () => {
    expect(weekdayToExpo(0)).toBe(1);
  });

  it('maps 6 (Saturday) → 7', () => {
    expect(weekdayToExpo(6)).toBe(7);
  });

  it('maps 1 (Monday) → 2', () => {
    expect(weekdayToExpo(1)).toBe(2);
  });
});

// ─── buildDailyIds ────────────────────────────────────────────────────────────

describe('buildDailyIds', () => {
  it('returns one "all" id when days is empty (all days)', () => {
    const ids = buildDailyIds([]);
    expect(ids).toHaveLength(1);
    expect(ids[0]).toBe(`${DAILY_ID_PREFIX}all`);
  });

  it('returns one "all" id when all 7 days selected', () => {
    const ids = buildDailyIds([0, 1, 2, 3, 4, 5, 6]);
    expect(ids).toHaveLength(1);
    expect(ids[0]).toBe(`${DAILY_ID_PREFIX}all`);
  });

  it('returns one id per selected day', () => {
    const ids = buildDailyIds([1, 3, 5]); // Mon, Wed, Fri
    expect(ids).toHaveLength(3);
    expect(ids).toContain(`${DAILY_ID_PREFIX}2`); // Mon → expo weekday 2
    expect(ids).toContain(`${DAILY_ID_PREFIX}4`); // Wed → expo weekday 4
    expect(ids).toContain(`${DAILY_ID_PREFIX}6`); // Fri → expo weekday 6
  });
});

// ─── channel and id constants ─────────────────────────────────────────────────

describe('constants', () => {
  it('DAILY_CHANNEL is defined', () => {
    expect(DAILY_CHANNEL).toBeTruthy();
  });

  it('ONEOFF_CHANNEL is defined', () => {
    expect(ONEOFF_CHANNEL).toBeTruthy();
  });

  it('DAILY_ID_PREFIX starts with prepverse', () => {
    expect(DAILY_ID_PREFIX).toMatch(/^prepverse\./);
  });

  it('ONEOFF_ID_PREFIX starts with prepverse', () => {
    expect(ONEOFF_ID_PREFIX).toMatch(/^prepverse\./);
  });
});
