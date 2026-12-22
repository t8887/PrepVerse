/**
 * T11 architecture gate — Heatmap IST date keys.
 * B24: Heatmap generated day keys as UTC dates (toISOString().slice(0,10))
 *      but activityRepo.heatmap keys its data by IST date (toISTDate).
 *      Mismatch: today's cell is empty during the midnight-IST to 5:30-AM-IST window.
 * B25: dowOffset was computed but never used — caused a lint warning.
 */
import fs from 'fs';
import path from 'path';

const src = fs.readFileSync(
  path.resolve(__dirname, '../../src/ui/Heatmap.tsx'),
  'utf8',
);

describe('T11 — Heatmap IST date keys', () => {
  it('B24: applies IST offset before slicing ISO string for day keys', () => {
    // The fix shifts the timestamp by +19800000 ms (UTC+5:30) before slicing,
    // so the date string matches the IST keys used by activityRepo.heatmap.
    // A bare d.toISOString() (without IST shift) is not acceptable.
    expect(src).toMatch('+ 19800000');
  });

  it('B24: uses IST offset (+19800000 ms) for day key generation', () => {
    expect(src).toMatch('19800000');
  });

  it('B25: dowOffset unused variable is removed', () => {
    expect(src).not.toMatch('dowOffset');
  });
});
