import { xpForRating, xpForRead, xpForAsk, xpForDrill } from '../xp';

describe('xpForRating', () => {
  it('Good (3) gives 3 XP', () => expect(xpForRating(3)).toBe(3));
  it('Easy (4) gives 3 XP', () => expect(xpForRating(4)).toBe(3));
  it('Again (1) gives 1 XP', () => expect(xpForRating(1)).toBe(1));
  it('Hard (2) gives 1 XP', () => expect(xpForRating(2)).toBe(1));
});

describe('fixed XP values', () => {
  it('xpForRead returns 5', () => expect(xpForRead()).toBe(5));
  it('xpForAsk returns 1', () => expect(xpForAsk()).toBe(1));
  it('xpForDrill returns 5', () => expect(xpForDrill()).toBe(5));
});
