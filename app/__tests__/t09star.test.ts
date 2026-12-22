/**
 * Architecture gate tests for FIX-03-T09:
 * B22: STAR edit screen used native KeyboardAvoidingView from react-native.
 *      On Android New Architecture this mis-measures the keyboard height.
 *      Fix: import from react-native-keyboard-controller (same fix as T03/Ask).
 */

import * as fs from 'fs';
import * as path from 'path';

const src = fs.readFileSync(path.join(__dirname, '../star/[storyId].tsx'), 'utf8');

test('B22: STAR edit imports KeyboardAvoidingView from react-native-keyboard-controller', () => {
  expect(src).toMatch(/import.*KeyboardAvoidingView.*from 'react-native-keyboard-controller'/);
});

test('B22: STAR edit does not import KeyboardAvoidingView from react-native core', () => {
  const rnImportBlock = src.match(/from 'react-native'[^;]*/)?.[0] ?? src;
  expect(rnImportBlock).not.toContain('KeyboardAvoidingView');
});
