import { Directory, File, Paths } from 'expo-file-system';
import type { ContentFs } from './syncService';

const CONTENT_DIR = 'content';
const TMP_DIR = 'content.tmp';
const OLD_DIR = 'content.old';

function dir(name: string): Directory {
  return new Directory(Paths.document, name);
}

function segments(relPath: string): string[] {
  return relPath.split('/').filter(Boolean);
}

/** Folder holding the synced notes (`document/content`). */
export function contentDirectory(): Directory {
  return dir(CONTENT_DIR);
}

/**
 * Finishes or undoes a swap that was interrupted by a crash or a kill: if `content/` is
 * missing but `content.old/` exists, the old notes are restored; leftover staging is removed.
 */
export function recoverInterruptedSwap(): void {
  const content = dir(CONTENT_DIR);
  const old = dir(OLD_DIR);
  const tmp = dir(TMP_DIR);
  if (!content.exists && old.exists) old.rename(CONTENT_DIR);
  if (old.exists) old.delete();
  if (tmp.exists) tmp.delete();
}

/** `ContentFs` backed by expo-file-system: stage in `content.tmp`, then rename into place. */
export function createDeviceContentFs(): ContentFs {
  const tarball = new File(Paths.cache, 'repo.tar.gz');
  return {
    tarballUri: tarball.uri,

    async readBytes(uri) {
      return new File(uri).bytes();
    },

    async removeTarball() {
      if (tarball.exists) tarball.delete();
    },

    async resetTmp() {
      const tmp = dir(TMP_DIR);
      if (tmp.exists) tmp.delete();
      tmp.create({ intermediates: true });
    },

    async writeTmp(relPath, bytes) {
      const file = new File(dir(TMP_DIR), ...segments(relPath));
      file.create({ intermediates: true, overwrite: true });
      await file.write(bytes);
    },

    async commitTmp() {
      const content = dir(CONTENT_DIR);
      const old = dir(OLD_DIR);
      const tmp = dir(TMP_DIR);
      if (old.exists) old.delete();
      if (content.exists) content.rename(OLD_DIR);
      tmp.rename(CONTENT_DIR);
      if (old.exists) old.delete();
    },

    async discardTmp() {
      const tmp = dir(TMP_DIR);
      if (tmp.exists) tmp.delete();
    },
  };
}
