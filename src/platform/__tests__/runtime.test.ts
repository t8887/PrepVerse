import { runtime } from '../runtime.fallback';

describe('fallback runtime (web preview)', () => {
  it('reports itself unavailable and fails loudly instead of touching native modules', async () => {
    expect(runtime.available).toBe(false);
    await expect(runtime.openDb()).rejects.toThrow('Android');
    await expect(runtime.ensureWebAssets()).rejects.toThrow('Android');
    expect(() => runtime.createSyncDeps({} as never)).toThrow('Android');
    expect(runtime.renderFileUri('render/x.html')).toBeNull();
  });
});
