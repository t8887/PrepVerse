/** Adds the recent_searches table for P1-T10 search history. */
export const init002 = `
CREATE TABLE recent_searches (
  id          INTEGER PRIMARY KEY,
  query       TEXT NOT NULL UNIQUE,
  searched_at TEXT NOT NULL
);
`;
