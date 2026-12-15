import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import { openExpoDb } from '../db/expoDb';
import { migrate } from '../db/migrate';
import { filesRepo } from '../db/repositories';
import { WEB_ASSETS_VERSION } from '../reader/webAssets';
import { recoverInterruptedSwap } from '../sync/contentFsRuntime';
import { createDeviceContentSource } from '../sync/indexRuntime';
import { createDeviceRenderPort } from '../sync/renderRuntime';
import { createDeviceSyncDeps } from '../sync/syncRuntime';
import { fontAssets } from '../theme/fonts';
import type { AppRuntime } from './runtime.types';

const SCRIPTS = [
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  { name: 'bridge.js', module: require('../../assets/web/bridge.webjs') as number },
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  { name: 'mermaid.min.js', module: require('../../assets/web/mermaid.min.webjs') as number },
];

let ensured: Promise<void> | null = null;

async function copyAssets(): Promise<void> {
  const web = new Directory(Paths.document, 'web');
  const marker = new File(web, '.version');
  if (marker.exists && (await marker.text()) === WEB_ASSETS_VERSION) return;
  const fonts = new Directory(web, 'fonts');
  if (!fonts.exists) fonts.create({ intermediates: true });
  const copies = [
    ...SCRIPTS.map((s) => ({ module: s.module, dest: new File(web, s.name) })),
    ...Object.entries(fontAssets).map(([family, module]) => ({
      module: module as number,
      dest: new File(fonts, `${family}.ttf`),
    })),
  ];
  for (const c of copies) {
    const asset = Asset.fromModule(c.module);
    await asset.downloadAsync();
    if (!asset.localUri) throw new Error('A bundled web asset could not be read');
    if (c.dest.exists) c.dest.delete();
    await new File(asset.localUri).copy(c.dest);
  }
  marker.create({ overwrite: true });
  await marker.write(WEB_ASSETS_VERSION);
}

/** The Android runtime: expo-sqlite, expo-file-system and bundled assets. */
export const runtime: AppRuntime = {
  available: true,

  async openDb() {
    recoverInterruptedSwap();
    const db = await openExpoDb();
    await migrate(db);
    return db;
  },

  createSyncDeps: (db) => createDeviceSyncDeps(db),

  ensureWebAssets() {
    ensured ??= copyAssets().catch((e: unknown) => {
      ensured = null;
      throw e;
    });
    return ensured;
  },

  renderFileUri(renderPath) {
    const f = new File(Paths.document, ...renderPath.split('/').filter(Boolean));
    return f.exists ? f.uri : null;
  },

  async rerenderNote(db, path) {
    const row = await filesRepo.get(db, path);
    if (!row) throw new Error('Note is not indexed');
    const text = await createDeviceContentSource().read(path);
    const known = new Set((await filesRepo.list(db)).map((r) => r.path));
    const renderPath = await createDeviceRenderPort().render({
      path,
      text,
      blobSha: row.blob_sha,
      knownPaths: known,
    });
    await filesRepo.setRenderPath(db, path, renderPath);
  },
};
