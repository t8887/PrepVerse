import path from 'path';
import { scanForHex } from './lib/scanTokens';

const hits = scanForHex(path.resolve(__dirname, '..'));
if (hits.length > 0) {
  for (const h of hits) console.error(`${h.file}:${h.line}  ${h.match}  (hex outside tokens.ts)`);
  console.error(`check:tokens failed: ${hits.length} hex value(s) outside src/theme/tokens.ts`);
  process.exit(1);
}
console.log('check:tokens ok');
