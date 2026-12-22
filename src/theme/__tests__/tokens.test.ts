import { oliveDark, paper, comicBook, type Roles } from '../tokens';

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const themes: [string, Roles][] = [
  ['olive-dark', oliveDark],
  ['paper', paper],
  ['comic-book', comicBook],
];

describe.each(themes)('%s theme', (_name, t) => {
  it('defines every role as a non-empty string or positive number', () => {
    for (const [key, value] of Object.entries(t)) {
      expect(key).toBeTruthy();
      if (typeof value === 'number') {
        expect(value).toBeGreaterThan(0);
      } else {
        expect(typeof value).toBe('string');
        expect((value as string).length).toBeGreaterThan(0);
      }
    }
  });

  it.each(['text', 'textSoft', 'textMuted'] as const)('%s meets AA on bg and surface', (role) => {
    expect(contrast(t[role], t.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t[role], t.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it('onAccent is readable on accent', () => {
    expect(contrast(t.onAccent, t.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it('onBrandOlive is readable on brandOlive', () => {
    expect(contrast(t.onBrandOlive, t.brandOlive)).toBeGreaterThanOrEqual(4.5);
  });

  it('accent is readable as text on bg', () => {
    expect(contrast(t.accent, t.bg)).toBeGreaterThanOrEqual(4.5);
  });
});

it('all three themes have the same keys', () => {
  const sorted = Object.keys(oliveDark).sort();
  expect(Object.keys(paper).sort()).toEqual(sorted);
  expect(Object.keys(comicBook).sort()).toEqual(sorted);
});

it('comicBook has scheme light', () => {
  expect(comicBook.scheme).toBe('light');
});

it('comicBook has distinct palette from paper', () => {
  expect(comicBook.accent).not.toBe(paper.accent);
  expect(comicBook.bg).not.toBe(paper.bg);
});
