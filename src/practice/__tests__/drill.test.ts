import { scoreDrill } from '../drill';
import type { KeyPoint } from '../keypoints';

function kp(text: string, keywords: string[]): KeyPoint {
  return { text, kind: 'bold', keywords };
}

describe('scoreDrill', () => {
  it('returns score 100 and empty missed when no key points', async () => {
    const result = await scoreDrill('some transcript', []);
    expect(result.score).toBe(100);
    expect(result.missed).toHaveLength(0);
    expect(result.covered).toHaveLength(0);
  });

  it('marks point covered when majority keywords appear in transcript', async () => {
    const transcript = 'the event loop handles callbacks and async code';
    const point = kp('event loop', ['event', 'loop', 'handles']);
    const result = await scoreDrill(transcript, [point]);
    expect(result.covered).toHaveLength(1);
    expect(result.missed).toHaveLength(0);
    expect(result.score).toBe(100);
  });

  it('marks point missed when keywords absent', async () => {
    const transcript = 'closures are functions retaining scope';
    const point = kp('prototype chain', ['prototype', 'chain', 'inheritance']);
    const result = await scoreDrill(transcript, [point]);
    expect(result.missed).toHaveLength(1);
    expect(result.covered).toHaveLength(0);
    expect(result.score).toBe(0);
  });

  it('score is fraction of covered points (rounded)', async () => {
    const transcript = 'closures retain scope via lexical environment';
    const points: KeyPoint[] = [
      kp('closures', ['closures', 'retain', 'scope']),
      kp('prototype', ['prototype', 'chain', 'inherit']),
    ];
    const result = await scoreDrill(transcript, points);
    expect(result.score).toBe(50);
    expect(result.covered).toHaveLength(1);
    expect(result.missed).toHaveLength(1);
  });

  it('uses embedding similarity when embedder provided and keywords miss', async () => {
    // Mock embedder: returns a vector that is similar when text is similar
    const mockEmbed = jest.fn().mockImplementation(async (text: string) => {
      // Return a simple 2-d vector based on first word hash
      const f = text.includes('closure') ? new Float32Array([1, 0]) : new Float32Array([0, 1]);
      return f;
    });
    const embedder = { embed: mockEmbed };

    const transcript = 'closure retains the outer scope after execution';
    // point keywords don't appear literally, but embeddings are similar
    const point = kp('closures capture lexical scope', ['capture', 'lexical']);
    const result = await scoreDrill(transcript, [point], embedder);
    // Cosine between [1,0] and [1,0] = 1.0 (>= 0.6), so covered
    expect(result.covered).toHaveLength(1);
  });

  it('case-insensitive keyword matching', async () => {
    const transcript = 'The Event Loop is key to JavaScript';
    const point = kp('event loop', ['event', 'loop']);
    const result = await scoreDrill(transcript, [point]);
    expect(result.covered).toHaveLength(1);
  });

  it('requires at least 50% keyword hit rate', async () => {
    const transcript = 'closures retain scope';
    // 1 of 3 keywords = 33% → missed
    const point = kp('closures capture lexical scope', ['closures', 'lexical', 'capture']);
    const result = await scoreDrill(transcript, [point]);
    expect(result.missed).toHaveLength(1);
  });

  it('2 of 4 keywords = 50% → covered', async () => {
    const transcript = 'closures retain scope via function';
    const point = kp('closures capture lexical scope', ['closures', 'retain', 'lexical', 'capture']);
    const result = await scoreDrill(transcript, [point]);
    expect(result.covered).toHaveLength(1);
  });
});
