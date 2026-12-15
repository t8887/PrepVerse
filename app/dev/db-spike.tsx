/**
 * P0-T05: Database spike — verifies sqlite_version, FTS5 porter, FTS5 trigram
 * and vec0 KNN all work on-device. Dev-only screen.
 */
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useDbState } from '../../src/db/DbProvider';
import type { Db } from '../../src/db/Db';
import { AppText } from '../../src/ui/AppText';
import { Button } from '../../src/ui/Button';
import { useTheme } from '../../src/theme/useTheme';
import { radius, space } from '../../src/theme/tokens';

/** Rowid used for temporary test rows — well outside the real id range. */
const TEST_ROWID = -999_999;

interface CheckResult {
  label: string;
  passed: boolean;
  detail: string;
}

interface SpikeResult {
  checks: CheckResult[];
  elapsedMs: number;
}

/** Builds a 384-dim JSON vector string (dim 0 = 1.0, rest = 0.0). */
function testVecJson(): string {
  const parts = new Array<string>(384).fill('0.0');
  parts[0] = '1.0';
  return '[' + parts.join(',') + ']';
}

async function runSpike(db: Db): Promise<SpikeResult> {
  const t0 = Date.now();
  const checks: CheckResult[] = [];

  // ── 1. sqlite_version ──────────────────────────────────────────────────────
  try {
    const row = await db.get<{ v: string }>('SELECT sqlite_version() AS v');
    const v = row?.v ?? '?';
    const parts = v.split('.').map(Number);
    const ge334 = parts[0] > 3 || (parts[0] === 3 && parts[1] >= 34);
    checks.push({
      label: 'sqlite_version()',
      passed: ge334,
      detail: v + (ge334 ? ' ≥ 3.34 ✓' : ' — need ≥ 3.34 for trigram'),
    });
  } catch (e) {
    checks.push({ label: 'sqlite_version()', passed: false, detail: String(e) });
  }

  // ── 2. FTS5 porter ─────────────────────────────────────────────────────────
  try {
    // Clean up any leftover from a previous run first
    try { await db.run('DELETE FROM chunks_fts WHERE rowid = ?', [TEST_ROWID]); } catch {}
    await db.run(
      "INSERT INTO chunks_fts(rowid, text, heading_path) VALUES (?, ?, ?)",
      [TEST_ROWID, 'running runners run porter stemming spike', 'spike-test'],
    );
    // Porter should stem "run", "running", "runners" to the same root
    const rows = await db.all<{ rowid: number }>(
      "SELECT rowid FROM chunks_fts WHERE chunks_fts MATCH 'run'",
    );
    const hit = rows.some((r) => r.rowid === TEST_ROWID);
    await db.run('DELETE FROM chunks_fts WHERE rowid = ?', [TEST_ROWID]);
    checks.push({
      label: 'FTS5 porter ("run" matches "running")',
      passed: hit,
      detail: hit ? `rowid ${TEST_ROWID} found` : 'no match — porter may be unavailable',
    });
  } catch (e) {
    try { await db.run('DELETE FROM chunks_fts WHERE rowid = ?', [TEST_ROWID]); } catch {}
    checks.push({ label: 'FTS5 porter', passed: false, detail: String(e) });
  }

  // ── 3. FTS5 trigram ────────────────────────────────────────────────────────
  try {
    try { await db.run('DELETE FROM chunks_tri WHERE rowid = ?', [TEST_ROWID]); } catch {}
    await db.run(
      'INSERT INTO chunks_tri(rowid, text) VALUES (?, ?)',
      [TEST_ROWID, 'PrepVerse trigram substring spike test'],
    );
    // Trigram matches substrings — "igram" is a 5-char substring of "trigram"
    const rows = await db.all<{ rowid: number }>(
      "SELECT rowid FROM chunks_tri WHERE chunks_tri MATCH 'igram'",
    );
    const hit = rows.some((r) => r.rowid === TEST_ROWID);
    await db.run('DELETE FROM chunks_tri WHERE rowid = ?', [TEST_ROWID]);
    checks.push({
      label: 'FTS5 trigram ("igram" in "trigram")',
      passed: hit,
      detail: hit ? `rowid ${TEST_ROWID} found` : 'no match — SQLite < 3.34 or trigram missing',
    });
  } catch (e) {
    try { await db.run('DELETE FROM chunks_tri WHERE rowid = ?', [TEST_ROWID]); } catch {}
    checks.push({ label: 'FTS5 trigram', passed: false, detail: String(e) });
  }

  // ── 4. vec0 KNN ───────────────────────────────────────────────────────────
  try {
    const vecJson = testVecJson();
    try { await db.run('DELETE FROM chunk_vec WHERE rowid = ?', [TEST_ROWID]); } catch {}
    await db.run(
      'INSERT INTO chunk_vec(rowid, embedding) VALUES (?, vec_f32(?))',
      [TEST_ROWID, vecJson],
    );
    // KNN query: nearest neighbour to itself should be distance 0
    const rows = await db.all<{ rowid: number; distance: number }>(
      'SELECT rowid, distance FROM chunk_vec WHERE embedding MATCH vec_f32(?) ORDER BY distance LIMIT 1',
      [vecJson],
    );
    const hit = rows.length > 0 && rows[0].rowid === TEST_ROWID;
    const dist = rows[0]?.distance ?? -1;
    await db.run('DELETE FROM chunk_vec WHERE rowid = ?', [TEST_ROWID]);
    checks.push({
      label: 'vec0 KNN (nearest = self)',
      passed: hit,
      detail: hit
        ? `rowid ${TEST_ROWID} at distance ${dist.toFixed(4)}`
        : 'self not returned — sqlite-vec may be missing',
    });
  } catch (e) {
    try { await db.run('DELETE FROM chunk_vec WHERE rowid = ?', [TEST_ROWID]); } catch {}
    checks.push({ label: 'vec0 KNN', passed: false, detail: String(e) });
  }

  return { checks, elapsedMs: Date.now() - t0 };
}

