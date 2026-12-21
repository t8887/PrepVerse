import { buildMissionPath } from '../mission';

type Edge = { from_path: string; to_path: string };

describe('buildMissionPath', () => {
  it('returns just the target when it has no prerequisites', () => {
    const edges: Edge[] = [];
    const titles = new Map([['01-JS/target.md', 'Target']]);

    const steps = buildMissionPath('01-JS/target.md', edges, titles);
    expect(steps).not.toBeNull();
    expect(steps).toHaveLength(1);
    expect(steps![0]!.path).toBe('01-JS/target.md');
  });

  it('returns [prereq, target] for a single direct prerequisite', () => {
    // target depends on prereq
    const edges: Edge[] = [{ from_path: '01-JS/target.md', to_path: '01-JS/prereq.md' }];
    const titles = new Map([
      ['01-JS/target.md', 'Target'],
      ['01-JS/prereq.md', 'Prereq'],
    ]);

    const steps = buildMissionPath('01-JS/target.md', edges, titles);
    expect(steps).not.toBeNull();
    expect(steps!.map((s) => s.path)).toEqual(['01-JS/prereq.md', '01-JS/target.md']);
  });

  it('places the target last in a multi-level chain', () => {
    // target depends on B, B depends on A
    const edges: Edge[] = [
      { from_path: '01-JS/target.md', to_path: '01-JS/b.md' },
      { from_path: '01-JS/b.md', to_path: '01-JS/a.md' },
    ];
    const titles = new Map([
      ['01-JS/target.md', 'Target'],
      ['01-JS/b.md', 'B'],
      ['01-JS/a.md', 'A'],
    ]);

    const steps = buildMissionPath('01-JS/target.md', edges, titles);
    expect(steps).not.toBeNull();
    const paths = steps!.map((s) => s.path);
    expect(paths[paths.length - 1]).toBe('01-JS/target.md');
    expect(paths.indexOf('01-JS/a.md')).toBeLessThan(paths.indexOf('01-JS/b.md'));
    expect(paths.indexOf('01-JS/b.md')).toBeLessThan(paths.indexOf('01-JS/target.md'));
  });

  it('returns null when the prereq graph contains a cycle', () => {
    // A → B → A (cycle)
    const edges: Edge[] = [
      { from_path: '01-JS/target.md', to_path: '01-JS/a.md' },
      { from_path: '01-JS/a.md', to_path: '01-JS/b.md' },
      { from_path: '01-JS/b.md', to_path: '01-JS/a.md' },
    ];
    const titles = new Map<string, string>();

    expect(buildMissionPath('01-JS/target.md', edges, titles)).toBeNull();
  });

  it('ignores edges not reachable from the target', () => {
    // target depends on prereq; unrelated has its own edge irrelevant to target
    const edges: Edge[] = [
      { from_path: '01-JS/target.md', to_path: '01-JS/prereq.md' },
      { from_path: '02-TS/unrelated.md', to_path: '02-TS/other.md' },
    ];
    const titles = new Map([
      ['01-JS/target.md', 'Target'],
      ['01-JS/prereq.md', 'Prereq'],
    ]);

    const steps = buildMissionPath('01-JS/target.md', edges, titles);
    expect(steps).not.toBeNull();
    expect(steps!.every((s) => !s.path.startsWith('02-TS/'))).toBe(true);
  });

  it('uses the title from titleMap for each step', () => {
    const edges: Edge[] = [{ from_path: '01-JS/target.md', to_path: '01-JS/prereq.md' }];
    const titles = new Map([
      ['01-JS/target.md', 'My Target'],
      ['01-JS/prereq.md', 'My Prereq'],
    ]);

    const steps = buildMissionPath('01-JS/target.md', edges, titles)!;
    expect(steps.find((s) => s.path === '01-JS/prereq.md')?.title).toBe('My Prereq');
    expect(steps.find((s) => s.path === '01-JS/target.md')?.title).toBe('My Target');
  });

  it('falls back to path stem when title is missing from titleMap', () => {
    const edges: Edge[] = [];
    const titles = new Map<string, string>(); // empty

    const steps = buildMissionPath('01-JS/my-note.md', edges, titles)!;
    expect(steps[0]!.title).toBe('my-note');
  });
});
