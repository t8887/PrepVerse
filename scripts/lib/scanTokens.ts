import fs from 'fs';
import path from 'path';

/** One hex-colour occurrence found outside the token file. */
export interface HexHit {
  file: string;
  line: number;
  match: string;
}

const HEX = /#[0-9a-f]{3,8}\b/gi;
const SOURCE_EXT = /\.(ts|tsx|js|jsx)$/;
const SCAN_DIRS = ['app', 'src'];
const ALLOWED = path.join('src', 'theme', 'tokens.ts');

function walk(dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules') walk(full, out);
    } else if (SOURCE_EXT.test(entry.name)) {
      out.push(full);
    }
  }
}

/** Scans `app/` and `src/` under `root` for hex colours, ignoring `src/theme/tokens.ts`. */
export function scanForHex(root: string): HexHit[] {
  const files: string[] = [];
  for (const d of SCAN_DIRS) walk(path.join(root, d), files);
  const hits: HexHit[] = [];
  for (const full of files.sort()) {
    const rel = path.relative(root, full);
    if (rel === ALLOWED) continue;
    fs.readFileSync(full, 'utf8')
      .split(/\r?\n/)
      .forEach((text, i) => {
        for (const m of text.matchAll(HEX)) hits.push({ file: rel, line: i + 1, match: m[0] });
      });
  }
  return hits;
}