export default function DbSpikeScreen() {
  const { roles } = useTheme();
  const dbState = useDbState();
  const [result, setResult] = useState<SpikeResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async () => {
    if (dbState.status !== 'ready') { setError('DB not ready: ' + dbState.status); return; }
    setRunning(true);
    setError(null);
    try {
      const r = await runSpike(dbState.db);
      setResult(r);
    } catch (e) {
      setError(String(e));
    } finally {
      setRunning(false);
    }
  }, [dbState]);

  const allPassed = result?.checks.every((c) => c.passed) ?? false;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: roles.bg }}
      contentContainerStyle={styles.container}
    >
      <AppText variant="title" style={styles.heading}>DB Spike — P0-T05</AppText>
      <AppText tone="muted" style={styles.sub}>
        Verifies sqlite_version ≥ 3.34, FTS5 porter, FTS5 trigram and vec0 KNN on the F7.
      </AppText>

      <Button
        label={running ? 'Running…' : 'Run checks'}
        disabled={running || dbState.status !== 'ready'}
        onPress={() => { void run(); }}
      />

      {dbState.status !== 'ready' && (
        <AppText tone="muted" style={styles.status}>DB status: {dbState.status}</AppText>
      )}

      {error && <AppText tone="accent" style={styles.status}>{error}</AppText>}

      {result && (
        <>
          <View style={[styles.card, { backgroundColor: roles.surface, borderColor: roles.border }]}>
            <AppText variant="cardTitle">
              {allPassed ? '✓ All checks passed' : '✗ Some checks failed'}
            </AppText>
            <AppText tone="muted" variant="sm">{result.elapsedMs} ms total</AppText>
          </View>

          {result.checks.map((c) => (
            <View
              key={c.label}
              style={[styles.card, {
                backgroundColor: roles.surface,
                borderColor: c.passed ? roles.accent : roles.border,
              }]}
            >
              <AppText variant="cardTitle" tone={c.passed ? 'accent' : 'text'}>
                {c.passed ? '✓' : '✗'} {c.label}
              </AppText>
              <AppText tone="muted" variant="sm">{c.detail}</AppText>
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: space[4], gap: space[4] },
  heading: { marginBottom: space[1] },
  sub: { marginBottom: space[2] },
  status: { marginTop: space[1] },
  card: {
    padding: space[4],
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: space[2],
  },
});
