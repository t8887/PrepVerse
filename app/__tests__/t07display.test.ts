/**
 * Architecture gate tests for FIX-03-T07:
 * B19: Settings "Backup & import" label must not use HTML entity &amp;
 * B20: Library must derive privateCount from allFolders (all folders),
 *      not from the already-filtered display list.
 */

import * as fs from 'fs';
import * as path from 'path';

const settingsPath = path.join(__dirname, '../settings/index.tsx');
const libraryPath = path.join(__dirname, '../(tabs)/library.tsx');

const settings = fs.readFileSync(settingsPath, 'utf8');
const library = fs.readFileSync(libraryPath, 'utf8');

// B19 ─────────────────────────────────────────────────────────────────────────

test('B19: settings label uses plain & not &amp;', () => {
  expect(settings).toContain('label="Backup & import"');
  expect(settings).not.toContain('label="Backup &amp; import"');
});

// B20 ─────────────────────────────────────────────────────────────────────────

test('B20: library always fetches all folders (passes true to libraryRepo.folders)', () => {
  expect(library).toContain('libraryRepo.folders(db, true)');
  expect(library).not.toContain('libraryRepo.folders(db, showPrivate)');
});

test('B20: library filters folders client-side based on showPrivate', () => {
  expect(library).toMatch(/allFolders\.filter\(\(f\) => showPrivate/);
});

test('B20: library derives privateCount from allFolders, not from filtered list', () => {
  expect(library).toMatch(/privateCount = allFolders\.filter/);
  expect(library).not.toMatch(/privateCount = folders\.filter/);
});
