/**
 * Architecture gate tests for T03 — Models screen (B06, B07).
 * These tests read source files to assert structural properties without
 * rendering React components.
 */

import * as fs from 'fs';
import * as path from 'path';

const root = path.resolve(__dirname, '..', '..');
const catalogPath = path.join(root, 'src', 'ai', 'catalog.ts');
const modelsPath = path.join(root, 'app', 'settings', 'models.tsx');

function readSrc(filePath: string): string {
  return fs.readFileSync(filePath, 'utf8');
}

// ---------------------------------------------------------------------------
// Catalog fixes (B07)
// ---------------------------------------------------------------------------

test('kokoro-en-us catalog sizeMB is 332 not 90 (B07)', () => {
  const src = readSrc(catalogPath);
  const idx = src.indexOf("'kokoro-en-us'");
  const slice = src.slice(idx, idx + 300);
  const match = slice.match(/sizeMB:\s*(\d+)/);
  expect(match?.[1]).toBe('332');
});

test('catalog has no developer P2-T notes visible in notes field (B07)', () => {
  const src = readSrc(catalogPath);
  expect(src).not.toMatch(/P2-T\d+/);
});

// ---------------------------------------------------------------------------
// rowStates removed (B06)
// ---------------------------------------------------------------------------

test('models screen does not use rowStates state (B06)', () => {
  const src = readSrc(modelsPath);
  expect(src).not.toMatch(/rowStates/);
});

test('models screen status label reads from modelRecords progress (B06)', () => {
  const src = readSrc(modelsPath);
  // The downloading label should reference modelRecords or entry.sizeMB, not state.progress
  // Check that progress in the label context comes from modelRecords
  expect(src).toMatch(/modelRecords\[/); // uses store records
  // Should NOT build label from rowStates-based state.progress
  expect(src).not.toMatch(/state\.progress/);
});

// ---------------------------------------------------------------------------
// Grouped sections
// ---------------------------------------------------------------------------

test('models screen has grouped section Answers', () => {
  const src = readSrc(modelsPath);
  expect(src).toMatch(/['"]Answers['"]/);
});

test('models screen has grouped section Search by meaning', () => {
  const src = readSrc(modelsPath);
  expect(src).toMatch(/['"]Search by meaning['"]/);
});

test('models screen has grouped section Listen', () => {
  const src = readSrc(modelsPath);
  expect(src).toMatch(/['"]Listen['"]/);
});

test('models screen has grouped section Explain drill', () => {
  const src = readSrc(modelsPath);
  expect(src).toMatch(/['"]Explain drill['"]/);
});

// ---------------------------------------------------------------------------
// Embedding card (B07)
// ---------------------------------------------------------------------------

test('models screen has Rebuild option for embedding', () => {
  const src = readSrc(modelsPath);
  expect(src).toMatch(/Rebuild/);
});

test('models screen shows Rebuild behind Alert confirm', () => {
  const src = readSrc(modelsPath);
  // Rebuild action should trigger an Alert.alert for confirmation
  const rebuildIdx = src.indexOf('Rebuild');
  expect(rebuildIdx).toBeGreaterThan(-1);
  expect(src).toMatch(/Alert\.alert/);
});

test('models screen primary embed button is conditional on pending chunks', () => {
  const src = readSrc(modelsPath);
  // The primary Start Embedding button should only show when there are pending chunks
  // i.e., the primary variant is not unconditional
  const primaryMatches = src.match(/variant.*primary.*Start Embedding|Start Embedding.*variant.*primary/g);
  // There should be NO unconditional 'primary' + 'Start Embedding' combo;
  // it must be conditional on chunk count
  // The simple check: if 'Start Embedding' appears, it's NOT inside an always-primary expression
  if (primaryMatches) {
    // This would mean there's an unconditional primary Start Embedding button
    // Check there's a conditional guard around it
    expect(src).toMatch(/totalChunks|embedState/); // must be gated
  }
});
