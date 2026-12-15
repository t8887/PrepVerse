import { parseFile } from '../parseFile';
import { buildReport, countQLikeLines } from '../report';

describe('report', () => {
  const a = parseFile('01-JavaScript/a.md', '### Q1: A\nans\n### Q2 — B\n\n**Q: C?**\nans');
  const b = parseFile('02-TypeScript/b.md', '# nothing here');
  const report = buildReport([a, b]);

  it('totals questions by pattern and cards without answers', () => {
    expect(report.totals.files).toBe(2);
    expect(report.totals.cards).toBe(3);
    expect(report.totals.byPattern).toMatchObject({ QH: 1, QD: 1, QB: 1, LN: 0, HQ: 0 });
    expect(report.totals.withoutAnswer).toBe(1);
    expect(report.totals.warnings).toBe(1);
  });

  it('lists files with Q-like lines but no cards', () => {
    expect(countQLikeLines('### Q1: A\n```\n### Q2: fenced\n```\n**Q3: B**')).toBe(2);
    const r = buildReport([b], { '02-TypeScript/b.md': 3 });
    expect(r.qLikeButNoCards).toEqual(['02-TypeScript/b.md']);
  });
});
