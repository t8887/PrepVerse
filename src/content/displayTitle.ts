/** Converts a note path to a readable title, preferring the DB title when available. */
export function displayTitle(path: string, dbTitle?: string | null): string {
  if (dbTitle) return dbTitle;
  const last = path.split('/').at(-1) ?? path;
  return last.replace(/\.md$/, '').replace(/-/g, ' ');
}
