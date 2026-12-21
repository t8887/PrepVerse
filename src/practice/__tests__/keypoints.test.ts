import { extractKeyPoints } from '../keypoints';

describe('extractKeyPoints', () => {
  it('extracts bold phrases from ** syntax', () => {
    const md = 'The **event loop** handles async via a **call stack**.';
    const kps = extractKeyPoints(md);
    const texts = kps.map(k => k.text);
    expect(texts).toContain('event loop');
    expect(texts).toContain('call stack');
  });

  it('extracts bold phrases from __ syntax', () => {
    const md = 'Use __hoisting__ in JavaScript.';
    const kps = extractKeyPoints(md);
    expect(kps.map(k => k.text)).toContain('hoisting');
  });

  it('extracts list-item lead phrases', () => {
    const md = `
- Prototype chain: objects inherit from prototypes
- Closure: a function retaining its lexical scope
* Arrow functions: no own this binding
1. Promises: represent async values
`.trim();
    const kps = extractKeyPoints(md);
    const texts = kps.map(k => k.text);
    expect(texts.some(t => t.startsWith('Prototype chain'))).toBe(true);
    expect(texts.some(t => t.startsWith('Closure'))).toBe(true);
    expect(texts.some(t => t.startsWith('Arrow functions'))).toBe(true);
    expect(texts.some(t => t.startsWith('Promises'))).toBe(true);
  });

  it('list-item lead phrase is cut at first delimiter', () => {
    const md = '- Closure: a function that retains its lexical scope even after the outer function returns';
    const kps = extractKeyPoints(md);
    const lead = kps.find(k => k.kind === 'list-lead');
    expect(lead).toBeDefined();
    expect(lead!.text).toBe('Closure');
  });

  it('extracts short-answer sentences', () => {
    const short = 'The event loop is single-threaded. It handles callbacks from a queue.';
    const kps = extractKeyPoints('', short);
    const kinds = kps.filter(k => k.kind === 'short-answer');
    expect(kinds.length).toBe(2);
    expect(kinds[0].text).toContain('event loop');
  });

  it('extracts keyword-flow items', () => {
    const md = 'Request → middleware → route handler → response';
    const kps = extractKeyPoints(md);
    const flow = kps.find(k => k.kind === 'keyword-flow');
    expect(flow).toBeDefined();
    expect(flow!.keywords).toContain('middleware');
  });

  it('deduplicates identical text', () => {
    const md = '**closure** is a **closure** concept';
    const kps = extractKeyPoints(md);
    const count = kps.filter(k => k.text === 'closure').length;
    expect(count).toBe(1);
  });

  it('assigns keywords from text words', () => {
    const md = '**prototype chain**';
    const kps = extractKeyPoints(md);
    const kp = kps[0];
    expect(kp.keywords).toContain('prototype');
    expect(kp.keywords).toContain('chain');
  });

  it('excludes stop words from keywords', () => {
    const md = '**the event loop is a thing**';
    const kps = extractKeyPoints(md);
    expect(kps[0].keywords).not.toContain('the');
    expect(kps[0].keywords).not.toContain('is');
    expect(kps[0].keywords).not.toContain('a');
  });

  it('returns empty array for empty input', () => {
    expect(extractKeyPoints('')).toEqual([]);
    expect(extractKeyPoints('', null)).toEqual([]);
  });
});
