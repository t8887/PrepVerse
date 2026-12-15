import { Directory, File, Paths } from 'expo-file-system';
import { manifestBytes, type ContentStore } from './incrementalSync';
import { parseManifest } from './manifest';
import { MANIFEST_FILE } from './syncService';

function contentDir(): Directory {
  return new Directory(Paths.document, 'content');
}

function noteFile(relPath: string): File {
  return new File(contentDir(), ...relPath.split('/').filter(Boolean));
}

/** `ContentStore` over `document/content` for incremental sync. */
export function createDeviceContentStore(): ContentStore {
  return {
    async readManifest() {
      const f = new File(contentDir(), MANIFEST_FILE);
      if (!f.exists) return null;
      try {
        return parseManifest(JSON.parse(await f.text()));
      } catch {
        return null;
      }
    },

    async writeFile(path, bytes) {
      const f = noteFile(path);
      f.create({ intermediates: true, overwrite: true });
      await f.write(bytes);
    },

    async removeFile(path) {
      const f = noteFile(path);
      if (f.exists) f.delete();
    },

    async writeManifest(manifest) {
      const f = new File(contentDir(), MANIFEST_FILE);
      f.create({ intermediates: true, overwrite: true });
      await f.write(manifestBytes(manifest));
    },
  };
}
