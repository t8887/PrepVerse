import fs from 'fs';
import os from 'os';
import path from 'path';
import { scanForHex } from '../lib/scanTokens';

function makeTree(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tokens-'));
  for (const [rel, body] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
  }
  return root;
}

describe('scanForHex', () => {
  it('catches a planted hex outside tokens.ts', () => {
    const root = makeTree({ 'src/ui/Bad.tsx': "const c = '#ff00aa';\n" });
    const hits = scanForHex(root);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ file: path.join('src', 'ui', 'Bad.tsx'), line: 1 });
  });

  it('catches 3- and 8-digit hex in app/', () => {
    const root = makeTree({ 'app/x.tsx': "a('#fff');\nb('#11223344');\n" });
    expect(scanForHex(root).map((h) => h.line)).toEqual([1, 2]);
  });

  it('ignores src/theme/tokens.ts', () => {
    const root = makeTree({ 'src/theme/tokens.ts': "export const a = '#f4f2e6';\n" });
    expect(scanForHex(root)).toEqual([]);
  });

  it('passes clean files and skips non-source files', () => {
    const root = makeTree({
      'src/ui/Ok.tsx': "const c = theme.accent;\nconst rgba = 'rgba(0,0,0,0.3)';\n",
      'src/data.json': '{"c":"#ff00aa"}',
    });
    expect(scanForHex(root)).toEqual([]);
  });
});
