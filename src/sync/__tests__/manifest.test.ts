import { parseManifest } from '../manifest';

describe('parseManifest', () => {
  const good = {
    version: 1,
    commit: 'abc',
    syncedAt: '2026-12-15T10:00:00.000Z',
    files: { '03-NodeJS/a.md': 'sha1', 'README.md': 'sha2' },
  };

  it('accepts a version 1 manifest', () => {
    expect(parseManifest(good)).toEqual(good);
  });

  it('drops file entries whose sha is not a string', () => {
    const m = parseManifest({ ...good, files: { ...good.files, 'bad.md': 5 } });
    expect(m!.files).toEqual(good.files);
  });

  it.each([
    null,
    'text',
    [],
    { ...good, version: 2 },
    { ...good, commit: 5 },
    { ...good, files: null },
    { ...good, files: 'x' },
    { ...good, syncedAt: 5 },
  ])('rejects %j', (bad) => {
    expect(parseManifest(bad)).toBeNull();
  });
});
