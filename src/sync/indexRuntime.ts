import { Directory, File, Paths } from 'expo-file-system';
import type { Db } from '../db/Db';
import {
  indexFiles,
  type ContentSource,
  type IndexInput,
  type IndexProgress,
  type IndexSummary,
} from './indexer';
import { parseManifest } from './manifest';
import { createDeviceRenderPort } from './renderRuntime';
import { MANIFEST_FILE } from './syncService';

function contentDir(): Directory {
  return new Directory(Paths.document, 'content');
}

/** Reads notes from `document/content` on the device. */
export function createDeviceContentSource(): ContentSource {
  return {
    read: (path) => new File(contentDir(), ...path.split('/').filter(Boolean)).text(),
  };
}

/** The commit and blob SHAs the last sync wrote, or null when nothing was synced. */
export async function readManifest(): Promise<{ commit: string; files: IndexInput[] } | null> {
  const f = new File(contentDir(), MANIFEST_FILE);
  if (!f.exists) return null;
  let manifest;
  try {
    manifest = parseManifest(JSON.parse(await f.text()));
  } catch {
    return null;
  }
  if (!manifest) return null;
  const files = Object.entries(manifest.files).map(([path, blobSha]) => ({ path, blobSha }));
  return { commit: manifest.commit, files };
}

/**
 * Indexes the synced notes into the database. Pass `force` for Settings › About › Re-index
 * (e.g. after changing `CONTENT.privateFolders` or the parser).
 */
export async function indexFromDevice(
  db: Db,
  onProgress?: (p: IndexProgress) => void,
  force = false,
): Promise<IndexSummary | null> {
  const manifest = await readManifest();
  if (!manifest) return null;
  return indexFiles(db, createDeviceContentSource(), manifest.files, {
    commit: manifest.commit,
    force,
    render: createDeviceRenderPort(),
    ...(onProgress ? { onProgress } : {}),
  });
}
