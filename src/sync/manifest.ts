/** What the last sync wrote next to the notes: the commit and every note's blob SHA. */
export interface Manifest {
  version: 1;
  commit: string;
  syncedAt: string;
  files: Record<string, string>;
}

/** Validates a parsed `.manifest.json`; returns null when it is not a version 1 manifest. */
export function parseManifest(raw: unknown): Manifest | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  if (m.version !== 1 || typeof m.commit !== 'string' || typeof m.syncedAt !== 'string')
    return null;
  if (typeof m.files !== 'object' || m.files === null || Array.isArray(m.files)) return null;
  const files: Record<string, string> = {};
  for (const [path, sha] of Object.entries(m.files as Record<string, unknown>)) {
    if (typeof sha === 'string') files[path] = sha;
  }
  return { version: 1, commit: m.commit, syncedAt: m.syncedAt, files };
}
