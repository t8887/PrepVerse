import { mapPool } from '../pool';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('mapPool', () => {
  it('returns results in input order', async () => {
    const out = await mapPool([30, 10, 20], 2, async (n, i) => {
      await new Promise((r) => setTimeout(r, n));
      return `${i}:${n}`;
    });
    expect(out).toEqual(['0:30', '1:10', '2:20']);
  });

  it('never runs more than `limit` at once, and uses all slots', async () => {
    let active = 0;
    let max = 0;
    await mapPool(
      Array.from({ length: 12 }, (_, i) => i),
      4,
      async () => {
        active++;
        max = Math.max(max, active);
        await tick();
        await tick();
        active--;
      },
    );
    expect(max).toBe(4);
  });

  it('rejects with the first error and starts no new work afterwards', async () => {
    const started: number[] = [];
    await expect(
      mapPool([1, 2, 3, 4, 5, 6], 2, async (n) => {
        started.push(n);
        await tick();
        if (n === 2) throw new Error('boom');
        return n;
      }),
    ).rejects.toThrow('boom');
    await tick();
    await tick();
    expect(started.length).toBeLessThan(6);
  });

  it('handles empty input and limits larger than the list', async () => {
    expect(await mapPool([], 4, async (x: number) => x)).toEqual([]);
    expect(await mapPool([1, 2], 10, async (x) => x * 2)).toEqual([2, 4]);
  });
});
