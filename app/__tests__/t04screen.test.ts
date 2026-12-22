/**
 * Architecture gate tests for T04 — One screen frame (B08, B09, B10).
 * These tests read source files to assert structural properties without
 * rendering React components.
 */

import * as fs from 'fs';
import * as path from 'path';
import { globSync } from 'glob';

const root = path.resolve(__dirname, '..', '..');
const appDir = path.join(root, 'app');
const uiDir = path.join(root, 'src', 'ui');

function readSrc(filePath: string): string {
  return fs.readFileSync(filePath, 'utf8');
}

/** All .tsx files directly under app/ and its subdirectories (except __tests__ and dev). */
function appScreenFiles(): string[] {
  return globSync('**/*.tsx', { cwd: appDir, absolute: true })
    .filter(f => !f.includes('__tests__') && !f.includes('/dev/'));
}

// ---------------------------------------------------------------------------
// ScreenHeader component exists (B08)
// ---------------------------------------------------------------------------

test('ScreenHeader component exists in src/ui', () => {
  const p = path.join(uiDir, 'ScreenHeader.tsx');
  expect(fs.existsSync(p)).toBe(true);
});

test('src/ui/index.ts exports ScreenHeader', () => {
  const src = readSrc(path.join(uiDir, 'index.ts'));
  expect(src).toMatch(/ScreenHeader/);
});

// ---------------------------------------------------------------------------
// No screen renders its own text back link (B08)
// ---------------------------------------------------------------------------

test('no app screen file contains "← Back" text link (B08)', () => {
  const files = appScreenFiles();
  const withBackText: string[] = [];
  for (const f of files) {
    const src = readSrc(f);
    if (src.includes('← Back')) {
      withBackText.push(path.relative(root, f));
    }
  }
  expect(withBackText).toEqual([]);
});

test('no app screen file has a backBtn style key (B08)', () => {
  const files = appScreenFiles();
  const withBackBtn: string[] = [];
  for (const f of files) {
    const src = readSrc(f);
    if (src.match(/backBtn\s*:/)) {
      withBackBtn.push(path.relative(root, f));
    }
  }
  expect(withBackBtn).toEqual([]);
});

// ---------------------------------------------------------------------------
// Folder screen: display name and subtitle (B09)
// ---------------------------------------------------------------------------

test('folder screen accepts a domain param for display name (B09)', () => {
  const src = readSrc(path.join(appDir, 'folder', '[folder].tsx'));
  expect(src).toMatch(/domain/);
});

test('folder screen shows file and card counts in subtitle (B09)', () => {
  const src = readSrc(path.join(appDir, 'folder', '[folder].tsx'));
  // Should have something like "X files · Y cards"
  expect(src).toMatch(/file.*card|card.*file/i);
});

// ---------------------------------------------------------------------------
// Library loading skeleton — no empty-state flash (B10)
// ---------------------------------------------------------------------------

test('library screen has a loaded or loading state guard before showing empty state (B10)', () => {
  const src = readSrc(path.join(appDir, '(tabs)', 'library.tsx'));
  // The empty-state text should only appear when query is done
  // Check that there's a loading/loaded guard
  expect(src).toMatch(/loaded|isLoading|skeleton/i);
});
