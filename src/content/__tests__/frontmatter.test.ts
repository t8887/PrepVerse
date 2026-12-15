import { parseFile } from '../parseFile';

describe('frontmatter', () => {
  const text = [
    '---',
    'topic: Closures and polyfills',
    'level: senior',
    'status: solid',
    'last_reviewed: 2026-11-01',
    'next_review: 2026-12-20',
    '---',
    '# H1 title',
    '### Q1: A question',
    'Answer.',
  ].join('\n');

  it('prefers topic for the title and keeps status, level and a valid next_review', () => {
    const f = parseFile('01-JavaScript/x.md', text);
    expect(f.title).toBe('Closures and polyfills');
    expect(f.frontmatter).toMatchObject({ status: 'solid', level: 'senior' });
    expect(f.frontmatter?.next_review).toBe('2026-12-20');
  });

  it('keeps original line numbers (frontmatter lines count)', () => {
    const f = parseFile('01-JavaScript/x.md', text);
    expect(f.cards[0]!.startLine).toBe(9);
    expect(f.sections[0]).toMatchObject({ heading: 'H1 title', startLine: 8 });
  });

  it('drops an invalid next_review date', () => {
    const f = parseFile('01-JavaScript/x.md', '---\nnext_review: soon\n---\n# T\n');
    expect(f.frontmatter?.next_review).toBeUndefined();
  });

  it('warns on invalid YAML but still parses the body', () => {
    const f = parseFile(
      '01-JavaScript/x.md',
      '---\ntopic: [unclosed\n---\n# Body title\n### Q1: Q\nA\n',
    );
    expect(f.warnings.map((w) => w.code)).toContain('yaml');
    expect(f.frontmatter).toBeNull();
    expect(f.title).toBe('Body title');
    expect(f.cards).toHaveLength(1);
  });

  it('falls back to the first H1, then the file name', () => {
    expect(parseFile('01-JavaScript/x.md', '# From H1\n').title).toBe('From H1');
    expect(parseFile('01-JavaScript/my-file-name.md', 'no heading\n').title).toBe('my file name');
  });

  it('normalises CRLF line endings', () => {
    const f = parseFile('01-JavaScript/x.md', '# T\r\n### Q1: Q\r\nAnswer\r\n');
    expect(f.cards[0]!.answerMd).toBe('Answer');
  });
});

describe('file metadata', () => {
  it('derives folder, domain, private and meta flags', () => {
    const a = parseFile('12-Company/acme/x.md', '# T');
    expect(a).toMatchObject({
      folder: '12-Company',
      folderNo: 12,
      domain: 'Company Prep',
      isPrivate: true,
      isMeta: false,
    });
    const b = parseFile('03-NodeJS/y.md', '# T one two');
    expect(b).toMatchObject({
      folder: '03-NodeJS',
      folderNo: 3,
      domain: 'Node.js',
      isPrivate: false,
      wordCount: 4,
    });
    const c = parseFile('_meta/REPOSITORY_ANALYSIS.md', '# T');
    expect(c).toMatchObject({ folder: '_meta', folderNo: null, isMeta: true });
    const d = parseFile('README.md', '# T');
    expect(d).toMatchObject({ folder: '(root)', isMeta: true });
    expect(parseFile('14-Design-Patterns/z.md', '# T').domain).toBe('Design Patterns');
  });
});
