import {
  CATALOG,
  BENCH_NOTE,
  BENCH_QUESTION,
  getBenchmark,
  setBenchmark,
} from '../catalog';

describe('CATALOG entries', () => {
  test('no duplicate IDs', () => {
    const ids = CATALOG.map(e => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('every entry has required fields', () => {
    for (const e of CATALOG) {
      expect(typeof e.id).toBe('string');
      expect(e.id.length).toBeGreaterThan(0);
      expect(typeof e.label).toBe('string');
      expect(['embedder', 'generator', 'stt', 'tts']).toContain(e.kind);
      expect(['executorch', 'litertlm', 'mlkit']).toContain(e.runtime);
      expect(typeof e.sizeMB).toBe('number');
      expect(e.sizeMB).toBeGreaterThanOrEqual(0);
      expect(typeof e.license).toBe('string');
      expect(e.license.length).toBeGreaterThan(0);
    }
  });

  test('all executorch entries have source.executorch', () => {
    for (const e of CATALOG) {
      if (e.runtime === 'executorch') {
        expect(typeof e.source.executorch).toBe('string');
        expect((e.source.executorch ?? '').length).toBeGreaterThan(0);
      }
    }
  });

  test('exactly one default embedder', () => {
    const defaults = CATALOG.filter(e => e.kind === 'embedder' && e.isDefault);
    expect(defaults).toHaveLength(1);
    expect(defaults[0].id).toBe('minilm-l6');
  });

  test('exactly one default generator', () => {
    const defaults = CATALOG.filter(e => e.kind === 'generator' && e.isDefault);
    expect(defaults).toHaveLength(1);
    expect(defaults[0].id).toBe('qwen3-1.7b');
  });

  test('sizeMB values match spec', () => {
    const sizes: Record<string, number> = {
      'minilm-l6': 22,
      'qwen3-1.7b': 900,
      'qwen3-4b': 2000,
      'lfm2.5-1.2b': 650,
      'llama3.2-3b': 1800,
      'gemma4-e2b': 2583,
      'gemini-nano': 0,
    };
    for (const [id, mb] of Object.entries(sizes)) {
      const entry = CATALOG.find(e => e.id === id);
      expect(entry?.sizeMB).toBe(mb);
    }
  });

  test('known IDs are all present', () => {
    const known = ['minilm-l6', 'qwen3-1.7b', 'qwen3-4b', 'lfm2.5-1.2b', 'llama3.2-3b', 'gemma4-e2b', 'gemini-nano'];
    for (const id of known) {
      expect(CATALOG.find(e => e.id === id)).toBeDefined();
    }
  });
});

describe('BENCH_NOTE / BENCH_QUESTION', () => {
  test('BENCH_NOTE is at least 200 words', () => {
    const wordCount = BENCH_NOTE.trim().split(/\s+/).length;
    expect(wordCount).toBeGreaterThanOrEqual(200);
  });

  test('BENCH_QUESTION is a non-empty string', () => {
    expect(typeof BENCH_QUESTION).toBe('string');
    expect(BENCH_QUESTION.length).toBeGreaterThan(10);
  });
});

describe('getBenchmark / setBenchmark', () => {
  test('getBenchmark returns null for unknown id', () => {
    expect(getBenchmark('nonexistent-model')).toBeNull();
  });

  test('setBenchmark and getBenchmark round-trip', () => {
    const result = { loadMs: 2500, ttftMs: 150, tokPerSec: 42, timestamp: 1700000000000 };
    setBenchmark('test-model', result);
    expect(getBenchmark('test-model')).toEqual(result);
  });

  test('setBenchmark overwrites and round-trips again', () => {
    const r1 = { loadMs: 3000, ttftMs: 200, tokPerSec: 30, timestamp: 1700000001000 };
    setBenchmark('overwrite-model', r1);
    const r2 = { loadMs: 2800, ttftMs: 180, tokPerSec: 35, timestamp: 1700000002000 };
    setBenchmark('overwrite-model', r2);
    expect(getBenchmark('overwrite-model')).toEqual(r2);
  });
});
