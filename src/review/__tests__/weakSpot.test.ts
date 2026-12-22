import { buildWeakSpotQueue } from '../weakSpot';
import type { QueueCard } from '../queue';

function card(id: string, domain: string): QueueCard {
  return {
    id,
    path: `${domain}/index.md`,
    folder_no: 1,
    start_line: 1,
    difficulty: null,
    is_private: 0,
    domain,
    next_review: null,
    due: null,
    state: null,
  };
}

function domainCounts(queue: QueueCard[]): Record<string, number> {
  return queue.reduce<Record<string, number>>((acc, c) => {
    acc[c.domain] = (acc[c.domain] ?? 0) + 1;
    return acc;
  }, {});
}

describe('buildWeakSpotQueue', () => {
  it('returns the queue unchanged when weakDomain is null', () => {
    const q = [card('c1', 'NodeJS'), card('c2', 'React')];
    expect(buildWeakSpotQueue(q, null)).toStrictEqual(q);
  });

  it('returns empty when queue is empty', () => {
    expect(buildWeakSpotQueue([], 'NodeJS')).toHaveLength(0);
  });

  it('gives weak domain ~60 % of slots', () => {
    const q = [
      ...Array.from({ length: 6 }, (_, i) => card(`n${i}`, 'NodeJS')),
      ...Array.from({ length: 4 }, (_, i) => card(`r${i}`, 'React')),
    ];
    const result = buildWeakSpotQueue(q, 'NodeJS');
    expect(result).toHaveLength(10);
    const counts = domainCounts(result);
    // 60 % of 10 = 6 weak
    expect(counts['NodeJS']).toBe(6);
    expect(counts['React']).toBe(4);
  });

  it('uses all weak cards when fewer than 60 % available', () => {
    const q = [
      card('n1', 'NodeJS'),  // only 1 weak card
      ...Array.from({ length: 9 }, (_, i) => card(`r${i}`, 'React')),
    ];
    const result = buildWeakSpotQueue(q, 'NodeJS');
    // All 1 weak card + fills rest from React
    const counts = domainCounts(result);
    expect(counts['NodeJS']).toBe(1);
    expect(counts['React']).toBe(9);
    expect(result).toHaveLength(10);
  });

  it('returns only weak cards when no other domain cards exist', () => {
    const q = Array.from({ length: 5 }, (_, i) => card(`n${i}`, 'NodeJS'));
    const result = buildWeakSpotQueue(q, 'NodeJS');
    expect(result).toHaveLength(5);
    result.forEach((c) => expect(c.domain).toBe('NodeJS'));
  });

  it('interleaves at 3:2 when both pools are large', () => {
    // 10 weak, 10 other → result[0..2] weak, result[3..4] other, result[5..7] weak…
    const q = [
      ...Array.from({ length: 10 }, (_, i) => card(`n${i}`, 'NodeJS')),
      ...Array.from({ length: 10 }, (_, i) => card(`r${i}`, 'React')),
    ];
    const result = buildWeakSpotQueue(q, 'NodeJS');
    expect(result[0]!.domain).toBe('NodeJS');
    expect(result[1]!.domain).toBe('NodeJS');
    expect(result[2]!.domain).toBe('NodeJS');
    expect(result[3]!.domain).toBe('React');
    expect(result[4]!.domain).toBe('React');
  });

  it('total length never exceeds input queue length', () => {
    for (const size of [1, 5, 10, 25]) {
      const q = [
        ...Array.from({ length: Math.floor(size * 0.7) }, (_, i) => card(`n${i}`, 'NodeJS')),
        ...Array.from({ length: Math.ceil(size * 0.3) }, (_, i) => card(`r${i}`, 'React')),
      ];
      const result = buildWeakSpotQueue(q, 'NodeJS');
      expect(result.length).toBeLessThanOrEqual(q.length);
    }
  });

  it('preserves the relative order within each pool', () => {
    const weak = Array.from({ length: 3 }, (_, i) => card(`n${i}`, 'NodeJS'));
    const other = Array.from({ length: 2 }, (_, i) => card(`r${i}`, 'React'));
    const result = buildWeakSpotQueue([...weak, ...other], 'NodeJS');
    const weakInResult = result.filter((c) => c.domain === 'NodeJS');
    expect(weakInResult.map((c) => c.id)).toEqual(['n0', 'n1', 'n2']);
  });
});
