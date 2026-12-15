import fs from 'fs';
import path from 'path';
import { sha1Bytes } from '../../utils/hash';
import { WEB_ASSETS_VERSION } from '../webAssets';

describe('web assets', () => {
  it('version names the current bridge script (bump it when bridge.webjs changes)', () => {
    const bridge = fs.readFileSync(path.join(__dirname, '../../../assets/web/bridge.webjs'));
    const hash = sha1Bytes(new Uint8Array(bridge)).slice(0, 8);
    expect(WEB_ASSETS_VERSION).toBe(`bridge-${hash}_mermaid-12.4.1_fonts-1`);
  });

  it('ships every file the page template references', () => {
    const web = path.join(__dirname, '../../../assets');
    for (const f of [
      'web/bridge.webjs',
      'web/mermaid.min.webjs',
      'fonts/EBGaramond-SemiBold.ttf',
      'fonts/GeistMono-Regular.ttf',
    ]) {
      expect(fs.existsSync(path.join(web, f))).toBe(true);
    }
  });
});
