/** Adds achievements and xp_events tables for T13 gamification. */
export const init004 = `
CREATE TABLE achievements (
  id          TEXT    PRIMARY KEY,
  unlocked_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE xp_events (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  amount    INTEGER NOT NULL,
  source    TEXT    NOT NULL,
  day       TEXT    NOT NULL,
  earned_at INTEGER NOT NULL DEFAULT (unixepoch())
);
`;
