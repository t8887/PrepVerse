/**
 * SPEC §5 schema. The PRAGMA lines from the spec's `001_init.sql` run when the connection
 * opens instead (journal_mode cannot change inside a transaction, foreign_keys is per connection).
 */
export const init001 = `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE files (
  path TEXT PRIMARY KEY, blob_sha TEXT NOT NULL,
  folder TEXT NOT NULL,
  folder_no INTEGER,
  domain TEXT NOT NULL, title TEXT NOT NULL,
  is_private INTEGER NOT NULL DEFAULT 0, is_meta INTEGER NOT NULL DEFAULT 0,
  status TEXT, level TEXT, next_review TEXT,
  frontmatter TEXT,
  word_count INTEGER NOT NULL, question_count INTEGER NOT NULL DEFAULT 0,
  render_path TEXT, warnings TEXT,
  indexed_at TEXT NOT NULL
);

CREATE TABLE sections (
  id INTEGER PRIMARY KEY,
  path TEXT NOT NULL REFERENCES files(path) ON DELETE CASCADE,
  level INTEGER NOT NULL, heading TEXT NOT NULL, heading_path TEXT NOT NULL,
  anchor TEXT NOT NULL, start_line INTEGER NOT NULL, end_line INTEGER NOT NULL
);
CREATE INDEX sections_path ON sections(path);

CREATE TABLE chunks (
  id INTEGER PRIMARY KEY,
  path TEXT NOT NULL REFERENCES files(path) ON DELETE CASCADE,
  section_id INTEGER REFERENCES sections(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('text','qa','code','table')),
  heading_path TEXT NOT NULL, anchor TEXT NOT NULL,
  start_line INTEGER NOT NULL, end_line INTEGER NOT NULL,
  text TEXT NOT NULL,
  embed_text TEXT NOT NULL,
  card_id TEXT,
  is_private INTEGER NOT NULL DEFAULT 0, is_meta INTEGER NOT NULL DEFAULT 0,
  embedded INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX chunks_path ON chunks(path);
CREATE INDEX chunks_todo ON chunks(embedded) WHERE embedded = 0;

CREATE VIRTUAL TABLE chunks_fts USING fts5(text, heading_path, tokenize = 'porter unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE chunks_tri USING fts5(text, tokenize = 'trigram');
CREATE VIRTUAL TABLE chunk_vec  USING vec0(embedding float[384]);

CREATE TABLE cards (
  id TEXT PRIMARY KEY, path TEXT NOT NULL, anchor TEXT NOT NULL, start_line INTEGER NOT NULL,
  pattern TEXT NOT NULL CHECK (pattern IN ('QH','QD','LN','QB','HQ')), series TEXT,
  question TEXT NOT NULL, answer_md TEXT NOT NULL, answer_label TEXT, short_answer_md TEXT,
  difficulty TEXT, where_asked TEXT, why_asked TEXT, tip TEXT,
  follow_ups TEXT NOT NULL DEFAULT '[]', trap TEXT, keyword_flow TEXT,
  has_answer INTEGER NOT NULL, is_private INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'repo' CHECK (source IN ('repo','local')),
  active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX cards_path ON cards(path);

CREATE TABLE card_state (
  card_id TEXT PRIMARY KEY REFERENCES cards(id),
  due TEXT NOT NULL, stability REAL NOT NULL, difficulty REAL NOT NULL,
  elapsed_days INTEGER NOT NULL, scheduled_days INTEGER NOT NULL,
  reps INTEGER NOT NULL, lapses INTEGER NOT NULL, state INTEGER NOT NULL, last_review TEXT
);
CREATE TABLE review_log (id INTEGER PRIMARY KEY, card_id TEXT NOT NULL, rating INTEGER NOT NULL, reviewed_at TEXT NOT NULL, log TEXT NOT NULL);

CREATE TABLE links (
  from_path TEXT NOT NULL, to_path TEXT NOT NULL, to_anchor TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('prereq','related','body','wiki')),
  PRIMARY KEY (from_path, to_path, kind)
);
CREATE INDEX links_to ON links(to_path);

CREATE TABLE progress   (path TEXT PRIMARY KEY, last_opened_at TEXT, read_pct REAL NOT NULL DEFAULT 0, last_anchor TEXT);
CREATE TABLE bookmarks  (id INTEGER PRIMARY KEY, path TEXT NOT NULL, anchor TEXT NOT NULL, label TEXT, created_at TEXT NOT NULL);
CREATE TABLE highlights (id INTEGER PRIMARY KEY, path TEXT NOT NULL, anchor TEXT NOT NULL, quote TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL);
CREATE TABLE ask_threads  (id INTEGER PRIMARY KEY, title TEXT, created_at TEXT NOT NULL);
CREATE TABLE ask_messages (
  id INTEGER PRIMARY KEY, thread_id INTEGER NOT NULL REFERENCES ask_threads(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant')), text TEXT NOT NULL,
  citations TEXT, model_id TEXT, created_at TEXT NOT NULL
);
CREATE TABLE gaps     (id INTEGER PRIMARY KEY, question TEXT NOT NULL UNIQUE, asked_at TEXT NOT NULL, resolved INTEGER NOT NULL DEFAULT 0);
CREATE TABLE activity (day TEXT PRIMARY KEY, actions INTEGER NOT NULL DEFAULT 0, xp INTEGER NOT NULL DEFAULT 0);
CREATE TABLE stories  (id INTEGER PRIMARY KEY, title TEXT NOT NULL, star_s TEXT, star_t TEXT, star_a TEXT, star_r TEXT, metrics TEXT, tags TEXT, updated_at TEXT NOT NULL);
`;
