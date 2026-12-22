// Architecture gate tests for FIX-03 T03 Ask keyboard improvements.
// These tests read source files directly to confirm structural requirements
// that cannot be verified by unit-testing React components.
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.join(__dirname, '..', '..');

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf-8');
}

describe('FIX-03 T03: Ask screen keyboard improvements', () => {
  describe('app/_layout.tsx', () => {
    it('imports KeyboardProvider from react-native-keyboard-controller', () => {
      const src = readSrc('app/_layout.tsx');
      expect(src).toMatch(/import.*KeyboardProvider.*from 'react-native-keyboard-controller'/);
    });

    it('renders <KeyboardProvider> in the component tree', () => {
      const src = readSrc('app/_layout.tsx');
      expect(src).toMatch(/<KeyboardProvider/);
    });
  });

  describe('app/(tabs)/ask.tsx', () => {
    it('imports KeyboardAvoidingView from react-native-keyboard-controller', () => {
      const src = readSrc('app/(tabs)/ask.tsx');
      expect(src).toMatch(/import.*KeyboardAvoidingView.*from 'react-native-keyboard-controller'/);
    });

    it('wraps Ask segment content in KeyboardAvoidingView', () => {
      const src = readSrc('app/(tabs)/ask.tsx');
      expect(src).toMatch(/<KeyboardAvoidingView/);
    });

    it('uses onContentSizeChange on the FlatList for streaming auto-scroll', () => {
      const src = readSrc('app/(tabs)/ask.tsx');
      expect(src).toMatch(/onContentSizeChange/);
    });

    it('no longer imports KeyboardAvoidingView from react-native core', () => {
      const src = readSrc('app/(tabs)/ask.tsx');
      // Should not use the core RN KAV (we replaced it with the kc one)
      const rnImportMatch = src.match(/from 'react-native'[^;]*/g) ?? [];
      for (const m of rnImportMatch) {
        expect(m).not.toMatch(/KeyboardAvoidingView/);
      }
    });
  });

  describe('app.json', () => {
    it('lists react-native-keyboard-controller as a plugin', () => {
      const src = readSrc('app.json');
      expect(src).toMatch(/react-native-keyboard-controller/);
    });
  });
});
