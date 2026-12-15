import { hitLocation, cleanTableSnippet, lastHeading } from '../hitLocation';
import type { SearchHit } from '../searchService';

function makeHit(overrides: Partial<SearchHit> = {}): SearchHit {
  return {
    chunkId: 1,
    path: '03-NodeJS-Express/file.md',
    title: 'Node.js & Express',
    kind: 'text',
    headingPath: 'HTTP > REST',
    anchor: 'h-rest',
    line: 42,
    snippet: 'some snippet',
    score: 1.0,
    ...overrides,
  };
}

describe('hitLocation', () => {
  it('formats text hit with heading using last heading segment', () => {
    expect(hitLocation(makeHit({ headingPath: 'HTTP > REST', line: 42 }))).toBe(
      '03-NodeJS-Express › file › REST · line 42',
    );
  });

  it('formats hit with no heading using folder › file · line N', () => {
    expect(hitLocation(makeHit({ headingPath: '', line: 10 }))).toBe(
      '03-NodeJS-Express › file · line 10',
    );
  });

  it('formats qa hit with cardId as Q{n}', () => {
    expect(
      hitLocation(makeHit({ kind: 'qa', cardId: 'file#q3', headingPath: 'What is REST?', line: 5 })),
    ).toBe('03-NodeJS-Express › file › Q3 · line 5');
  });

  it('always includes line N', () => {
    expect(hitLocation(makeHit({ line: 99 }))).toContain('line 99');
  });

  it('handles long basename without truncation', () => {
    const hit = makeHit({
      path: '01-basics/a-very-long-filename-that-is-quite-descriptive.md',
      headingPath: '',
      line: 1,
    });
    expect(hitLocation(hit)).toBe(
      '01-basics › a-very-long-filename-that-is-quite-descriptive · line 1',
    );
  });

  it('uses heading when qa has no cardId', () => {
    expect(
      hitLocation(makeHit({ kind: 'qa', cardId: undefined, headingPath: 'What is REST?', line: 2 })),
    ).toBe('03-NodeJS-Express › file › What is REST? · line 2');
  });
});

describe('cleanTableSnippet', () => {
  it('strips leading · from table snippet', () => {
    expect(cleanTableSnippet('· cell text')).toBe('cell text');
  });

  it('strips leading whitespace and ·', () => {
    expect(cleanTableSnippet(' · cell text')).toBe('cell text');
  });

  it('leaves non-table snippet unchanged', () => {
    expect(cleanTableSnippet('normal text')).toBe('normal text');
  });

  it('strips leading | characters', () => {
    expect(cleanTableSnippet('| cell text')).toBe('cell text');
  });

  it('handles empty string', () => {
    expect(cleanTableSnippet('')).toBe('');
  });
});

describe('lastHeading', () => {
  it('returns last segment of a multi-part heading path', () => {
    expect(lastHeading('HTTP > REST > Authentication')).toBe('Authentication');
  });

  it('returns the full string when there is no separator', () => {
    expect(lastHeading('REST')).toBe('REST');
  });

  it('trims whitespace from the result', () => {
    expect(lastHeading('HTTP >  REST ')).toBe('REST');
  });
});
