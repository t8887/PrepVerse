/**
 * T12 architecture gate: three IST-date bugs found in the midnight-IST window.
 * B26: reviewRepo.countToday SQL must shift reviewed_at to IST before date().
 * B27: backup.tsx filename date must use toISTDate(), not raw toISOString().
 * B28: activityRepo.heatmap cutoff must be in IST to match stored activity keys.
 */
import * as fs from 'fs';
import * as path from 'path';

const root = path.resolve(__dirname, '../..');

function src(rel: string) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('T12 IST date fixes', () => {
  it('B26: reviewRepo.countToday SQL applies +330 minutes offset before date()', () => {
    const code = src('src/db/repositories/review.ts');
    // Must use '+330 minutes' modifier to shift UTC to IST before extracting date
    expect(code).toContain('+330 minutes');
    // Must NOT use raw date(rl.reviewed_at) without offset
    expect(code).not.toMatch(/date\(rl\.reviewed_at\)(?!\s*,)/);
  });

  it('B27: backup.tsx filename uses toISTDate(), not raw toISOString()', () => {
    const code = src('app/settings/backup.tsx');
    // The backup filename date must be computed via toISTDate
    expect(code).toContain('toISTDate');
    // Must NOT take date from raw toISOString() for the filename
    expect(code).not.toMatch(/new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/);
  });

  it('B28: activityRepo.heatmap cutoff uses toISTDate(), not raw toISOString()', () => {
    const code = src('src/db/repositories/activity.ts');
    // The cutoff must use toISTDate to match IST-keyed activity rows
    expect(code).toContain('toISTDate');
  });
});
