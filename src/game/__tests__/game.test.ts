import { xpForLevel, levelForXP, levelProgress } from '../levels';
import { incrementCombo, comboBonus } from '../combo';
import { isGoalMet, goalFraction, GOAL_OPTIONS, DEFAULT_GOAL } from '../goals';
import { checkAchievements } from '../achievements';
import { crownsForStability, isFolderMastered } from '../folderMastery';
import { freezesEarned, applyStreakFreezes, MAX_FREEZES } from '../streakFreeze';

// ─── levels ──────────────────────────────────────────────────────────────────

describe('xpForLevel', () => {
  it('level 1 starts at 0 XP', () => expect(xpForLevel(1)).toBe(0));
  it('level 2 starts at 50 XP', () => expect(xpForLevel(2)).toBe(50));
  it('level 3 starts at 150 XP', () => expect(xpForLevel(3)).toBe(150));
  it('level 4 starts at 300 XP', () => expect(xpForLevel(4)).toBe(300));
});

describe('levelForXP', () => {
  it('0 XP → level 1', () => expect(levelForXP(0)).toBe(1));
  it('49 XP → level 1', () => expect(levelForXP(49)).toBe(1));
  it('50 XP → level 2', () => expect(levelForXP(50)).toBe(2));
  it('149 XP → level 2', () => expect(levelForXP(149)).toBe(2));
  it('150 XP → level 3', () => expect(levelForXP(150)).toBe(3));
  it('299 XP → level 3', () => expect(levelForXP(299)).toBe(3));
  it('300 XP → level 4', () => expect(levelForXP(300)).toBe(4));
});

describe('levelProgress', () => {
  it('halfway through level 2 (100 XP)', () => {
    const p = levelProgress(100);
    expect(p.level).toBe(2);
    expect(p.current).toBe(50);
    expect(p.needed).toBe(100);
    expect(p.fraction).toBeCloseTo(0.5);
  });

  it('at start of level 1', () => {
    const p = levelProgress(0);
    expect(p.level).toBe(1);
    expect(p.fraction).toBeGreaterThanOrEqual(0);
  });
});

// ─── combo ───────────────────────────────────────────────────────────────────

describe('incrementCombo', () => {
  it('Good (3) increments', () => expect(incrementCombo(2, 3)).toBe(3));
  it('Easy (4) increments', () => expect(incrementCombo(2, 4)).toBe(3));
  it('Again (1) resets', () => expect(incrementCombo(4, 1)).toBe(0));
  it('Hard (2) resets', () => expect(incrementCombo(4, 2)).toBe(0));
});

describe('comboBonus', () => {
  it('no bonus below 5', () => expect(comboBonus(4)).toBe(0));
  it('+2 XP at 5', () => expect(comboBonus(5)).toBe(2));
  it('+2 XP at 10', () => expect(comboBonus(10)).toBe(2));
  it('no bonus at 6', () => expect(comboBonus(6)).toBe(0));
});

// ─── goals ───────────────────────────────────────────────────────────────────

describe('goals', () => {
  it('DEFAULT_GOAL is 30', () => expect(DEFAULT_GOAL).toBe(30));
  it('GOAL_OPTIONS includes 15, 30, 50, 80', () => {
    expect(GOAL_OPTIONS).toContain(15);
    expect(GOAL_OPTIONS).toContain(30);
    expect(GOAL_OPTIONS).toContain(50);
    expect(GOAL_OPTIONS).toContain(80);
  });
  it('isGoalMet: exactly at goal', () => expect(isGoalMet(30, 30)).toBe(true));
  it('isGoalMet: below goal', () => expect(isGoalMet(29, 30)).toBe(false));
  it('goalFraction: half', () => expect(goalFraction(15, 30)).toBeCloseTo(0.5));
  it('goalFraction: capped at 1', () => expect(goalFraction(100, 30)).toBe(1));
});

// ─── achievements ─────────────────────────────────────────────────────────────

