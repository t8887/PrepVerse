import { displayTitle } from '../displayTitle';

describe('displayTitle', () => {
  it('returns dbTitle when present and non-empty', () => {
    expect(displayTitle('03-NodeJS-Express/file.md', 'Node.js & Express')).toBe('Node.js & Express');
  });

  it('falls back to slug-converted basename when dbTitle is null', () => {
    expect(displayTitle('03-NodeJS-Express/frequently-asked.md', null)).toBe('frequently asked');
  });

  it('falls back to slug-converted basename when dbTitle is undefined', () => {
    expect(displayTitle('03-NodeJS-Express/frequently-asked.md')).toBe('frequently asked');
  });

  it('strips .md extension', () => {
    expect(displayTitle('01-Basics/intro.md')).toBe('intro');
  });

  it('replaces hyphens with spaces', () => {
    expect(displayTitle('01-Basics/multi-word-title.md')).toBe('multi word title');
  });

  it('handles single-segment path with no folder', () => {
    expect(displayTitle('index.md')).toBe('index');
  });

  it('ignores empty dbTitle and falls back', () => {
    expect(displayTitle('01-Basics/file.md', '')).toBe('file');
  });
});
