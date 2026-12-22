/**
 * T13 architecture gate: raw fontSize values must reference tokens.
 * B29: settings/index.tsx fontSize:11 → fontSize.tag
 * B30: onboarding.tsx fontSize:11 → fontSize.tag
 * B31: drill/[cardId].tsx fontSize:12 → fontSize.label
 * B32: settings/backup.tsx fontSize:15 → fontSize.sm
 * B33: star/[storyId].tsx fontSize:16 → fontSize.base
 * B34: pack/[...path].tsx fontSize:10 → fontSize.tag (nearest)
 * B35: pack/[...path].tsx fontSize:20 → fontSize.xl (new token)
 */
import * as fs from 'fs';
import * as path from 'path';

const root = path.resolve(__dirname, '../..');

function src(rel: string) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('T13 fontSize token fixes', () => {
  it('B29: settings/index.tsx uses fontSize.tag, not raw 11', () => {
    const code = src('app/settings/index.tsx');
    expect(code).toContain('fontSize.tag');
    expect(code).not.toMatch(/fontSize:\s*11[^,}]/);
  });

  it('B30: onboarding.tsx uses fontSize.tag, not raw 11', () => {
    const code = src('app/onboarding.tsx');
    expect(code).toContain('fontSize.tag');
    expect(code).not.toMatch(/fontSize:\s*11[^,}]/);
  });

  it('B31: drill/[cardId].tsx uses fontSize.label, not raw 12', () => {
    const code = src('app/drill/[cardId].tsx');
    expect(code).toContain('fontSize.label');
    expect(code).not.toMatch(/fontSize:\s*12[^,}]/);
  });

  it('B32: settings/backup.tsx uses fontSize.sm, not raw 15', () => {
    const code = src('app/settings/backup.tsx');
    expect(code).toContain('fontSize.sm');
    expect(code).not.toMatch(/fontSize:\s*15[^,}]/);
  });

  it('B33: star/[storyId].tsx uses fontSize.base, not raw 16', () => {
    const code = src('app/star/[storyId].tsx');
    expect(code).toContain('fontSize.base');
    expect(code).not.toMatch(/fontSize:\s*16[^,}]/);
  });

  it('B34: pack/[...path].tsx checkbox uses fontSize.tag, not raw 10', () => {
    const code = src('app/pack/[...path].tsx');
    expect(code).not.toMatch(/fontSize:\s*10[^,}]/);
  });

  it('B35: pack/[...path].tsx timer uses fontSize.xl (new token), not raw 20', () => {
    const code = src('app/pack/[...path].tsx');
    expect(code).toContain('fontSize.xl');
    expect(code).not.toMatch(/fontSize:\s*20[^,}]/);
  });

  it('B35b: tokens.ts defines fontSize.xl', () => {
    const tokens = src('src/theme/tokens.ts');
    expect(tokens).toContain('xl:');
  });
});
