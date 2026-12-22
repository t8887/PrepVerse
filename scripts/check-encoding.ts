/**
 * check:encoding — scan docs/ for known Windows-1252 mojibake sequences
 * that result from UTF-8 bytes being misread as Windows-1252 and re-saved.
 */
import fs from 'fs';
import path from 'path';

/** Known mojibake: each string is what appears in the file; fix is the correct UTF-8. */
const MOJIBAKE_PATTERNS: readonly string[] = [
  '\u00C2\u00A0',  // Â  (non-breaking space mojibake)
  '\u00C2\u00B7',  // Â· → ·
  '\u00C2\u00A7',  // Â§ → §
  '\u00C3\u2014',  // Ã— → × (not the same but keep as a catch-all for Ã sequences)
  '\u00E2\u20AC',  // â€ → start of 3-byte Windows-1252 mojibake (…, —, ›, etc.)
  '\u00F0\u009F',  // ð  → start of 4-byte emoji mojibake
];

const DOCS_EXT = /\.(md|txt|json)$/;

function walkDocs(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkDocs(full));
    else if (DOCS_EXT.test(entry.name)) out.push(full);
  }
  return out;
}

const root = path.resolve(__dirname, '..');
const docsDir = path.join(root, 'docs');
const files = walkDocs(docsDir);
const hits: { file: string; line: number; pattern: string }[] = [];

for (const full of files) {
  const rel = path.relative(root, full);
  const content = fs.readFileSync(full, 'utf8');
  content.split(/\r?\n/).forEach((text, i) => {
    for (const pattern of MOJIBAKE_PATTERNS) {
      if (text.includes(pattern)) {
        hits.push({ file: rel, line: i + 1, pattern: JSON.stringify(pattern) });
        break;
      }
    }
  });
}

if (hits.length > 0) {
  for (const h of hits) {
    console.error(`${h.file}:${h.line}  mojibake ${h.pattern}`);
  }
  console.error(`check:encoding failed: ${hits.length} mojibake occurrence(s) in docs/`);
  process.exit(1);
}
console.log('check:encoding ok');
