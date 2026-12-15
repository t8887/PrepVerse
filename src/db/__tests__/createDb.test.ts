import { openNodeDb } from '../nodeDb';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

async function setup() {
  const db = await openNodeDb();
  await db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT, data BLOB)');
  return db;
}

describe('Db', () => {
  it('run, get and all with positional parameters', async () => {
    const db = await setup();
    const r = await db.run('INSERT INTO t(name) VALUES (?)', ['a']);
    expect(r.changes).toBe(1);
    expect(r.lastInsertRowId).toBe(1);
    await db.run('INSERT INTO t(name) VALUES (?)', ['b']);
    expect(await db.get<{ name: string }>('SELECT name FROM t WHERE id = ?', [2])).toEqual({
      name: 'b',
    });
    expect(await db.get('SELECT name FROM t WHERE id = ?', [99])).toBeNull();
    expect(
      (await db.all<{ name: string }>('SELECT name FROM t ORDER BY id')).map((x) => x.name),
    ).toEqual(['a', 'b']);
    db.close();
  });

  it('accepts named parameters with a $ prefix, as expo-sqlite does', async () => {
    const db = await setup();
    await db.run('INSERT INTO t(name) VALUES ($name)', { $name: 'named' });
    expect(await db.get('SELECT name FROM t WHERE name = $n', { $n: 'named' })).toEqual({
      name: 'named',
    });
    db.close();
  });

  it('round-trips null and Uint8Array values', async () => {
    const db = await setup();
    await db.run('INSERT INTO t(name, data) VALUES (?, ?)', [null, new Uint8Array([1, 2, 3])]);
    const row = await db.get<{ name: string | null; data: Uint8Array }>('SELECT name, data FROM t');
    expect(row!.name).toBeNull();
    expect(Array.from(row!.data)).toEqual([1, 2, 3]);
    db.close();
  });

  it('commits a transaction and returns the callback value', async () => {
    const db = await setup();
    const out = await db.tx(async (d) => {
      await d.run('INSERT INTO t(name) VALUES (?)', ['x']);
      await d.run('INSERT INTO t(name) VALUES (?)', ['y']);
      return 42;
    });
    expect(out).toBe(42);
    expect((await db.all('SELECT * FROM t')).length).toBe(2);
    db.close();
  });

  it('rolls back everything when the callback throws', async () => {
    const db = await setup();
    await expect(
      db.tx(async (d) => {
        await d.run('INSERT INTO t(name) VALUES (?)', ['x']);
        throw new Error('nope');
      }),
    ).rejects.toThrow('nope');
    expect((await db.all('SELECT * FROM t')).length).toBe(0);
    await db.run('INSERT INTO t(name) VALUES (?)', ['after']);
    expect((await db.all('SELECT * FROM t')).length).toBe(1);
    db.close();
  });

  it('serialises concurrent transactions: they never interleave', async () => {
    const db = await setup();
    const log: string[] = [];
    const job = (name: string) =>
      db.tx(async (d) => {
        log.push(`${name}:begin`);
        await d.run('INSERT INTO t(name) VALUES (?)', [`${name}1`]);
        await tick();
        await d.run('INSERT INTO t(name) VALUES (?)', [`${name}2`]);
        log.push(`${name}:end`);
      });
    await Promise.all([job('a'), job('b'), job('c')]);
    expect(log).toEqual(['a:begin', 'a:end', 'b:begin', 'b:end', 'c:begin', 'c:end']);
    expect(
      (await db.all<{ name: string }>('SELECT name FROM t ORDER BY id')).map((r) => r.name),
    ).toEqual(['a1', 'a2', 'b1', 'b2', 'c1', 'c2']);
    db.close();
  });

  it('makes outside statements wait for an open transaction instead of joining it', async () => {
    const db = await setup();
    const seen: number[] = [];
    const txn = db.tx(async (d) => {
      await d.run('INSERT INTO t(name) VALUES (?)', ['in-tx']);
      await tick();
      await tick();
      throw new Error('rollback me');
    });
    const outside = db
      .get<{ c: number }>('SELECT COUNT(*) AS c FROM t')
      .then((r) => seen.push(r!.c));
    await expect(txn).rejects.toThrow('rollback me');
    await outside;
    expect(seen).toEqual([0]);
    db.close();
  });

  it('joins an enclosing transaction when tx is nested', async () => {
    const db = await setup();
    await expect(
      db.tx(async (outer) => {
        await outer.run('INSERT INTO t(name) VALUES (?)', ['outer']);
        await outer.tx(async (inner) => {
          await inner.run('INSERT INTO t(name) VALUES (?)', ['inner']);
        });
        throw new Error('undo both');
      }),
    ).rejects.toThrow('undo both');
    expect((await db.all('SELECT * FROM t')).length).toBe(0);
    db.close();
  });
});
