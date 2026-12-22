/**
 * Architecture gate tests for FIX-03-T08:
 * B21: Review screen passed UTC date as `today` to buildQueue/countToday.
 *      buildQueue's QueueOptions.today is documented as 'Local date in
 *      Asia/Kolkata'. Fix: use toISTDate(now) so the new-card-per-day
 *      limit and queue priority tier both reset at IST midnight.
 */

import * as fs from 'fs';
import * as path from 'path';

const src = fs.readFileSync(path.join(__dirname, '../(tabs)/review.tsx'), 'utf8');

test('B21: review uses toISTDate for today, not UTC slice', () => {
  expect(src).toContain('toISTDate(now)');
  expect(src).not.toMatch(/today\s*=\s*now\.toISOString\(\)\.slice/);
});

test('B21: toISTDate is imported in review.tsx', () => {
  expect(src).toMatch(/import.*toISTDate.*from/);
});
