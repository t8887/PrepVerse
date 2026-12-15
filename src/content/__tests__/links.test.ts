import { parseFile } from '../parseFile';
import { excerpt } from './helpers';

const known = new Set([
  '01-JavaScript/a.md',
  '01-JavaScript/b.md',
  '02-TypeScript/c.md',
  '01-JavaScript/Closures.md',
]);
const cfg = { knownPaths: known };

describe('links', () => {
  const text = [
    '# A',
    'See [b](./b.md) and [c](../02-TypeScript/c.md#generics) and [web](https://example.com/x.md).',
    '',
    '## Prerequisites',
    '[b again](b.md) and [[closures]].',
    '',
    '## Related',
    '[c](../02-TypeScript/c.md)',
    '',
    '## Later',
    '[missing](./nope.md#x) and `[code](./b.md)`',
    '```md',
    '[fenced](./b.md)',
    '```',
  ].join('\n');
  const f = parseFile('01-JavaScript/a.md', text, cfg);
  const find = (to: string, kind: string) =>
    f.links.find((l) => l.toPath === to && l.kind === kind);

  it('resolves relative paths, ../ and fragments', () => {
    expect(find('01-JavaScript/b.md', 'body')).toMatchObject({ fromPath: '01-JavaScript/a.md' });
    expect(find('02-TypeScript/c.md', 'body')).toMatchObject({ toAnchor: 'generics' });
  });

  it('classifies by the nearest H2 and by wikilinks', () => {
    expect(find('01-JavaScript/b.md', 'prereq')).toBeDefined();
    expect(find('02-TypeScript/c.md', 'related')).toBeDefined();
    expect(find('01-JavaScript/Closures.md', 'wiki')).toBeDefined();
  });

  it('ignores external links, inline code, and fenced code', () => {
    expect(f.links.some((l) => l.toPath.includes('example.com'))).toBe(false);
    expect(
      f.links.filter((l) => l.toPath === '01-JavaScript/b.md' && l.kind === 'body'),
    ).toHaveLength(1);
  });

  it('warns once per unresolved link', () => {
    const w = f.warnings.filter((x) => x.code === 'unresolved-link');
    expect(w).toHaveLength(1);
    expect(w[0]!.detail).toContain('nope.md');
  });

  it('does not warn when no file index is supplied', () => {
    expect(parseFile('01-JavaScript/a.md', text).warnings).toEqual([]);
  });
});

describe('real excerpt: Prerequisites and Related', () => {
  it('reads the prerequisite and skips directory links', () => {
    const p = new Set(['01-JavaScript/01-closures-promises-polyfills.md']);
    const f = parseFile('01-JavaScript/02-advanced-senior-level.md', excerpt('js-links.md'), {
      knownPaths: p,
    });
    expect(f.links).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          toPath: '01-JavaScript/01-closures-promises-polyfills.md',
          kind: 'prereq',
        }),
      ]),
    );
    expect(f.links.every((l) => l.toPath.endsWith('.md'))).toBe(true);
  });
});
