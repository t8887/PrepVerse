import { Mutex } from '../mutex';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('Mutex', () => {
  it('runs tasks one at a time, in call order', async () => {
    const m = new Mutex();
    const log: string[] = [];
    const task = (name: string, ticks: number) =>
      m.run(async () => {
        log.push(`${name}:start`);
        for (let i = 0; i < ticks; i++) await tick();
        log.push(`${name}:end`);
        return name;
      });
    const results = await Promise.all([task('a', 3), task('b', 1), task('c', 0)]);
    expect(results).toEqual(['a', 'b', 'c']);
    expect(log).toEqual(['a:start', 'a:end', 'b:start', 'b:end', 'c:start', 'c:end']);
  });

  it('releases the lock when a task throws', async () => {
    const m = new Mutex();
    await expect(
      m.run(async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    await expect(m.run(async () => 'ok')).resolves.toBe('ok');
  });

  it('runs a synchronous throw as a rejection', async () => {
    const m = new Mutex();
    await expect(
      m.run(() => {
        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');
    await expect(m.run(async () => 1)).resolves.toBe(1);
  });
});
