import fs from 'fs';
import path from 'path';
import { CONTENT } from '../src/config/content';
import { parseFile } from '../src/content/parseFile';
import { buildReport, countQLikeLines } from '../src/content/report';
import type { ParsedFile, QPattern } from '../src/content/types';

// SPEC §3.4 counts at commit 7b0b69e.
const EXPECTED: Record<QPattern, number> = { QH: 448, QD: 159, LN: 67, QB: 366, HQ: 18 };
const EXPECTED_TOTAL = 1058;

function listMarkdown(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'node_modules') continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.md$/i.test(e.name)) out.push(path.relative(root, full).split(path.sep).join('/'));
    }
  };
  walk(root);
  return out
    .filter(
      (p) => CONTENT.include.some((re) => re.test(p)) && !CONTENT.exclude.some((re) => re.test(p)),
    )
    .sort();
}

function pct(actual: number, expected: number): string {
  const d = ((actual - expected) / expected) * 100;
  return `${d >= 0 ? '+' : ''}${d.toFixed(1)}%`;
}

function main(): void {
  const root = process.argv[2];
  if (!root || !fs.existsSync(root)) {
    console.error('usage: npm run parse:repo -- <path-to-a-local-interview-practice-clone>');
    process.exit(2);
  }
  const paths = listMarkdown(path.resolve(root));
  const known = new Set(paths);
  const parsed: ParsedFile[] = [];
  const qLike: Record<string, number> = {};
  const timings: { path: string; ms: number; words: number }[] = [];
  let crashes = 0;

  const t0 = Date.now();
  for (const p of paths) {
    const text = fs.readFileSync(path.join(root, p), 'utf8');
    const s = performance.now();
    try {
      const f = parseFile(p, text, { knownPaths: known });
      timings.push({ path: p, ms: performance.now() - s, words: f.wordCount });
      parsed.push(f);
      qLike[p] = countQLikeLines(text);
    } catch (e) {
      crashes++;
      console.error(`CRASH ${p}: ${(e as Error).message}`);
    }
  }
  const total = Date.now() - t0;
  const report = buildReport(parsed, qLike);
  const t = report.totals;

  console.log(`\nParsed ${t.files}/${paths.length} files in ${total} ms (${crashes} crashes)`);
  console.log(`Words: ${parsed.reduce((n, f) => n + f.wordCount, 0).toLocaleString()}`);
  console.log(
    `Chunks: ${t.chunks}   Sections: ${parsed.reduce((n, f) => n + f.sections.length, 0)}`,
  );
  console.log('\nQuestions by pattern (actual vs SPEC §3.4):');
  // QH and HQ are compared together: the spec's strict QH regex sends 'Q1b:' headings to HQ.
  let allWithin = true;
  const groups: [string, QPattern[]][] = [
    ['QH+HQ', ['QH', 'HQ']],
    ['QD', ['QD']],
    ['LN', ['LN']],
    ['QB', ['QB']],
  ];
  for (const [label, keys] of groups) {
    const actual = keys.reduce((n, k) => n + t.byPattern[k], 0);
    const expected = keys.reduce((n, k) => n + EXPECTED[k], 0);
    const within = Math.abs((actual - expected) / expected) <= 0.05;
    allWithin &&= within;
    console.log(
      `  ${label.padEnd(5)} ${String(actual).padStart(5)}  expected ${String(expected).padStart(4)}  ${pct(actual, expected).padStart(7)}  ${within ? 'ok' : 'OUTSIDE ±5%'}`,
    );
  }
  console.log(
    `  (QH ${t.byPattern.QH}, HQ ${t.byPattern.HQ}; the spec's counts are fence-blind, this parser skips fenced lines)`,
  );
  const totalWithin = Math.abs((t.cards - EXPECTED_TOTAL) / EXPECTED_TOTAL) <= 0.05;
  console.log(
    `  all ${String(t.cards).padStart(5)}  expected ${EXPECTED_TOTAL}  ${pct(t.cards, EXPECTED_TOTAL).padStart(7)}  ${totalWithin ? 'ok' : 'OUTSIDE ±5%'}`,
  );
  const answered = t.cards - t.withoutAnswer;
  const answeredPct = t.cards ? (answered / t.cards) * 100 : 0;
  console.log(
    `\nBlocks with an answer: ${answered}/${t.cards} = ${answeredPct.toFixed(1)}% (target ≥ 98%)  ${answeredPct >= 98 ? 'ok' : 'BELOW TARGET'}`,
  );
  console.log(`Warnings: ${t.warnings}  ${JSON.stringify(t.warningsByCode)}`);
  for (const f of parsed)
    for (const w of f.warnings) console.log(`  ${f.path}:${w.line}  ${w.code}  ${w.detail}`);
  console.log(
    `Files with Q-like lines but no cards: ${report.qLikeButNoCards.length}${report.qLikeButNoCards.length ? '\n  ' + report.qLikeButNoCards.join('\n  ') : ''}`,
  );

  const slow = [...timings].sort((a, b) => b.ms - a.ms).slice(0, 3);
  console.log('\nSlowest files (parse only):');
  for (const s of slow)
    console.log(
      `  ${s.ms.toFixed(0).padStart(5)} ms  ${s.words.toLocaleString().padStart(8)} words  ${s.path}`,
    );

  const empty = report.perFile
    .filter((f) => f.withoutAnswer > 0)
    .sort((a, b) => b.withoutAnswer - a.withoutAnswer)
    .slice(0, 8);
  if (empty.length) {
    console.log('\nFiles with the most answer-less cards:');
    for (const f of empty)
      console.log(
        `  ${String(f.withoutAnswer).padStart(3)} / ${String(f.cards).padStart(3)}  ${f.path}`,
      );
  }

  fs.writeFileSync('parse-report.json', JSON.stringify(report, null, 2));
  console.log('\nWrote parse-report.json (git-ignored; paths and counts only, no note text)');
  const ok = crashes === 0 && allWithin && totalWithin && answeredPct >= 98;
  console.log(ok ? '\nGATE 0 PARSER CHECKS: PASS' : '\nGATE 0 PARSER CHECKS: NOT YET');
  process.exit(crashes > 0 ? 1 : 0);
}

main();
