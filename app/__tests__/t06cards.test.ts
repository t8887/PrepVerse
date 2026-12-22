/**
 * Architecture gate tests for FIX-04-T06: inline markdown answers + pointer detection.
 * These read source files and assert structural patterns; no RN runtime needed.
 */
import * as fs from 'fs';
import * as path from 'path';

const root = path.resolve(__dirname, '../..');

function src(rel: string) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('T06 inlineMarkdown pure module', () => {
  it('exists as a .ts file (no RN imports)', () => {
    const code = src('src/render/inlineMarkdown.ts');
    expect(code).toBeTruthy();
  });

  it('exports parseInlineParts, parseMarkdown, isPointerAnswer', () => {
    const code = src('src/render/inlineMarkdown.ts');
    expect(code).toMatch(/export function parseInlineParts/);
    expect(code).toMatch(/export function parseMarkdown/);
    expect(code).toMatch(/export function isPointerAnswer/);
  });

  it('imports nothing from react-native', () => {
    const code = src('src/render/inlineMarkdown.ts');
    expect(code).not.toMatch(/from ['"]react-native/);
    expect(code).not.toMatch(/require\(['"]react-native/);
  });

  it('exports InlinePart and Block types', () => {
    const code = src('src/render/inlineMarkdown.ts');
    expect(code).toMatch(/export (type |interface )?InlinePart/);
    expect(code).toMatch(/export (type |interface )?Block/);
  });
});

describe('T06 InlineMarkdown component', () => {
  it('exists as a .tsx file', () => {
    const code = src('src/ui/InlineMarkdown.tsx');
    expect(code).toBeTruthy();
  });

  it('exports InlineMarkdown component', () => {
    const code = src('src/ui/InlineMarkdown.tsx');
    expect(code).toMatch(/export function InlineMarkdown/);
  });

  it('is re-exported from src/ui/index.ts', () => {
    const code = src('src/ui/index.ts');
    expect(code).toMatch(/InlineMarkdown/);
  });
});

describe('T06 review screen integration', () => {
  it('imports isPointerAnswer in review.tsx', () => {
    const code = src('app/(tabs)/review.tsx');
    expect(code).toMatch(/isPointerAnswer/);
  });

  it('imports InlineMarkdown in review.tsx', () => {
    const code = src('app/(tabs)/review.tsx');
    expect(code).toMatch(/InlineMarkdown/);
  });

  it('renders InlineMarkdown for non-pointer answers', () => {
    const code = src('app/(tabs)/review.tsx');
    expect(code).toMatch(/<InlineMarkdown/);
  });

  it('shows pointer answer branch with Open section button', () => {
    const code = src('app/(tabs)/review.tsx');
    expect(code).toMatch(/Open section/);
  });
});

describe('T06 check:encoding script', () => {
  it('exists', () => {
    const code = src('scripts/check-encoding.ts');
    expect(code).toBeTruthy();
  });

  it('is registered in package.json', () => {
    const pkg = JSON.parse(src('package.json'));
    expect(pkg.scripts['check:encoding']).toBeTruthy();
  });

  it('no mojibake in DECISIONS.md', () => {
    const code = src('docs/DECISIONS.md');
    expect(code).not.toMatch(/Â·|â€º|â€¦|â€"|â†'|ðŸ"´/);
  });

  it('no mojibake in STATE.md', () => {
    const code = src('docs/STATE.md');
    expect(code).not.toMatch(/Â·|â€º|â€¦|â€"|â†'|ðŸ"´/);
  });
});
