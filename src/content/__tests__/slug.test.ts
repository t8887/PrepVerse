import GithubSlugger from 'github-slugger';
import { parseFile } from '../parseFile';
import { headingPlainText } from '../slug';
import { excerpt } from './helpers';

describe('headingPlainText', () => {
  it('strips inline markdown', () => {
    expect(headingPlainText('The `useRef` **hook** and [a link](x.md) ![img](y.png)')).toBe(
      'The useRef hook and a link img',
    );
    expect(headingPlainText('Q1: Is _this_ <b>bold</b>?')).toBe('Q1: Is this bold?');
  });
});

describe('anchors', () => {
  const text = [
    '# Title',
    '## Same',
    '### Same',
    '##### Deep five',
    '## Same',
    '## 🚀 Emoji heading',
    '```',
    '## not a heading',
    '```',
    '#### Four',
    '###### Six',
    '## Same',
  ].join('\n');
  const f = parseFile('01-JavaScript/x.md', text);

  it('equals github-slugger over every heading H1-H6 in document order', () => {
    const s = new GithubSlugger();
    const heads = [
      'Title',
      'Same',
      'Same',
      'Deep five',
      'Same',
      '🚀 Emoji heading',
      'Four',
      'Six',
      'Same',
    ];
    const levels = [1, 2, 3, 5, 2, 2, 4, 6, 2];
    const slugs = heads.map((t) => s.slug(t));
    expect(f.sections.map((x) => x.anchor)).toEqual(slugs.filter((_, i) => levels[i]! <= 4));
    expect(slugs.filter((a) => a.startsWith('same'))).toEqual([
      'same',
      'same-1',
      'same-2',
      'same-3',
    ]);
  });

  it('only stores H1-H4 as sections, with heading paths', () => {
    expect(f.sections.every((x) => x.level <= 4)).toBe(true);
    expect(f.sections[2]).toMatchObject({ level: 3, headingPath: 'Title › Same › Same' });
  });

  it('matches github-slugger for a real excerpt', () => {
    const t = excerpt('nodejs-faq.md');
    const file = parseFile('03-NodeJS/06-mnc-frequently-asked.md', t);
    const s = new GithubSlugger();
    const all = t
      .split('\n')
      .filter((l) => /^#{1,6}\s/.test(l))
      .map((l) => ({
        level: l.match(/^#+/)![0].length,
        slug: s.slug(headingPlainText(l.replace(/^#+\s+/, ''))),
      }));
    expect(file.sections.map((x) => x.anchor)).toEqual(
      all.filter((h) => h.level <= 4).map((h) => h.slug),
    );
  });
});