const BASE_STATS = {
  totalReviews: 0,
  streakDays: 0,
  notesRead: 0,
  folderMastered: false,
  askCount: 0,
  drillCount: 0,
  reviewHourIST: 10,
};

describe('checkAchievements', () => {
  it('unlocks first_steps on first review', () => {
    const r = checkAchievements({ ...BASE_STATS, totalReviews: 1 });
    expect(r).toContain('first_steps');
  });

  it('unlocks on_fire at 7-day streak', () => {
    const r = checkAchievements({ ...BASE_STATS, streakDays: 7 });
    expect(r).toContain('on_fire');
  });

  it('unlocks unstoppable at 30-day streak', () => {
    const r = checkAchievements({ ...BASE_STATS, streakDays: 30 });
    expect(r).toContain('unstoppable');
  });

  it('does not re-unlock already-earned achievements', () => {
    const already = new Set<'on_fire'>(['on_fire']);
    const r = checkAchievements({ ...BASE_STATS, streakDays: 7 }, already as never);
    expect(r).not.toContain('on_fire');
  });

  it('unlocks night_owl after 23:00 IST', () => {
    const r = checkAchievements({ ...BASE_STATS, totalReviews: 1, reviewHourIST: 23 });
    expect(r).toContain('night_owl');
  });

  it('does not unlock night_owl at 22:00', () => {
    const r = checkAchievements({ ...BASE_STATS, totalReviews: 1, reviewHourIST: 22 });
    expect(r).not.toContain('night_owl');
  });
});

// ─── folderMastery ───────────────────────────────────────────────────────────

describe('crownsForStability', () => {
  it('5 crowns at stability >= 365', () => expect(crownsForStability(365)).toBe(5));
  it('4 crowns at stability 90–364', () => expect(crownsForStability(90)).toBe(4));
  it('3 crowns at stability 30–89', () => expect(crownsForStability(30)).toBe(3));
  it('2 crowns at stability 7–29', () => expect(crownsForStability(7)).toBe(2));
  it('1 crown at stability 1–6', () => expect(crownsForStability(1)).toBe(1));
  it('0 crowns below 1', () => expect(crownsForStability(0.5)).toBe(0));
});

describe('isFolderMastered', () => {
  it('false when empty', () => expect(isFolderMastered([])).toBe(false));
  it('true when all cards stability >= 1', () => expect(isFolderMastered([1, 2, 5])).toBe(true));
  it('false when any card stability < 1', () => expect(isFolderMastered([1, 0.5, 5])).toBe(false));
});

// ─── streakFreeze ─────────────────────────────────────────────────────────────

describe('freezesEarned', () => {
  it('0 for streak < 7', () => expect(freezesEarned(6)).toBe(0));
  it('1 for streak 7–13', () => expect(freezesEarned(7)).toBe(1));
  it('2 for streak >= 14 (capped at MAX_FREEZES)', () => {
    expect(freezesEarned(14)).toBe(2);
    expect(freezesEarned(100)).toBe(MAX_FREEZES);
  });
});

describe('applyStreakFreezes', () => {
  it('patches a single-day gap', () => {
    const days = ['2026-12-20', '2026-12-21', '2026-12-23'];
    const today = '2026-12-23';
    const { patchedDays, consumed } = applyStreakFreezes(days, today, 1);
    expect(patchedDays).toContain('2026-12-22');
    expect(consumed).toBe(1);
  });

  it('does not patch a 2-day gap', () => {
    const days = ['2026-12-20', '2026-12-23'];
    const today = '2026-12-23';
    const { consumed } = applyStreakFreezes(days, today, 1);
    expect(consumed).toBe(0);
  });

  it('no freezes available → returns unchanged', () => {
    const days = ['2026-12-20', '2026-12-22'];
    const today = '2026-12-22';
    const { patchedDays, consumed } = applyStreakFreezes(days, today, 0);
    expect(patchedDays).toEqual(days);
    expect(consumed).toBe(0);
  });
});
