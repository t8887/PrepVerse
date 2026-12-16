import type { RawHit } from '../rrf';
import { rrfRank } from '../rrf';

function hit(id: number, overrides: Partial<RawHit> = {}): RawHit {
  return {
    id,
    path: `folder/file${id}.md`,
    title: `File ${id}`,
    kind: 'text',
    heading_path: 'Introduction',
    anchor: 'intro',
    start_line: 10,
    card_id: null,
    is_meta: 0,
    score: -1,
    snip: 'some text',
    ...overrides,
  };
}

describe('rrfRank', () => {
  it('returns empty array for empty lists', () => {
    expect(rrfRank([], [])).toEqual([]);
    expect(rrfRank([[]], [])).toEqual([]);
  });

  it('rank 1 (index 0) contributes 1/61', () => {
    const result = rrfRank([[hit(1)]], []);
    expect(result[0]!.score).toBeCloseTo(1 / 61);
  });

  it('rank 2 contributes 1/62', () => {
    const result = rrfRank([[hit(1), hit(2)]], []);
    expect(result[1]!.score).toBeCloseTo(1 / 62);
  });

  it('item in two lists accumulates scores', () => {
    const result = rrfRank([[hit(1), hit(2)], [hit(1), hit(3)]], []);
    const r1 = result.find((h) => h.id === 1)!;
    expect(r1.score).toBeCloseTo(1 / 61 + 1 / 61);
  });

  it('sorts highest score first', () => {
    // hit 1 appears in both lists at rank 1 (best), hit 2 only in one
    const result = rrfRank([[hit(1), hit(2)], [hit(1)]], []);
    expect(result[0]!.id).toBe(1);
  });

  it('applies qa boost (×1.25)', () => {
    const plain = rrfRank([[hit(1)]], []);
    const qa = rrfRank([[hit(2, { kind: 'qa' })]], []);
    expect(qa[0]!.score).toBeCloseTo(plain[0]!.score * 1.25);
  });

  it('applies heading_path boost (×1.15) when all terms present', () => {
    const noBoost = rrfRank([[hit(1, { heading_path: 'Introduction' })]], ['closure']);
    const withBoost = rrfRank(
      [[hit(2, { heading_path: 'Closure Examples' })]],
      ['closure'],
    );
    expect(withBoost[0]!.score).toBeCloseTo(noBoost[0]!.score * 1.15);
  });

  it('no heading boost when only some terms present', () => {
    const r = rrfRank([[hit(1, { heading_path: 'Introduction' })]], ['closure', 'scope']);
    expect(r[0]!.score).toBeCloseTo(1 / 61); // no boost applied
  });

  it('heading boost is case-insensitive', () => {
    const r = rrfRank([[hit(1, { heading_path: 'CLOSURE DETAILS' })]], ['closure']);
    expect(r[0]!.score).toBeCloseTo((1 / 61) * 1.15);
  });

  it('applies meta penalty (×0.6)', () => {
    const normal = rrfRank([[hit(1)]], []);
    const meta = rrfRank([[hit(2, { is_meta: 1 })]], []);
    expect(meta[0]!.score).toBeCloseTo(normal[0]!.score * 0.6);
  });

  it('stacks boosts: qa + heading gives ×1.25 × 1.15', () => {
    const base = rrfRank([[hit(1)]], []);
    const boosted = rrfRank(
      [[hit(2, { kind: 'qa', heading_path: 'Closure' })]],
      ['closure'],
    );
    expect(boosted[0]!.score).toBeCloseTo(base[0]!.score * 1.25 * 1.15);
  });

  it('maps start_line to line, card_id to cardId', () => {
    const result = rrfRank([[hit(1, { start_line: 42, card_id: 'abc' })]], []);
    expect(result[0]!.line).toBe(42);
    expect(result[0]!.cardId).toBe('abc');
  });

  it('null card_id becomes undefined', () => {
    const result = rrfRank([[hit(1, { card_id: null })]], []);
    expect(result[0]!.cardId).toBeUndefined();
  });

  it('deduplicates: same id from two lists appears once', () => {
    const result = rrfRank([[hit(5), hit(6)], [hit(5), hit(7)]], []);
    const ids = result.map((h) => h.id);
    expect(ids.filter((id) => id === 5)).toHaveLength(1);
  });

  // Three-list RRF (keyword + trigram + meaning)
  it('accumulates scores from three lists', () => {
    // hit(1) appears at rank 1 in all three lists
    const result = rrfRank(
      [[hit(1), hit(2)], [hit(1), hit(3)], [hit(1), hit(4)]],
      [],
    );
    const r1 = result.find((h) => h.id === 1)!;
    expect(r1.score).toBeCloseTo(1 / 61 + 1 / 61 + 1 / 61);
  });

  it('hit in three lists outranks hit in one list', () => {
    const result = rrfRank(
      [[hit(1), hit(2)], [hit(1), hit(3)], [hit(1), hit(4)]],
      [],
    );
    expect(result[0]!.id).toBe(1);
  });

  it('third list contributes independently to rank', () => {
    // hit(1) only in list 3 at rank 1; hit(2) only in lists 1+2 at rank 1
    const listOnly3 = rrfRank([[], [], [hit(1)]], []);
    const listTwo = rrfRank([[hit(2)], [hit(2)], []], []);
    // hit in two lists scores higher than hit in one list
    expect(listTwo[0]!.score).toBeGreaterThan(listOnly3[0]!.score);
  });
});
