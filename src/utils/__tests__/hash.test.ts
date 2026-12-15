import { createHash } from 'crypto';
import { sha1Hex } from '../hash';

describe('sha1Hex', () => {
  it('matches known vectors', () => {
    expect(sha1Hex('')).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709');
    expect(sha1Hex('abc')).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
    expect(sha1Hex('The quick brown fox jumps over the lazy dog')).toBe(
      '2fd4e1c67a2d28fced849ee1bb76e7391b93eb12',
    );
  });

  it('handles multi-block and non-ASCII input like Node crypto', () => {
    const inputs = [
      'a'.repeat(1000),
      'héllo → wörld 🔴',
      'x'.repeat(55),
      'x'.repeat(56),
      'x'.repeat(64),
    ];
    for (const s of inputs) {
      expect(sha1Hex(s)).toBe(createHash('sha1').update(s, 'utf8').digest('hex'));
    }
  });
});
