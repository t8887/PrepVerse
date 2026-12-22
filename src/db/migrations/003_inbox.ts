/** Adds the inbox table for P4-T10 share-to-inbox. */
export const init003 = `
CREATE TABLE inbox (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  text       TEXT    NOT NULL,
  subject    TEXT    NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
`;
