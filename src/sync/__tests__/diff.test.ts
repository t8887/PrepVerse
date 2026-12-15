import { CONTENT } from '../../config/content';
import { diffTrees } from '../diff';

const inc = CONTENT.include;
const exc = CONTENT.exclude;
const e = (path: string, sha: string) => ({ path, sha });

describe('diffTrees', () => {
  const local = new Map([
    ['03-NodeJS/a.md', 'sha-a'],
    ['03-NodeJS/b.md', 'sha-b'],
    ['03-NodeJS/c.md', 'sha-c'],
  ]);

  it('finds added, modified and removed notes and counts unchanged ones', () => {
    const remote = [
      e('03-NodeJS/a.md', 'sha-a'),
      e('03-NodeJS/b.md', 'sha-b2'),
      e('03-NodeJS/d.md', 'sha-d'),
    ];
    expect(diffTrees(local, remote, inc, exc)).toEqual({
      added: ['03-NodeJS/d.md'],
      modified: ['03-NodeJS/b.md'],
      removed: ['03-NodeJS/c.md'],
      unchanged: 1,
      needsFull: false,
    });
  });

  it('ignores remote paths that are not notes (excluded, wrong extension, wrong folder)', () => {
    const remote = [
      ...[...local.entries()].map(([p, s]) => e(p, s)),
      e('.claude/commands/x.md', 'x'),
      e('CLAUDE.md', 'x'),
      e('03-NodeJS/script.js', 'x'),
      e('loose-folder/file.md', 'x'),
      e('README.md', 'r'),
    ];
    const d = diffTrees(local, [...remote], inc, exc);
    expect(d.added).toEqual(['README.md']);
    expect(d.modified).toEqual([]);
    expect(d.removed).toEqual([]);
  });

  it('treats a local note that no longer passes the include rules as removed', () => {
    const d = diffTrees(local, [e('03-NodeJS/a.md', 'sha-a')], [/^03-NodeJS\/a\.md$/], exc);
    expect(d.removed).toEqual(['03-NodeJS/b.md', '03-NodeJS/c.md']);
  });

  it('returns sorted paths', () => {
    const remote = ['z', 'a', 'm'].map((n) => e(`03-NodeJS/${n}.md`, n));
    expect(diffTrees(new Map(), remote, inc, exc).added).toEqual([
      '03-NodeJS/a.md',
      '03-NodeJS/m.md',
      '03-NodeJS/z.md',
    ]);
  });

  it('asks for a full sync above 40 added + modified, but not at 40 and not for removals', () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => e(`03-NodeJS/n${i}.md`, `s${i}`));
    expect(diffTrees(new Map(), many(40), inc, exc).needsFull).toBe(false);
    expect(diffTrees(new Map(), many(41), inc, exc).needsFull).toBe(true);
    const bigLocal = new Map(many(100).map((x) => [x.path, x.sha] as const));
    expect(diffTrees(bigLocal, [], inc, exc)).toMatchObject({
      removed: expect.any(Array),
      needsFull: false,
    });
    const mixed = diffTrees(
      new Map(many(30).map((x) => [x.path, 'old'] as const)),
      [
        ...many(30),
        ...many(41)
          .slice(30)
          .map((x) => ({ ...x, path: x.path.replace('.md', '-extra.md') })),
      ],
      inc,
      exc,
    );
    expect(mixed.added.length + mixed.modified.length).toBe(41);
    expect(mixed.needsFull).toBe(true);
  });

  it('honours a custom limit', () => {
    const remote = ['a', 'b', 'c'].map((n) => e(`03-NodeJS/${n}.md`, n));
    expect(diffTrees(new Map(), remote, inc, exc, 2).needsFull).toBe(true);
    expect(diffTrees(new Map(), remote, inc, exc, 3).needsFull).toBe(false);
  });
});
