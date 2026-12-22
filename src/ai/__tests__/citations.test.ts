import { parseCitations, isNotInNotes, lowCoverage, stripMetaOpeners } from '../citations';

describe('parseCitations', () => {
  it('parses [n] inline citations', () => {
    const result = parseCitations('Closures capture scope. [1]', 3);
    expect(result).toEqual([{ n: 1 }]);
  });

  it('parses [n][m] adjacent citations', () => {
    const result = parseCitations('Event loop has phases. [1][2]', 3);
    expect(result.map((c) => c.n)).toEqual([1, 2]);
  });

  it('parses [n, m] comma citations', () => {
    const result = parseCitations('Promises are async. [2, 3]', 3);
    expect(result.map((c) => c.n)).toEqual([2, 3]);
  });

  it('drops citation numbers out of range', () => {
    const result = parseCitations('Text [0] and [4]', 3);
    expect(result).toHaveLength(0);
  });

  it('drops duplicate citation numbers', () => {
    const result = parseCitations('Text [1][1]', 3);
    expect(result).toHaveLength(1);
  });

  it('returns empty array for no citations', () => {
    expect(parseCitations('No references here.', 2)).toHaveLength(0);
  });

  it('handles mixed valid and invalid in one span [1, 5] with numNotes=3', () => {
    const result = parseCitations('Text [1, 5]', 3);
    expect(result.map((c) => c.n)).toEqual([1]);
  });
});

describe('isNotInNotes', () => {
  it('returns true when text starts with NOT_IN_NOTES', () => {
    expect(isNotInNotes('NOT_IN_NOTES')).toBe(true);
    expect(isNotInNotes('NOT_IN_NOTES. I cannot help.')).toBe(true);
  });

  it('returns false when NOT_IN_NOTES is not at the start', () => {
    expect(isNotInNotes('The answer is NOT_IN_NOTES somewhere.')).toBe(false);
    expect(isNotInNotes('Closures capture outer scope. [1]')).toBe(false);
  });
});

describe('lowCoverage', () => {
  it('returns false when every sentence has a citation', () => {
    expect(lowCoverage('First sentence. [1] Second sentence. [2]')).toBe(false);
  });

  it('returns true when fewer than half sentences have citations', () => {
    // 3 sentences, 1 has citation → 1/3 < 0.5
    expect(lowCoverage('One. Two. Three. [1]')).toBe(true);
  });

  it('returns false when exactly half have citations', () => {
    // 2 sentences, 1 has citation → 1/2 = 0.5, NOT less than half
    expect(lowCoverage('First. [1] Second.')).toBe(false);
  });

  it('returns false for a single sentence with citation', () => {
    expect(lowCoverage('Answer here. [1]')).toBe(false);
  });

  it('returns false for empty text', () => {
    expect(lowCoverage('')).toBe(false);
  });

  it('returns false when citation at paragraph end covers all sentences', () => {
    // 2 sentences in one paragraph, citation at end of paragraph — both covered
    const text = 'First sentence. Second sentence. [1]';
    expect(lowCoverage(text)).toBe(false);
  });

  it('returns true when only one of three paragraphs has a citation', () => {
    const text = 'First para with no citation.\n\nSecond para with no citation.\n\nThird para. [1]';
    // First para: 1 sentence, 0 cited; second: 1 sentence, 0 cited; third: 1 sentence, 1 cited
    // 1/3 < 0.5 → true
    expect(lowCoverage(text)).toBe(true);
  });
});

describe('stripMetaOpeners', () => {
  it('strips "The question asks for..."', () => {
    const result = stripMetaOpeners('The question asks for an explanation of closures. They capture outer scope. [1]');
    expect(result).not.toMatch(/^The question asks/i);
    expect(result).toContain('They capture outer scope');
  });

  it('strips "Based on the notes..."', () => {
    const result = stripMetaOpeners('Based on the notes, closures capture outer scope. [1]');
    expect(result).not.toMatch(/^Based on/i);
    expect(result).toContain('closures capture outer scope');
  });

  it('strips "According to the provided notes..."', () => {
    const result = stripMetaOpeners('According to the provided notes, the event loop has phases. [2]');
    expect(result).not.toMatch(/^According to/i);
  });

  it('leaves a normal answer alone', () => {
    const original = 'Closures capture lexical scope at definition time. [1]';
    expect(stripMetaOpeners(original)).toBe(original);
  });

  it('returns original text if stripping would empty the result', () => {
    const original = 'Based on the notes';
    expect(stripMetaOpeners(original)).toBeTruthy();
  });
});
