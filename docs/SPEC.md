# PrepVerse Android — Build Spec v1.0

> **Date:** 15 Dec 2026 · **Owner:** Onkar Sawant (Tyson) · **Builder:** Claude Code in VS Code
> **Content source:** `github.com/t8887/interview-practice`, branch `master`, profiled at commit `7b0b69e` (15 Dec 2026)
> **Target phone:** POCO F7 — Snapdragon 8s Gen 4, Adreno 825 GPU, Hexagon NPU, 12 GB RAM
> **This file is the source of truth.** Put it at `docs/SPEC.md` in the app repo. `CLAUDE.md` (separate file) goes at the repo root.

---

## 0. How to use this spec

### 0.1 For Onkar

1. Create a new, empty GitHub repo for the app, e.g. `prepverse-android`. It is separate from `interview-practice`; the app reads that repo over the network and never writes to it.
2. Clone it, add `CLAUDE.md` at the root and this file as `docs/SPEC.md`, commit.
3. Open the folder in VS Code, start Claude Code, paste the **kickoff prompt**.
4. Every later session: paste the **per-task prompt** with the next task ID from §18.

**Kickoff prompt (first session only)**

```text
Read CLAUDE.md and docs/SPEC.md completely before doing anything.
Then do task P0-T01 from SPEC §18, and nothing else.
Before writing code: (1) list the files you will create, (2) list the exact package
versions you will install, checked against the current Expo SDK and library docs,
not from memory, (3) list anything in the spec that conflicts with current docs.
Wait for my OK on that list, then implement. Finish by running the P0-T01
acceptance checks, updating docs/STATE.md, and committing.
```

**Per-task prompt (every later session)**

```text
Read CLAUDE.md, docs/STATE.md, and the SPEC sections listed under task <ID> in §18.
Implement only <ID>. Write the listed tests first. Run typecheck, lint and tests,
then tell me exactly how to run the acceptance checks on my POCO F7.
Update docs/STATE.md (one line) and docs/DECISIONS.md if you made a choice.
Commit as: <type>(<scope>): <ID> <summary>
```

### 0.2 For Claude Code

- Treat this spec as the contract. Behaviour beyond the current task is scope drift: stop and propose a spec edit instead.
- Library APIs named here were checked in Dec 2026. Some change between minor versions (React Native ExecuTorch especially). **Before using any API, read the docs for the installed version.** If the docs and this spec disagree, follow the docs, record the difference in `docs/DECISIONS.md`, and tell Onkar.
- Ask before adding any dependency that this spec does not list.

---

## 1. Product

PrepVerse Android is a private, offline study app over Onkar's `interview-practice` repo. It syncs the markdown notes from GitHub, then lets him **read** them in his portfolio's look, **search** them with exact file references, **ask** an on-device AI that answers only from his notes with citations, and **review** the repo's ~1,050 questions as spaced-repetition cards.

### 1.1 Locked decisions

| Topic | Decision |
| --- | --- |
| Content source | Public repo `t8887/interview-practice`, branch `master`. Read-only at runtime. |
| App code | New repo (e.g. `prepverse-android`). Shares no code with the web PrepVerse; only the content repo is common. |
| Repo visibility | Stays public. Sync needs no token; an optional read-only token only raises GitHub's rate limit. |
| Writes to the content repo | **Never.** Reviews, progress, bookmarks and notes stay on the phone; JSON export/import is the backup. |
| Private folders | `06-SQL-MySQL-MongoDB`, `12-Company`, `16-DSA-Practice`, `21-Mock-Interviews`, `22-Revision`. Indexed on the phone, shown by default, hidden by one switch, never shown in widgets or notifications. |
| Themes | Portfolio **olive-dark** (default) and **paper** (light). A comic-book skin comes later, as one more token map. |
| AI | On-device only. ₹0. No API keys, no cloud models. |
| Gemini Nano | Optional provider. The POCO F7 is not on Google's supported list, so it stays hidden on this phone (§10.10). |
| Distribution | Sideloaded APK (GitHub Releases of the app repo). No Play Store. |
| Pace | About 6 hours a week; one task per session. |

### 1.2 v1 non-goals

Editing notes on the phone · committing to any repo · cloud AI · accounts or cross-device sync · iOS builds · Play Store listing · rendering non-markdown files (SQL, shell scripts).

---

## 2. Hard rules

| # | Rule |
| --- | --- |
| R1 | **₹0.** No paid service, no API-key requirement, no analytics or crash-reporting SDK. EAS free tier or local builds only. |
| R2 | **Offline-first.** After the first sync, everything except sync and model downloads works in airplane mode. |
| R3 | **Read-only content.** The app never writes to GitHub and never asks for write scopes. |
| R4 | **Network allowlist.** `api.github.com`, `codeload.github.com`, `raw.githubusercontent.com` (sync); Hugging Face and its file CDN (model downloads the user starts). External links and YouTube open in other apps only after a tap. Call React Native ExecuTorch's `setTelemetryEnabled(false)` at startup. |
| R5 | **Privacy.** Private-folder content never appears in widgets, notifications or logs, and logs never contain note text. The backup file is the only export that may hold it, and the export screen says so. |
| R6 | **Tokens only.** Every colour, font, size, spacing, radius and duration comes from `src/theme/tokens.ts`. A hex value anywhere else fails `npm run check:tokens`. |
| R7 | **Onkar writes the graph algorithms.** `src/graph/bfs.ts`, `topoSort.ts`, `detectCycle.ts` are his DSA practice. Claude may add type signatures and test fixtures, then review, test and harden — never write the function bodies first. |
| R8 | **One task per session, small diffs.** If a task grows, split it in §18. |
| R9 | **TypeScript strict.** No `any`. Every exported function has a one-line JSDoc. |
| R10 | **Verify APIs** against the installed version's docs before use (see §0.2). |
| R11 | **Tests.** Pure modules (`content`, `search`, `sync` logic, `ai/prompt`, `ai/citations`, `review`) have unit tests. Parser tests use real excerpts in `test/fixtures/`. |
| R12 | **Definition of Done** (§19) on every task. |

---

## 3. Content source contract

### 3.1 Repo facts at `7b0b69e` (15 Dec 2026)

- **142** markdown files outside `.claude/`, about **593,000** words.
- About **1,050** question markers in five patterns (§3.4); **539** `<details>` blocks, 345 of them labelled "Answer".
- About **1,750** code blocks (JavaScript/TypeScript first, then SQL), **5,150** table rows, **26** Mermaid blocks, **9** images (all YouTube thumbnails).
- **493** relative `.md` links and **18** `[[wikilinks]]`.
- Only **18** files have frontmatter.
- Largest files: `12-Company/prutech-john-deere/prutech-john-deere-nodejs-aws-prep.md` (~97,000 words), `12-Company/particle41/particle41-interview-prep.md` (~47,000), `_meta/REPOSITORY_ANALYSIS.md` (~40,000), `10-Interview-Prep/02-managerial-technical-round-prep.md` (~29,000).
- Stored with LF line endings (`* text=auto`), but always normalise `\r\n` to `\n`.
- Non-markdown files exist (the SQL playground in `06-SQL-MySQL-MongoDB/playground/`, two Windows binaries at the root). v1 ignores every non-`.md` file.

| Folder | Files | Words | Private | Domain label |
| --- | --- | --- | --- | --- |
| 01-JavaScript | 6 | 18,523 | | JavaScript |
| 02-TypeScript | 6 | 5,898 | | TypeScript |
| 03-NodeJS | 6 | 14,304 | | Node.js |
| 04-React | 7 | 7,826 | | React |
| 05-Redux | 3 | 3,338 | | Redux |
| 06-SQL-MySQL-MongoDB | 8 | 12,684 | yes | Databases |
| 07-System-Design | 13 | 23,707 | | System Design |
| 08-DSA | 15 | 14,204 | | DSA |
| 09-Agentic-AI | 3 | 4,231 | | Agentic AI |
| 10-Interview-Prep | 2 | 29,564 | | Behavioral & Managerial |
| 11-AI-Risk-Assistant-Project | 1 | 1,137 | | AI Risk Project |
| 12-Company | 25 | 347,565 | yes | Company Prep |
| 14-Design-Patterns | 9 | 2,992 | | Design Patterns |
| 15-AWS-Services | 10 | 9,620 | | AWS |
| 16-DSA-Practice | 2 | 308 | yes | DSA Practice |
| 17-CS-Fundamentals | 3 | 468 | | CS Fundamentals |
| 18-LLD-Machine-Coding | 1 | 206 | | LLD & Machine Coding |
| 19-Distributed-Systems | 1 | 263 | | Distributed Systems |
| 20-Redis-OpenSearch | 2 | 466 | | Redis & OpenSearch |
| 21-Mock-Interviews | 1 | 111 | yes | Mock Interviews |
| 22-Revision | 1 | 122 | yes | Revision |
| `_meta` + root `README.md`, `TRACKING.md`, `the-keel.md` | 16 | ~76,000 | | Meta |

A new top-level folder matching `NN-Name` is picked up automatically; its label is the name with dashes turned into spaces unless `src/config/content.ts` overrides it.

### 3.2 What gets indexed

```ts
// src/config/content.ts
export const CONTENT = {
  owner: 't8887',
  repo: 'interview-practice',
  branch: 'master',
  include: [/^\d{2}-[^/]+\/.+\.md$/i, /^_meta\/.+\.md$/i, /^(README|TRACKING|the-keel)\.md$/i],
  exclude: [/^\.claude\//, /^CLAUDE\.md$/i, /(^|\/)node_modules\//],
  privateFolders: ['06-SQL-MySQL-MongoDB', '12-Company', '16-DSA-Practice', '21-Mock-Interviews', '22-Revision'],
  meta: [/^_meta\//, /^(README|TRACKING|the-keel)\.md$/i],
  domainLabels: { '03-NodeJS': 'Node.js', '06-SQL-MySQL-MongoDB': 'Databases', '10-Interview-Prep': 'Behavioral & Managerial', '12-Company': 'Company Prep' },
} as const;
```

- **Private** (`is_private = 1`): indexed and searchable; visible while *Settings › Private folders* is on (default on).
- **Meta** (`is_meta = 1`): listed last in the Library; left out of Ask retrieval; in Search only when the *Include meta* filter is on.
- Changing a list is a one-line edit followed by a full re-index (Settings › About › Re-index).

### 3.3 Frontmatter

- Optional YAML between `---` lines at the top. Keys seen: `topic`, `level`, `status`, `last_reviewed`, `next_review` (all 18 files), `sources_verified` (5), `vendor`, `client`, `role`, `tags`, `created` (1 each).
- Split with a regex, parse with `js-yaml` (`load`, default safe schema). Do **not** use `gray-matter`; it pulls in Node's `fs`.
- `title` = `topic` ?? first H1 text ?? file name without extension, dashes as spaces.
- `status` and `level` are kept as plain text. `next_review` is kept only if it is a valid ISO date. All of it is read-only (R3).
- Invalid YAML adds a parse-report warning; the file still indexes.

### 3.4 Question patterns

Detection runs line by line, **outside fenced code blocks**, in this order; the first match wins.

| ID | Regex (on the trimmed line) | Example from the repo | Count |
| --- | --- | --- | --- |
| `QH` | `^(#{2,4})\s*Q(\d+)?\s*[:.)]\s*(.+)$` | `### Q1: Is Node.js single-threaded? Explain.` · `#### Q: Walk me through the UTEC architecture.` | 448 |
| `QD` | `^(#{2,4})\s*Q(\d+)\s*[—–-]\s*(.+)$` | `` ### Q1 — Explain the JS event loop and microtask queue. `Medium` `` | 159 |
| `LN` | `^(#{2,4})\s*([A-Z])(\d{1,2})\s*[·:—–-]\s*(.+)$` | `### F1 · Explain your hands-on experience with Node.js backend development…` (also `M3 ·`, `T2 ·`, `B4 —`) | 67 |
| `QB` | `^\*\*Q(\d+)?\s*[:.)]\s*(.+?)\*\*\s*$` | `**Q1: Explain your Kubernetes knowledge. Have you used it before?…**` · `**Q: What's the difference between 401 and 403?**` | 366 |
| `HQ` | ``^(#{3,4})\s+(.+\?)\s*(`[^`]+`)?\s*$`` | `### What is middleware?` | 18 |

- A trailing backtick tag — `` `Easy` ``, `` `Medium` ``, `` `Hard` ``, `` `Very Hard` ``, `` `Tricky` `` (135 headings) — becomes `difficulty` and is removed from the question text.
- The `LN` letter is kept as `series` (today F 5, M 33, T 15, B 12, L 2, all in `10-Interview-Prep/02-managerial-technical-round-prep.md`); it groups the managerial-round questions.
- Run in this order over `7b0b69e`, the patterns find 1,058 questions: QH 448, QD 159, LN 67, QB 366, HQ 18.

### 3.5 Question blocks and answer parts

A question block runs from its question line to whichever comes first: the next question line; the next heading with level ≤ the question's heading level (`QH`, `QD`, `LN`, `HQ`); or the next heading of level ≤ 4 (`QB`). Inside the block:

| Part | How it appears in the repo | Stored as |
| --- | --- | --- |
| Answer label | `> **A:**`, `**A:**`, `**Answer:**`, `**Expected Answer:**`, `**A (Short version — use this first):**`, a line starting `A:` | stripped from `answer_md` |
| Collapsible answer | `<details><summary>Answer</summary> … </details>`. Labels seen: Answer (345), Solution (31), Bug + fix (12), Full answer (11), "Approach, code, complexity" (10), ✍️ Solution (8) | body → `answer_md`, label → `answer_label` |
| Short answer | a `**30-sec answer:**` bullet, or the first `**A (Short version…)**` paragraph | `short_answer_md` |
| Where asked | `**Where asked:**` (58) | `where_asked` |
| Why asked | `**Why asked:**` | `why_asked` |
| Interview tip | `**Interview tip:**` | `tip` |
| Follow-ups | list items under `**Follow-up:**`, `**Likely follow-ups:**` or `**Follow-up traps to expect**` (111) | `follow_ups` (JSON string array) |
| Trap | `**Trap / red flag:**` | `trap` |
| Keyword flow | `**Keyword flow:**` | `keyword_flow` |
| Everything else in the block | paragraphs, lists, code, tables, blockquotes | `answer_md` |

- A block with no answer content still becomes a card with `has_answer = 0`.
- **Card id** = first 16 hex chars of SHA-1 of `` `${path}\n${normalize(question)}` ``, where `normalize` lowercases, strips markdown, the `Q1`/`F1` prefix and the difficulty tag, and collapses whitespace. Ids survive line moves, so review history survives edits.

### 3.6 Sections, anchors and links

- Sections are ATX headings H1–H4 outside code fences. `heading_path` = `"H1 › H2 › H3"`.
- Anchors come from **`github-slugger`** — one fresh slugger per file, fed headings in document order — in both the parser and the reader, so `#anchor` matches GitHub and the app. A parity test is required (§16).
- Relative `.md` links resolve against the file's folder; `#fragment` becomes `to_anchor`; `./` and `../` are normalised. `[[wikilinks]]` resolve by file stem, case-insensitive.
- Link kind: under an H2 named **Prerequisites** → `prereq`; under **Related** → `related`; any other body link → `body`; wikilink → `wiki`. Unresolved links are parse-report warnings.
- YouTube thumbnails (`[![Watch: Title](https://img.youtube.com/…)](https://www.youtube.com/…)`) render as a "Watch" card with the title and no image download; a tap opens YouTube outside the app.

### 3.7 Edge cases the parser must handle

- Fences inside list items (indented backticks) and inside `<details>`; track each fence by its marker and indentation.
- `<details><summary>…</summary>` on one line, or split across lines.
- Multi-line blockquote answers, including bare `>` lines.
- Sub-headings inside an answer (e.g. `#### Approach` inside a `### Q3` block) end the block only if their level ≤ the question's level.
- Files of ~97,000 words: parse line by line, one file at a time, and yield to the UI between files.
- Mermaid fences stay code blocks with language `mermaid` (drawn by the reader, §9).
- Emoji in headings and summaries are kept; the slugger handles them.

---

## 4. Architecture

### 4.1 Stack

| Layer | Packages | Notes |
| --- | --- | --- |
| App | `expo` SDK 58 (React Native 0.88), `expo-router`, `expo-dev-client`, TypeScript strict | Development builds only; Expo Go cannot load the native AI and DB extensions. New Architecture is the default. |
| Database & search | `expo-sqlite` with FTS5 (on by default) and the config-plugin option `withSQLiteVecExtension: true` | Load sqlite-vec on each connection via `SQLite.bundledExtensions['sqlite-vec']` and `db.loadExtensionAsync(libPath, entryPoint)`. |
| Files | `expo-file-system` (current API for SDK 58) | Content files, render cache, downloaded models. |
| Secure storage | `expo-secure-store` | Optional GitHub token only. |
| Background | `expo-background-task` + `expo-task-manager`, `expo-network` | Daily sync on Wi-Fi. |
| Reader | `react-native-webview`, `markdown-it`, `highlight.js` (core + chosen languages), `github-slugger`, Mermaid (bundled file) | HTML is rendered at index time and cached on disk. |
| Parsing | `js-yaml`, `pako` (gunzip), `zod` | Small hand-written tar reader (§6.4). |
| On-device AI | `react-native-executorch` and `react-native-worklets` (≥ 0.10.0 and < 0.14.0; its Babel plugin must be the last plugin) | LLMs, text embeddings, Whisper speech-to-text, Kokoro text-to-speech. Needs Expo SDK 55+ dev builds and Android 8.0+. |
| App state | `zustand` + `react-native-mmkv` | UI and settings state. SQLite is the source of truth for data. |
| Review (Phase 3) | `ts-fsrs` | FSRS v6 scheduler. |
| Graphics | `react-native-svg`, `react-native-gesture-handler`, `react-native-reanimated` | Rings, heatmap, card deck, graph. |
| Audio (Phase 4) | `expo-audio` | Explain drills. |
| Notifications (Phase 3) | `expo-notifications` (local only) | Daily reminder. |
| Widget (Phase 3) | `react-native-android-widget`, or `expo-widgets` if its Android support is stable at task time | Question of the day. |
| Tests | `jest` + `jest-expo`, `@testing-library/react-native`, `better-sqlite3` + `sqlite-vec` (Node, tests only) | DB code runs in Node with the same SQL. |
| Optional native | Local Expo module `modules/native-llm` (Kotlin): LiteRT-LM and ML Kit Prompt API | Phase 2 optional tasks (§10.10–10.11). |

Install with `npx expo install` wherever a package has an Expo-compatible version, and record exact versions in `docs/DECISIONS.md` during P0-T01.

### 4.2 Repo layout

```text
prepverse-android/
├── CLAUDE.md
├── app.json                 # name PrepVerse, slug prepverse, scheme prepverse, android.package com.t8887.prepverse,
│                            # plugins: expo-router, expo-sqlite {withSQLiteVecExtension:true}, expo-font, ...
├── package.json  tsconfig.json  babel.config.js  metro.config.js  eslint.config.js  jest.config.js
├── app/                     # Expo Router screens (§14)
│   ├── _layout.tsx  onboarding.tsx
│   ├── (tabs)/_layout.tsx  index.tsx  library.tsx  search.tsx  ask.tsx  review.tsx
│   ├── folder/[folder].tsx  note/[...path].tsx  pack/[...path].tsx  drill/[cardId].tsx  graph.tsx
│   ├── settings/index.tsx  sync.tsx  models.tsx  privacy.tsx  data.tsx  about.tsx
│   └── dev/ai-spike.tsx  db-spike.tsx  eval.tsx          # only reachable when __DEV__
├── src/
│   ├── config/content.ts    # §3.2
│   ├── theme/               # tokens.ts, ThemeProvider.tsx, useTheme.ts, fonts.ts, webTheme.ts
│   ├── ui/                  # shared components (§13.5)
│   ├── db/                  # Db interface, expoDb.ts, nodeDb.ts (tests), migrations/, repositories/
│   ├── content/             # PURE: frontmatter.ts slug.ts sections.ts questions.ts chunker.ts links.ts ids.ts parseFile.ts report.ts
│   ├── sync/                # github.ts tar.ts syncService.ts backgroundSync.ts
│   ├── render/              # PURE: markdownIt.ts sanitize.ts template.ts bridge.ts (message types)
│   ├── search/              # PURE: query.ts rrf.ts snippet.ts · searchService.ts
│   ├── ai/                  # catalog.ts providers/ retrieval.ts prompt.ts citations.ts askService.ts modelManager.ts
│   ├── review/              # scheduler.ts queue.ts streak.ts xp.ts
│   ├── graph/               # Onkar writes these (R7): bfs.ts topoSort.ts detectCycle.ts
│   ├── practice/            # Phase 4: drill.ts keypoints.ts quiz.ts stories.ts
│   ├── state/               # zustand stores persisted with MMKV
│   └── utils/               # day.ts (Asia/Kolkata day keys) hash.ts text.ts log.ts mutex.ts
├── modules/native-llm/      # optional Kotlin module (§10.10–10.11)
├── assets/fonts/  assets/web/   # TTFs; mermaid.min.js, bridge.js, base CSS
├── scripts/                 # parse-repo.ts (Node CLI), check-tokens.ts, fetch-fixtures.ts
├── test/fixtures/           # real repo excerpts: one per pattern and edge case
├── eval/ask-eval.json       # §10.9
└── docs/SPEC.md  DECISIONS.md  STATE.md
```

### 4.3 Boundaries

- `src/content`, `src/render` (except the WebView component), `src/search/query|rrf|snippet`, `src/ai/prompt|citations`, `src/review/scheduler|queue|streak|xp` are **pure TypeScript**: no React Native imports. They run in Jest under Node and in the parse CLI.
- Screens never write SQL. All DB access goes through `src/db/repositories/*`.
- All model calls go through `src/ai/providers/*` (the `Embedder`, `Generator`, `Transcriber`, `Speaker` interfaces).
- Dependency direction: `app/` → hooks/services → repositories and providers → `db` / native modules. Nothing in `src/content` imports from `src/db`.

### 4.4 Data flow

1. **Sync** writes markdown to `content/` in the app's document directory (one copy, for the current commit) and records each file's blob SHA.
2. **Indexer** parses each new or changed file and writes `files`, `sections`, `chunks`, `cards`, `links`, `chunks_fts` and `chunks_tri` rows in one transaction per file.
3. **Renderer** turns each new or changed file into HTML at `render/<blobSha>.html`.
4. **Embedder** (Phase 2) fills `chunk_vec` for chunks with `embedded = 0`, in the background, resumably.
5. Screens read through repositories. The reader opens the cached HTML for a path.

### 4.5 Core types

```ts
// src/content/types.ts
export type ChunkKind = 'text' | 'qa' | 'code' | 'table';
export type QPattern = 'QH' | 'QD' | 'LN' | 'QB' | 'HQ';
export type LinkKind = 'prereq' | 'related' | 'body' | 'wiki';

export interface Section { level: 1 | 2 | 3 | 4; heading: string; headingPath: string; anchor: string; startLine: number; endLine: number }
export interface Chunk { kind: ChunkKind; headingPath: string; anchor: string; startLine: number; endLine: number; text: string; embedText: string; cardId?: string }
export interface Card {
  id: string; path: string; anchor: string; startLine: number; pattern: QPattern; series?: string;
  question: string; answerMd: string; answerLabel?: string; shortAnswerMd?: string; difficulty?: string;
  whereAsked?: string; whyAsked?: string; tip?: string; followUps: string[]; trap?: string; keywordFlow?: string;
  hasAnswer: boolean;
}
export interface Link { fromPath: string; toPath: string; toAnchor?: string; kind: LinkKind }
export interface ParseWarning { line: number; code: 'yaml' | 'unresolved-link' | 'empty-answer' | 'unclosed-fence' | 'unclosed-details'; detail: string }
export interface ParsedFile {
  path: string; title: string; folder: string; folderNo: number | null; domain: string;
  isPrivate: boolean; isMeta: boolean; frontmatter: Record<string, unknown> | null; wordCount: number;
  sections: Section[]; chunks: Chunk[]; cards: Card[]; links: Link[]; warnings: ParseWarning[];
}

// src/ai/providers/types.ts
export interface Provider { id: string; label: string; isAvailable(): Promise<boolean>; load(onProgress?: (p: number) => void): Promise<void>; unload(): Promise<void> }
export interface Embedder extends Provider { dims: number; maxTokens: number; embed(text: string): Promise<Float32Array> }
export interface GenerateRequest { system: string; user: string; temperature: number; maxNewTokens: number }
export interface GenerateResult { text: string; tokens: number; ms: number; firstTokenMs: number }
export interface Generator extends Provider { contextTokens: number; generate(req: GenerateRequest, onToken: (t: string) => void, signal?: AbortSignal): Promise<GenerateResult> }
export interface Transcriber extends Provider { transcribe(fileUri: string): Promise<string> }   // Phase 4
export interface Speaker extends Provider { speak(text: string): Promise<void>; stop(): Promise<void> }  // Phase 4

// src/db/Db.ts
export type SqlParams = (string | number | null | Uint8Array)[] | Record<string, string | number | null | Uint8Array>;
export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlParams): Promise<{ changes: number; lastInsertRowId: number }>;
  all<T>(sql: string, params?: SqlParams): Promise<T[]>;
  get<T>(sql: string, params?: SqlParams): Promise<T | null>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
}
```

---

## 5. Database

One SQLite file, `prepverse.db`, opened once. Load sqlite-vec, then set pragmas, then run migrations from `src/db/migrations/NNN_name.sql`, tracked in `meta.schema_version`.

**Writes:** one connection, serialised through a small async mutex (`src/utils/mutex.ts`), using `withTransactionAsync` inside the mutex. If you choose `withExclusiveTransactionAsync` instead, note that it runs on its own connection: re-apply the pragmas and load sqlite-vec there too.

```sql
-- 001_init.sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
-- keys: schema_version, repo, branch, synced_commit, synced_at, index_version, embed_model

CREATE TABLE files (
  path TEXT PRIMARY KEY, blob_sha TEXT NOT NULL,
  folder TEXT NOT NULL,              -- '03-NodeJS' | '_meta' | '(root)'
  folder_no INTEGER,                 -- 3, or NULL for meta
  domain TEXT NOT NULL, title TEXT NOT NULL,
  is_private INTEGER NOT NULL DEFAULT 0, is_meta INTEGER NOT NULL DEFAULT 0,
  status TEXT, level TEXT, next_review TEXT,   -- from frontmatter, read-only
  frontmatter TEXT,                  -- JSON
  word_count INTEGER NOT NULL, question_count INTEGER NOT NULL DEFAULT 0,
  render_path TEXT, warnings TEXT,   -- JSON array of ParseWarning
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
  text TEXT NOT NULL,                -- plain text, markdown stripped
  embed_text TEXT NOT NULL,          -- §7.3
  card_id TEXT,
  is_private INTEGER NOT NULL DEFAULT 0, is_meta INTEGER NOT NULL DEFAULT 0,
  embedded INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX chunks_path ON chunks(path);
CREATE INDEX chunks_todo ON chunks(embedded) WHERE embedded = 0;

-- rowid of every row below = chunks.id; written in the same transaction as the chunk
CREATE VIRTUAL TABLE chunks_fts USING fts5(text, heading_path, tokenize = 'porter unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE chunks_tri USING fts5(text, tokenize = 'trigram');   -- needs SQLite ≥ 3.34
CREATE VIRTUAL TABLE chunk_vec  USING vec0(embedding float[384]);         -- all-MiniLM-L6-v2

CREATE TABLE cards (
  id TEXT PRIMARY KEY, path TEXT NOT NULL, anchor TEXT NOT NULL, start_line INTEGER NOT NULL,
  pattern TEXT NOT NULL CHECK (pattern IN ('QH','QD','LN','QB','HQ')), series TEXT,
  question TEXT NOT NULL, answer_md TEXT NOT NULL, answer_label TEXT, short_answer_md TEXT,
  difficulty TEXT, where_asked TEXT, why_asked TEXT, tip TEXT,
  follow_ups TEXT NOT NULL DEFAULT '[]', trap TEXT, keyword_flow TEXT,
  has_answer INTEGER NOT NULL, is_private INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'repo' CHECK (source IN ('repo','local')),
  active INTEGER NOT NULL DEFAULT 1  -- 0 once the question leaves the repo; history is kept
);
CREATE INDEX cards_path ON cards(path);

CREATE TABLE card_state (            -- Phase 3; mirrors the ts-fsrs Card fields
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
CREATE TABLE activity (day TEXT PRIMARY KEY, actions INTEGER NOT NULL DEFAULT 0, xp INTEGER NOT NULL DEFAULT 0);  -- 'YYYY-MM-DD', Asia/Kolkata
CREATE TABLE stories  (id INTEGER PRIMARY KEY, title TEXT NOT NULL, star_s TEXT, star_t TEXT, star_a TEXT, star_r TEXT, metrics TEXT, tags TEXT, updated_at TEXT NOT NULL);
```

**Re-indexing one file** (single transaction):

1. Delete its rows from `chunks_fts`, `chunks_tri` and `chunk_vec` (`rowid IN (SELECT id FROM chunks WHERE path = ?)`).
2. Delete its `chunks`, `sections` and outgoing `links`; upsert the `files` row.
3. Insert sections, chunks, then FTS rows with `rowid` = the new chunk id. Set `embedded = 0` on new chunks.
4. Upsert cards by id. Cards of this path missing from the new parse get `active = 0`; their `card_state` and `review_log` stay.

---

## 6. Sync

### 6.1 Endpoints

| Purpose | Request | Cost |
| --- | --- | --- |
| Latest commit | `GET https://api.github.com/repos/t8887/interview-practice/commits/master` with `Accept: application/vnd.github.sha` (body is the SHA) | 1 REST call |
| Full snapshot | `GET https://api.github.com/repos/t8887/interview-practice/tarball/{sha}` (redirects to `codeload.github.com`) | 1 REST call + download |
| Paths with blob SHAs | `GET https://api.github.com/repos/t8887/interview-practice/git/trees/{sha}?recursive=1` | 1 REST call |
| One file | `GET https://raw.githubusercontent.com/t8887/interview-practice/{sha}/{path}` (encode each path segment) | download only |

- Headers on REST calls: `User-Agent: PrepVerse-Android`, `X-GitHub-Api-Version: 2022-11-28`, and `Authorization: Bearer <token>` only when a token is saved.
- GitHub allows **60 REST calls an hour** without a token (per IP) and **5,000** with a personal token. A first sync uses 3 calls; a normal sync uses 2.
- Owner, repo and branch come from `CONTENT` (§3.2) and can be changed in Settings › Sync.

### 6.2 First sync

1. Get the commit SHA.
2. Download the tarball to a cache file, showing bytes received.
3. Gunzip with `pako`, untar (§6.4), strip the top folder (`t8887-interview-practice-<sha7>/`), keep paths that pass `CONTENT.include` and not `CONTENT.exclude`.
4. Write files to `content.tmp/`, then swap it with `content/` in one rename, so a failed sync never leaves half a repo.
5. Call the tree API and store each included file's blob SHA. If the tree response says `truncated: true`, compute blob SHAs locally as SHA-1 of `"blob " + byteLength + "\0" + bytes`.
6. Index every file (§7), render every file (§9.1), set `meta.synced_commit`.

Progress phases shown to the user: Checking · Downloading · Unpacking · Indexing *n/142* · Rendering · Done.

### 6.3 Incremental sync

1. Get the commit SHA. If it equals `meta.synced_commit`, stop: "Up to date".
2. Call the tree API; keep included `.md` paths with their blob SHAs.
3. Diff against `files`: **added**, **modified** (blob SHA changed), **removed**.
4. If added + modified > 40, run the first-sync path instead.
5. Download changed files from raw (at most 4 in parallel), write, re-index, re-render. Remove deleted files' rows and cached HTML; their cards become `active = 0`.
6. Update `meta` and show "N updated · M added · K removed".

### 6.4 Tar reader (`src/sync/tar.ts`, pure, unit-tested)

- 512-byte headers: name (bytes 0–99), size in octal (124–135), type flag (156), ustar prefix (345–499).
- PAX: type `x` sets the next entry's `path`; type `g` is a global header (GitHub stores `comment=<commit sha>` there), skipped but exposed; types `0` and NUL are files; `5` is a directory (skipped); anything else is skipped.
- File data is padded to 512 bytes; two zero blocks end the archive.
- Input `Uint8Array`, output an iterator of `{ path, bytes }`. Decode bytes as UTF-8 with the global `TextDecoder` if Hermes provides it, otherwise a small decoder in `src/utils/text.ts`.
- Test fixture: a small `.tar.gz` made with `git archive` (which writes PAX headers) committed under `test/fixtures/`.

### 6.5 Errors

| Case | Behaviour |
| --- | --- |
| Offline | Banner "Offline · showing your sync from <date>"; retry when the network returns. |
| 403 or 429 with `x-ratelimit-remaining: 0` | "GitHub limit reached · try after HH:MM" (from `x-ratelimit-reset`); schedule one retry then. |
| 404 | Error card linking to Settings › Sync (wrong owner, repo or branch). |
| Interrupted download | Retry 3 times with 2 s, 8 s, 30 s backoff; the previous content stays live. |
| A file fails to parse | Index what parsed, add a report warning, continue. Never block a sync. |

### 6.6 Background sync and settings

- Register a task with `expo-background-task`, minimum interval 24 hours. In the task: if `expo-network` reports Wi-Fi, run an incremental sync. Embeddings are not computed in the background; they resume when the app is in the foreground.
- Pull-to-refresh on Today and Library starts a sync.
- Settings › Sync shows the synced commit (7 chars + date), last sync time, **Sync now**, **Auto-sync on Wi-Fi** (default on), and an optional token field (read-only Contents scope on this one repo; stored with `expo-secure-store`, masked, with **Clear**).

---

## 7. Parser and chunker

### 7.1 Pipeline — `parseFile(path, text, config): ParsedFile` (pure)

1. Normalise newlines; split and parse frontmatter (§3.3).
2. Scan lines once, tracking: fence state (marker + indent), `<details>` depth, the heading stack (level → text, anchor), and the open question block.
3. Headings → `sections` (slugger in document order).
4. Question lines (§3.4) open a block; blocks close by the §3.5 rules; parts are extracted into a `Card`.
5. Links (§3.6) are collected with their section context.
6. Chunks are built (§7.2), each with `embedText` (§7.3).
7. Warnings: unclosed fence, unclosed `<details>`, empty answer, unresolved link, bad YAML.

Target: the ~97,000-word file parses in under 1.5 s on the F7 (measure and log it at P1-T04).

### 7.2 Chunk rules

- Every question block is **exactly one** chunk: `kind = 'qa'`, `cardId` set, text = question + answer as plain text.
- Outside question blocks, chunk per section, splitting at paragraph boundaries into 80–220-word pieces. Never split inside a code fence, a table or a `<details>` block.
- A code fence longer than 40 lines becomes its own `code` chunk; a table with 4+ rows becomes its own `table` chunk. Smaller ones stay inside the surrounding text chunk.
- Plain text: strip markdown, keep code tokens verbatim, keep link text and drop URLs, join table cells with " · ".
- Each chunk keeps `headingPath`, the nearest heading's `anchor`, and 1-based inclusive `startLine`/`endLine`.
- Expect roughly 3,500–5,000 chunks for today's repo; record the real number in `docs/STATE.md` at P1-T04.

### 7.3 `embedText` (≤ ~180 words, inside the 254-token input limit of all-MiniLM-L6-v2)

| Kind | Template |
| --- | --- |
| `qa` | `Q: {question}\nA: {first 150 words of shortAnswer ?? answer}` |
| `text` | `{headingPath}\n{first 170 words}` |
| `code` | `{headingPath}\n{lang} code: {first 120 words of code}` |
| `table` | `{headingPath}\nTable: {header cells} {first 120 words}` |

### 7.4 Parse report and CLI

- `src/content/report.ts` totals per file: questions by pattern, cards without answers, warnings.
- `npm run parse:repo -- <path-to-a-local-clone>` runs the parser under Node (via `tsx`), prints totals and writes `parse-report.json`. Gate 0 compares the totals with §3.4 (within ±5%) and lists every file that has Q-like lines but produced no cards.
- In the app: Settings › About › Parse report.

---

## 8. Search

### 8.1 Query building (`src/search/query.ts`, pure)

- `toFtsQuery(input)`: lowercase, split on whitespace, trim `"*^:(){}[]+-~,.;!?<>/\'` from token edges, drop empties, quote each token (`"token"`), add `*` to the last token if it has 2+ characters (prefix matching while typing), join with spaces (AND). If AND returns no rows, retry joined with `OR`.
- `toTrigramQuery(input)`: the trimmed input if it has 3+ characters, with `"` doubled, wrapped in quotes. Run it when the input looks like code (contains `.(_$<>=`, or camelCase) or when the keyword query found fewer than 5 hits.
- Raw user text never reaches `MATCH`.

### 8.2 SQL

```sql
-- keyword list
SELECT c.id, c.path, c.kind, c.heading_path, c.anchor, c.start_line, c.card_id,
       bm25(chunks_fts, 1.0, 2.5) AS score,
       snippet(chunks_fts, 0, char(2), char(3), '…', 14) AS snip
FROM chunks_fts JOIN chunks c ON c.id = chunks_fts.rowid
WHERE chunks_fts MATCH ?1
  AND (?2 = 1 OR c.is_private = 0)
  AND (?3 = 1 OR c.is_meta = 0)
ORDER BY score
LIMIT 60;

-- trigram list: same shape against chunks_tri with bm25(chunks_tri), LIMIT 30

-- meaning list (Phase 2, "By meaning" toggle): KNN, then join chunks and apply the same filters
SELECT rowid AS id, distance FROM chunk_vec WHERE embedding MATCH ?1 AND k = 60;
```

### 8.3 Ranking

- Reciprocal rank fusion over the lists that ran: `score = Σ 1 / (60 + rank)`.
- Boosts: × 1.25 for `qa` chunks; × 1.15 when every query term is in `heading_path`; × 0.6 for meta.
- At most 3 hits per file in the list; "+N more in this file" expands the rest. Pages of 20.

### 8.4 Filters

Folder (multi-select) · type (question, code, table, text) · status (frontmatter) · difficulty (cards) · private folders (mirrors Settings) · include meta.

### 8.5 Result model

```ts
export interface SearchHit {
  chunkId: number; path: string; title: string; kind: ChunkKind; headingPath: string;
  anchor: string; line: number; snippet: string; cardId?: string; score: number;
}
```

Row layout: first line = the question (for `qa`) or the heading; second line = a MonoLabel such as `03-NodeJS › 06-mnc-frequently-asked.md › Q2 · line 17`; third line = the snippet, with the `\u0002…\u0003` markers drawn as accent-tinted spans.

### 8.6 Jump to the match

Tap → `router.push({ pathname: '/note/[...path]', params: { path, anchor, line, q } })`. The reader waits for `ready`, then sends `reveal { anchor, line, terms }`: it scrolls to the block whose `data-line` is the largest value ≤ `line` inside that section, marks every term, and centres the first one.

### 8.7 Budget

Keyword search p95 ≤ 150 ms on the F7 (timed in dev builds).

---

## 9. Reader

### 9.1 Render pipeline (`src/render/markdownIt.ts`, runs at index time)

1. `markdown-it` with `{ html: true, linkify: true, typographer: false }`.
2. A core rule adds `data-line="<map[0] + 1>"` to opening block tokens (paragraph, heading, list item, blockquote, table, fence, html_block), the technique VS Code's markdown preview uses.
3. Heading ids come from the shared slugger (§3.6), so they match the parser exactly.
4. Each H2 section is wrapped in `<section class="sec" data-anchor="…">`.
5. Tables are wrapped in `<div class="table-wrap">` for sideways scrolling.
6. Fences are highlighted with `highlight.js` (javascript, typescript, sql, json, bash, yaml, xml, python, java, dockerfile, plaintext; aliases js, ts, jsx, tsx, sh, shell, yml) and get a Copy button. `mermaid` fences become `<pre class="mermaid">` with escaped source.
7. Relative `.md` links get `data-note="<resolved path>"` and `data-anchor`; `#anchor` links stay in-page; external links get `data-external`.
8. YouTube thumbnail links become Watch cards; any other image becomes an "Image · tap to load" placeholder (no automatic fetch, R4).
9. Every `html_block` / `html_inline` token is sanitised: allow `details summary br kbd sub sup b i em strong code mark span div p ul ol li table thead tbody tr th td`; drop all `on*` attributes and `javascript:` URLs; escape anything else as text.
10. The body goes into the template (§9.2) and is written to `render/<blobSha>.html`.

### 9.2 Template and theme

- Viewport meta, plus a Content-Security-Policy meta that allows only inline styles and scripts and local `file:` assets (adjust to what the WebView needs; never allow remote origins).
- CSS variables come from `src/theme/webTheme.ts`, derived from the tokens (§13): `--bg --surface --text --muted --border --accent --on-accent --font-body --font-display --font-mono`, plus highlight.js colours for each theme.
- Body text Instrument Sans 16/1.6, headings EB Garamond, code Geist Mono 13.5, measure about 68ch with 16 px side padding.
- `section.sec { content-visibility: auto; contain-intrinsic-size: auto 900px; }` keeps the 97,000-word file fast.
- `mermaid.min.js`, `bridge.js` and the fonts ship in `assets/web/`, are copied to `web/` in the document directory on first launch, and are referenced by relative file URLs. WebView props along the lines of `originWhitelist={['file://*']}`, `allowFileAccess`, `allowFileAccessFromFileURLs`; check the current react-native-webview docs for the exact flags.
- Mermaid runs only on pages containing `pre.mermaid`, with `mermaid.initialize({ startOnLoad: false, theme: 'base', themeVariables: … })` fed from the tokens.

### 9.3 Bridge protocol (`src/render/bridge.ts`)

```ts
export type ToWeb =
  | { type: 'setTheme'; scheme: 'dark' | 'light'; vars: Record<string, string> }
  | { type: 'reveal'; anchor?: string; line?: number; terms: string[] }
  | { type: 'scrollToAnchor'; anchor: string }
  | { type: 'find'; query: string }
  | { type: 'findStep'; dir: 1 | -1 }
  | { type: 'findClear' }
  | { type: 'applyHighlights'; items: { id: number; anchor: string; quote: string }[] };

export type FromWeb =
  | { type: 'ready'; headings: { level: number; text: string; anchor: string }[] }
  | { type: 'openNote'; path: string; anchor?: string }
  | { type: 'openExternal'; url: string }
  | { type: 'progress'; pct: number; anchor: string }
  | { type: 'findResult'; count: number; index: number }
  | { type: 'selection'; anchor: string; line: number; quote: string };
```

Messages travel as JSON strings. Validate `FromWeb` with zod and ignore unknown types.

### 9.4 Reader features

- **Contents** sheet built from `ready.headings`; tapping sends `scrollToAnchor`.
- **Find in note** in the top bar (`find`, `findStep`, `findClear`), showing "3 / 12".
- **Bookmarks**: toolbar button saves the current section anchor.
- **Highlights**: react-native-webview's `menuItems` adds "Highlight" to the text-selection menu; the bridge's `selection` message is saved; `applyHighlights` restores them on load.
- **Progress**: `progress` at most once per second → `progress` table; reopening resumes at `last_anchor`.
- **Backlinks** (Phase 2): a native section under the WebView listing files whose links point here.
- Header: title, MonoLabel path, StatusPill (frontmatter status), private pill when private.

### 9.5 Budget

Opening a cached note reaches first paint in ≤ 1.0 s on the F7, including the 97,000-word file.

---

## 10. Ask PrepVerse (on-device AI)

### 10.1 What runs on the POCO F7

| Tier | What | Download | Status on the F7 |
| --- | --- | --- | --- |
| 0 · Answer cards | SQLite FTS5 + **all-MiniLM-L6-v2** embeddings (384 dims, 254-token input) | ~91 MB | Always on. Shows Onkar's own answers with references; cannot invent anything. |
| 1 · Generator (default) | **Qwen3 1.7B**, quantized (8da4w), through React Native ExecuTorch | ~900 MB | Default, to be confirmed by the P0-T04 benchmark. |
| 1 · Alternatives | Qwen3 4B quantized (~2 GB, "Quality") · LFM2.5 1.2B quantized (~650 MB, "Fast") · Llama 3.2 3B SpinQuant (~1.8 GB) | — | Benchmarked at P0-T04; selectable in Settings › Models. |
| 2 · Optional GPU model | **Gemma 4 E2B** through LiteRT-LM (Kotlin module) | 2,583 MB | Optional task P2-T09. |
| Gemini Nano | ML Kit GenAI Prompt API through Android's AICore | none (system model) | **Not supported on the base POCO F7** → hidden. Optional task P2-T10 (§10.10). |

The F7's 12 GB of RAM leaves room for the 2 GB-class models; the benchmark decides the default on speed, not on memory.

### 10.2 Model catalog (`src/ai/catalog.ts`)

```ts
export interface CatalogEntry {
  id: string; label: string;
  kind: 'embedder' | 'generator' | 'stt' | 'tts';
  runtime: 'executorch' | 'litertlm' | 'mlkit';
  sizeMB: number; license: string; note?: string; isDefault?: boolean;
  source: { executorch?: string; url?: string };   // map to the installed library's model API inside the provider
}

export const CATALOG: CatalogEntry[] = [
  { id: 'minilm-l6',   label: 'all-MiniLM-L6-v2 · search', kind: 'embedder',  runtime: 'executorch', sizeMB: 91,   license: 'Apache-2.0', isDefault: true, source: { executorch: 'ALL_MINILM_L6_V2' } },
  { id: 'qwen3-1.7b',  label: 'Qwen3 1.7B · balanced',     kind: 'generator', runtime: 'executorch', sizeMB: 900,  license: 'Apache-2.0', isDefault: true, source: { executorch: 'QWEN3_1_7B_QUANTIZED' } },
  { id: 'qwen3-4b',    label: 'Qwen3 4B · quality',        kind: 'generator', runtime: 'executorch', sizeMB: 2000, license: 'Apache-2.0', source: { executorch: 'QWEN3_4B_QUANTIZED' } },
  { id: 'lfm2.5-1.2b', label: 'LFM2.5 1.2B · fast',        kind: 'generator', runtime: 'executorch', sizeMB: 650,  license: 'LFM Open License 1.0', source: { executorch: 'LFM2_5_1_2B_INSTRUCT_QUANTIZED' } },
  { id: 'llama3.2-3b', label: 'Llama 3.2 3B',              kind: 'generator', runtime: 'executorch', sizeMB: 1800, license: 'Llama 3.2 Community License', source: { executorch: 'LLAMA3_2_3B_SPINQUANT' } },
  { id: 'gemma4-e2b',  label: 'Gemma 4 E2B · GPU',         kind: 'generator', runtime: 'litertlm',   sizeMB: 2583, license: 'Apache-2.0', note: 'needs modules/native-llm (P2-T09)', source: { url: 'Gemma 4 E2B .litertlm from the LiteRT community on Hugging Face' } },
  { id: 'gemini-nano', label: 'Gemini Nano · system',      kind: 'generator', runtime: 'mlkit',      sizeMB: 0,    license: 'ML Kit GenAI terms', note: 'supported phones only (P2-T10)', source: {} },
  // Phase 4: speech-to-text (Whisper) and text-to-speech (Kokoro) entries, sizes filled in from the library docs
];
```

The `executorch` strings are the constant names in React Native ExecuTorch's docs; newer versions also offer a `models` registry (e.g. `models.llm.…`). Use whichever the installed version documents (R10).

### 10.3 Providers and lifecycle

- `ExecuTorchEmbedder` wraps `TextEmbeddingsModule` (the non-hook API) and returns a `Float32Array(384)`.
- `ExecuTorchGenerator` wraps the library's non-hook LLM module with token streaming and interrupt.
- `LiteRtGenerator` (P2-T09) and `GeminiNanoGenerator` (P2-T10) call `modules/native-llm`.
- At startup: `setTelemetryEnabled(false)` (R4).
- The embedder loads on first use and stays loaded while the app is in the foreground. The generator loads on the first Ask, unloads after 5 minutes idle or when the app goes to the background, and only one generator is in memory at a time.

### 10.4 Retrieval (`src/ai/retrieval.ts`)

1. Embed the question.
2. Candidate lists: vector KNN (k = 40), keyword (40), trigram (20, only for code-like questions).
3. Fuse with RRF (§8.3); meta excluded; private per the switch; `qa` boost × 1.3.
4. Expand: a `qa` chunk brings its card's full answer (plain text, up to 350 words); a `text` chunk may bring the next chunk of the same section if the budget allows.
5. Pick up to 5 notes, at most 2 per file, within the generator's note budget (1,400 tokens by default; 2,000 for Gemini Nano's ~4,000-token window). Estimate tokens as words × 1.35.
6. Tier 0 shows the top 3 as Answer cards straight away (question, short answer or first 60 words, MonoLabel reference).
7. If a generator is ready, build the prompt (§10.5) and stream the answer under the cards.

### 10.5 Prompt (`src/ai/prompt.ts`)

```text
SYSTEM
You are PrepVerse, a study assistant. You answer only from the numbered notes provided.
Rules:
1. Use only facts stated in the notes. No outside knowledge.
2. End every sentence with the note numbers it came from, like [1] or [2][3].
3. If the notes do not answer the question, reply with exactly: NOT_IN_NOTES
4. Answer in at most 120 words unless the user asks for more detail.
5. Write so the answer can be said out loud in an interview.

USER
Notes:
[1] 03-NodeJS › 06-mnc-frequently-asked.md › Q2: Explain the event loop phases in order
<note text>

[2] <path › heading>
<note text>

Question: <the user's question>
```

- Generation settings: temperature 0.2, at most 320 new tokens, stop early when the output starts with `NOT_IN_NOTES`.
- Qwen3 models: use non-thinking mode for Ask (append ` /no_think` to the user turn, or the runtime's option if it has one). Verify at P2-T04.

### 10.6 Citations and "not in your notes" (`src/ai/citations.ts`, pure)

- Parse `[n]`, `[n][m]` and `[n, m]`. A citation is valid only if 1 ≤ n ≤ number of notes. Drop invalid ones.
- Valid citations become chips; a chip opens the reader at that note's anchor and line.
- If the text starts with `NOT_IN_NOTES` or has no valid citation: show "Not in your notes yet", keep the Tier 0 cards, and add the question to the gap list.
- If fewer than half the sentences carry a citation, show a muted line: "Some sentences have no source."
- Save to `ask_messages` with `citations` as JSON `[{ n, path, anchor, line }]`.

### 10.7 Gap list

Ask tab › **Gaps**: questions the notes could not answer, newest first, with **Copy as markdown** (share sheet) and **Mark resolved**. Nothing is ever written to the repo (R3); Onkar adds the notes himself, and the next sync answers them.

### 10.8 Model manager (Settings › Models)

- One row per catalog entry: size, licence, state (not downloaded · downloading x% · ready · not supported on this phone), and Download, Delete, Set default, Benchmark.
- Downloads run on Wi-Fi unless the user confirms mobile data, and only after checking free space (size × 1.2).
- ExecuTorch models: the library downloads and caches them; show its progress. LiteRT model: resumable download with `expo-file-system` into `models/`.
- Benchmark: a fixed prompt (one 300-word note plus a question) → time to first token and tokens per second, stored per model and shown in the row.

### 10.9 Evaluation (`eval/ask-eval.json`, `app/dev/eval.tsx`)

Twenty paraphrased questions whose answers exist in the repo, plus two that do not:

| id | Question (as typed) | Expected file | Expected question in that file |
| --- | --- | --- | --- |
| e01 | How do debounce and throttle differ, and how would I code them? | 01-JavaScript/04-mnc-frequently-asked.md | Implement debounce and throttle |
| e02 | Difference between a deep copy and a shallow copy in JS | 01-JavaScript/04-mnc-frequently-asked.md | What is the difference between deep copy and shallow copy? |
| e03 | Write a once() helper that only runs a function the first time | 01-JavaScript/04-mnc-frequently-asked.md | Create a function that runs only once |
| e04 | Why pick TypeScript over plain JavaScript? | 02-TypeScript/06-mnc-frequently-asked.md | What is TypeScript and why use it over JavaScript? |
| e05 | How do conditional types work in TS? | 02-TypeScript/06-mnc-frequently-asked.md | What are conditional types? |
| e06 | How would I build Pick<T, K> myself? | 02-TypeScript/06-mnc-frequently-asked.md | Implement Pick<T, K> from scratch |
| e07 | Does Node.js run on a single thread? | 03-NodeJS/06-mnc-frequently-asked.md | Is Node.js single-threaded? Explain. |
| e08 | Worker threads or cluster mode: when do I use which? | 03-NodeJS/06-mnc-frequently-asked.md | When would you use Worker Threads vs Cluster mode? |
| e09 | How should a Node app deal with uncaught exceptions and unhandled rejections? | 03-NodeJS/06-mnc-frequently-asked.md | How do you handle uncaught exceptions and unhandled rejections? |
| e10 | CommonJS versus ES modules in Node | 03-NodeJS/06-mnc-frequently-asked.md | CommonJS vs ES Modules? |
| e11 | useRef vs useState: what's the difference? | 04-React/06-mnc-frequently-asked.md | What is the difference between useRef and useState? |
| e12 | When should I reach for useTransition? | 04-React/06-mnc-frequently-asked.md | What is useTransition? When to use it? |
| e13 | How do you do code splitting in a React app? | 04-React/06-mnc-frequently-asked.md | What is code splitting? How to implement in React? |
| e14 | How does createAsyncThunk track loading and error state? | 05-Redux/03-mnc-frequently-asked.md | What is createAsyncThunk? How does it handle loading states? |
| e15 | Why does Redux insist on immutable updates? | 05-Redux/03-mnc-frequently-asked.md | Why is immutability important in Redux? |
| e16 | Strategies for invalidating a cache | 07-System-Design/04-mnc-frequently-asked.md | How do you handle cache invalidation? |
| e17 | Explain eventual consistency | 07-System-Design/04-mnc-frequently-asked.md | What is eventual consistency? |
| e18 | How do I find a cycle in a linked list? | 08-DSA/11-mnc-frequently-asked.md | Detect cycle in a linked list |
| e19 | Best way to split documents into chunks for RAG | 09-Agentic-AI/03-mnc-frequently-asked.md | How do you chunk documents for RAG? |
| e20 | What is LangGraph used for? | 09-Agentic-AI/03-mnc-frequently-asked.md | What is LangGraph? |
| n01 | How does Flutter rebuild its widget tree? | — | must return NOT_IN_NOTES (no Flutter notes in the repo) |
| n02 | Explain Rust's borrow checker | — | must return NOT_IN_NOTES |

Store it as JSON (`{ id, q, expectPath?, expectQuestion?, expect? }`). The eval screen reports per item: retrieved top-5 paths, whether the expected file is among them, citation validity, time to first token and total time; it can share the results as `eval/results-<date>.json`.

**Gate 2 targets:** expected file in the top 5 for ≥ 18 of 20; every generated answer has ≥ 1 valid citation and no invalid ones; both negatives return `NOT_IN_NOTES`.

### 10.10 Gemini Nano: how to add it, and why it stays off on the F7

- Gemini Nano is reached through the **ML Kit GenAI Prompt API**, which talks to Android's **AICore** system service. Apps don't ship the model.
- Google's Prompt API device list includes POCO F7 Ultra, F8 Pro, F8 Ultra, X7 Pro and X8 Pro (Gemini Nano 2) and POCO F9 Pro and X8 Pro Max (Gemini Nano 4). **The base POCO F7 is not on it**, so `checkStatus()` returns `UNAVAILABLE` on Onkar's phone.
- Limits from the docs: input plus output must fit the context window (about 4,000 tokens; query it with `getTokenLimit()`); AICore enforces a per-app quota; it is meant for foreground use (background calls can fail with `BACKGROUND_USE_BLOCKED`); it does not run on unlocked bootloaders; minSdk 26 and Kotlin 2.0+.

Steps for P2-T10 (optional; worth it only to have the code path ready for a supported phone):

1. Create the shared local module once: `npx create-expo-module@latest --local`, named `native-llm` (Android, Kotlin).
2. In `modules/native-llm/android/build.gradle`: `implementation("com.google.mlkit:genai-prompt:1.0.0")` (use the newest version the docs list).
3. Kotlin, Expo Modules API (sketch; check every name against the docs):

```kotlin
private val nano by lazy { Generation.getClient() }

Events("nanoToken", "nanoDownload")

AsyncFunction("nanoStatus") Coroutine { ->
  when (nano.checkStatus()) {
    FeatureStatus.AVAILABLE -> "available"
    FeatureStatus.DOWNLOADABLE -> "downloadable"
    FeatureStatus.DOWNLOADING -> "downloading"
    else -> "unavailable"
  }
}

AsyncFunction("nanoDownload") Coroutine { ->
  nano.download().collect { status ->
    // map DownloadStarted / DownloadProgress(totalBytesDownloaded) / DownloadCompleted / DownloadFailed
    sendEvent("nanoDownload", mapOf("state" to status.javaClass.simpleName))
  }
}

AsyncFunction("nanoWarmup") Coroutine { -> nano.warmup() }

AsyncFunction("nanoGenerate") Coroutine { prompt: String ->
  val out = StringBuilder()
  // generateContentStream streams chunks; use the request overload if you need temperature / topK
  nano.generateContentStream(prompt).collect { chunk ->
    val t = chunk.candidates[0].text
    out.append(t)
    sendEvent("nanoToken", mapOf("t" to t))
  }
  out.toString()
}
```

4. TypeScript: `GeminiNanoGenerator implements Generator`; `isAvailable()` is `status === 'available'`; `contextTokens = 4000`; `load()` calls `nanoWarmup()`.
5. Settings › Models lists Gemini Nano only when the status is not `unavailable`; otherwise the row reads "Not supported on this phone". Nothing else in the app changes.
6. On the F7 the only test is that `nanoStatus()` returns `unavailable` without crashing.

### 10.11 Gemma 4 E2B through LiteRT-LM (optional GPU model, P2-T09)

1. Same `native-llm` module. Dependency: `implementation("com.google.ai.edge.litertlm:litertlm-android:<exact version>")` (the docs show `latest.release`; pin a real version).
2. The module's config plugin adds `<uses-native-library android:name="libOpenCL.so" android:required="false"/>` inside `<application>` for the GPU backend.
3. Kotlin sketch:

```kotlin
val config = EngineConfig(modelPath = path, backend = Backend.GPU(), cacheDir = context.cacheDir.path)
val engine = Engine(config)
engine.initialize()                      // can take up to ~10 s: run on Dispatchers.IO
engine.createConversation().use { conversation ->
  conversation.sendMessageAsync(prompt).collect { part ->
    sendEvent("litertToken", mapOf("t" to part.toString()))   // check the emitted type in the docs
  }
}
engine.close()                           // on unload
```

4. Model: the Gemma 4 E2B `.litertlm` file (2,583 MB) from the LiteRT community on Hugging Face, downloaded by the model manager into `models/`.
5. Use it only if the ExecuTorch models are too slow or too weak in the P0-T04 and P2-T08 measurements. If GPU initialisation fails, retry with `Backend.CPU()`.

---

## 11. Review loop (Phase 3)

### 11.1 Scheduler (`src/review/scheduler.ts`, pure wrapper over ts-fsrs)

```ts
import { fsrs, createEmptyCard, Rating } from 'ts-fsrs';

export const scheduler = fsrs({
  request_retention: 0.9,
  maximum_interval: 365,      // interview-prep horizon, not decades
  enable_fuzz: true,
  enable_short_term: true,
});
// new card: createEmptyCard(now)
// preview all four outcomes: scheduler.repeat(card, now)
// apply one rating:          const { card: next, log } = scheduler.next(card, now, Rating.Good)
```

Persist `next` into `card_state` and `log` (as JSON) into `review_log` in one transaction. Keep the previous state in memory so the last rating can be undone.

### 11.2 Queue (`src/review/queue.ts`)

- Due = `card_state.due <= now`, active cards only, private cards only while the switch is on.
- Order: overdue (oldest first) → learning and relearning → new.
- New cards per day: 15 by default (Settings). New-card order: files whose frontmatter `next_review` ≤ today first, then folder number, then line.
- Cap: 150 reviews a day. Optional session filters: one domain, one company file, a difficulty.

### 11.3 Session

- Front: question, difficulty Tag, **Where asked** line, MonoLabel reference.
- **Show answer**: the short answer first when there is one; **Full answer** opens the rendered answer (same render pipeline, fragment mode).
- Ratings Again · Hard · Good · Easy, each labelled with its next interval from `scheduler.repeat()` (for example "10m · 1d · 3d · 7d").
- A "12 / 40" counter in the style of the portfolio's HeroDeck, and Undo for the last rating.

### 11.4 Streak and XP (`src/review/streak.ts`, `xp.ts`, pure)

- Day key: the local date in Asia/Kolkata, `YYYY-MM-DD`.
- A day counts when it has at least one study action: rating a card, reading a note for 2+ minutes, or getting an Ask answer.
- Current streak: consecutive counted days ending today, or ending yesterday when today has no action yet ("keep it alive"). Best streak is stored.
- XP: Good or Easy +3, Again or Hard +1, first read of a note to 80% on a day +5, Ask answer +1, drill +5. Totals live in `activity`.
- Tests: rollover at midnight IST, gaps, best streak, no double award.

### 11.5 Where it shows

- **Today:** streak and XP (CountUp), due count with **Start review**, a 26-week heatmap from `activity`.
- **Library:** a ring per domain = retained cards (stability ≥ 21 days) ÷ active cards, beside frontmatter status counts.
- **Widget, "Question of the day":** one due, non-private card's question; tap opens Review on that card; "All caught up" when nothing is due; refreshes daily and after a session. Never private content (R5).
- **Reminder:** a local notification at a chosen time (default 20:30), only if the day has no study action yet. Generic text ("12 cards due"), never note content.

---

## 12. Practice and explore (Phase 4)

| Feature | Spec |
| --- | --- |
| Explain drill | Pick a card → record up to 90 s with `expo-audio` → transcribe on-device with Whisper (React Native ExecuTorch speech-to-text; benchmark the base and small English models) → compare with key points. Key points (`src/practice/keypoints.ts`, pure) = bold phrases, list-item lead phrases, 30-sec-answer sentences and keyword-flow items. A point is covered if its keywords appear in the transcript or its embedding similarity with a transcript sentence is ≥ 0.6. Show covered and missed points and a score; +5 XP. |
| Second-why probe | After a drill, ask a follow-up: the card's `follow_ups` first; otherwise the generator writes one "why?" question from the answer (rules as §10.5, output must be a single question). Answer by voice or text, repeat once, then summarise which follow-ups the notes cover (with citations) and which go to the gap list. |
| Quiz mode | From one note section the generator returns JSON `{ "questions": [{ "q": "…", "options": ["…","…","…","…"], "answer": 0, "why": "… [1]" }] }`. Validate with zod, retry once, never show unvalidated output. |
| STAR story builder | Local stories (`stories` table: title, Situation, Task, Action, Result, metrics, tags). Each becomes a local card (`source = 'local'`) in the review queue and goes into the JSON backup. |
| Interview-tomorrow pack | `/pack/[...path]`: pick a 12-Company file (needs the private switch on) → that file's cards (due first), the topic notes it links to, and the 10 weakest cards (most lapses) from its domains → a 45-minute timer and checklist. Needs only cards, so it can ship in Phase 3. |
| Weak-spot mode | The domain with the highest lapse rate over the last 14 days gets 60% of a session. |
| Knowledge graph | Nodes: files in topic folders (company and meta optional), coloured by domain. Edges from `links`: prereq solid, related dashed, body faint. Layout: per-folder clusters with a simple force simulation, computed once per index version and cached. `react-native-svg` rendering, pan and pinch with gesture-handler and reanimated, tap to open a note. |
| Graph algorithms (R7) | Onkar writes `bfs.ts` (ancestors over incoming prereq edges), `topoSort.ts` (order notes by prerequisites) and `detectCycle.ts` (return a cycle path). Claude adds fixture graphs and tests, then reviews. |
| Mission paths | Pick a target note → its prerequisite ancestors in topological order → a step list with progress and "I know this, skip". |
| Listen mode | Kokoro text-to-speech (React Native ExecuTorch) reads a section or a set of cards; code blocks become "code block skipped"; play, pause, next section, speed 0.8–1.5×. |
| Share-to-inbox (optional) | Accept text and links shared from other apps into an inbox; export it as markdown through the share sheet. Needs an Android intent filter (config plugin or a maintained library; check at task time). |
| Comic-book skin (later) | A third role map plus a display font in `tokens.ts`. No component changes. |

---

## 13. Theme and design system

### 13.1 Source

A port of the portfolio's two-tier token system from `t8887/portfolio`: `app/styles/tokens/_primitives.scss`, `app/styles/themes/_olive-dark.scss`, `app/styles/themes/_paper.scss` and `app/styles/tokens/_scales.scss`. Sizes use the portfolio's 390 px (mobile) end of each fluid range.

### 13.2 `src/theme/tokens.ts`

```ts
export const palette = {
  neutral50: '#f4f2e6', neutral100: '#eeebe5', neutral200: '#cfcac1', neutral400: '#9a948a',
  neutral500: '#6f6a62', neutral600: '#4d4840', neutral700: '#2e2b26', neutral800: '#201e1a',
  neutral850: '#1f1d19', neutral900: '#171613', neutral950: '#0f0e0c',
  lime200: '#e4e9a6', lime300: '#d8de8a', olive700: '#3b4320', olive900: '#23280f', olive950: '#23261a',
  white: '#ffffff',
} as const;

export interface Roles {
  scheme: 'dark' | 'light';
  bg: string; surface: string; surfaceRaised: string;
  text: string; textSoft: string; textMuted: string; textFaint: string;   // textFaint fails contrast: decoration and large text only
  border: string; borderStrong: string;
  accent: string; onAccent: string; brandOlive: string; onBrandOlive: string;
  focus: string; accentHover: string; accentTint: string; gridDot: string; shadow: string;
}

export const oliveDark: Roles = {
  scheme: 'dark',
  bg: palette.neutral950, surface: palette.neutral900, surfaceRaised: palette.neutral800,
  text: palette.neutral100, textSoft: palette.neutral200, textMuted: palette.neutral400, textFaint: palette.neutral500,
  border: palette.neutral700, borderStrong: palette.neutral600,
  accent: palette.lime300, onAccent: palette.olive900, brandOlive: palette.olive700, onBrandOlive: palette.neutral100,
  focus: palette.lime300, accentHover: palette.lime200,
  accentTint: 'rgba(216,222,138,0.12)', gridDot: 'rgba(238,235,229,0.06)', shadow: 'rgba(0,0,0,0.35)',
};

export const paper: Roles = {
  scheme: 'light',
  bg: palette.neutral50, surface: palette.neutral100, surfaceRaised: palette.white,
  text: palette.neutral950, textSoft: palette.neutral800, textMuted: palette.neutral600, textFaint: palette.neutral400,
  border: palette.neutral200, borderStrong: palette.neutral400,
  accent: palette.olive700, onAccent: palette.neutral50, brandOlive: palette.lime300, onBrandOlive: palette.olive900,
  focus: palette.olive700, accentHover: palette.olive900,
  accentTint: 'rgba(59,67,32,0.10)', gridDot: 'rgba(15,14,12,0.08)', shadow: 'rgba(15,14,12,0.12)',
};

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;
export const radius = { sm: 6, md: 10, lg: 16, pill: 999 } as const;
export const duration = { fast: 150, base: 300, slow: 500 } as const;
export const easeOut = [0.22, 1, 0.36, 1] as const;   // Easing.bezier(...easeOut)
export const fontSize = {
  tag: 11, label: 12, badge: 12, sm: 15, base: 16, metricLabel: 17, lead: 18,
  cardTitle: 24, listTitle: 24, wordmark: 24, title: 28, stat: 32, display: 44, metric: 56, sectionNumber: 88,
} as const;
export const fontFamily = {
  display: 'EBGaramond-SemiBold', displayRegular: 'EBGaramond-Regular',
  body: 'InstrumentSans-Regular', bodyMedium: 'InstrumentSans-Medium', bodySemibold: 'InstrumentSans-SemiBold',
  mono: 'GeistMono-Regular', monoMedium: 'GeistMono-Medium',
} as const;
export const sectionNumberOpacity = 0.06;
export const gridSpacing = 24;
```

### 13.3 Rules

- No hex outside `tokens.ts`: `scripts/check-tokens.ts` scans `app/` and `src/` for `/#[0-9a-f]{3,8}\b/i` and fails if it finds any outside that file.
- Theme setting: **System** (default), Dark, Light. System follows `useColorScheme()`. Status and navigation bars follow the theme.
- Respect the OS font scale; cap display and section-number sizes with `maxFontSizeMultiplier={1.3}`.
- Touch targets at least 48 dp; visible focus ring in `focus`; WCAG AA contrast for body text (never `textFaint`).

### 13.4 Fonts

Static TTFs (SIL Open Font License) in `assets/fonts/`: EB Garamond Regular and SemiBold; Instrument Sans Regular, Medium and SemiBold; Geist Mono Regular and Medium. Embed them with the `expo-font` config plugin. Use static weights because React Native on Android handles variable-font weights poorly.

### 13.5 Components (`src/ui`)

| Component | From the portfolio | Used for |
| --- | --- | --- |
| AppText | type roles | variants: display, title, cardTitle, lead, body, sm, label, mono |
| Button | Button | primary (accent fill) and ghost (accentTint on press) |
| Card | Card | surface, radius lg, border |
| MonoLabel | MonoLabel | file references (`folder › file › heading · line`), middle truncation |
| StatusPill | StatusPill | todo · draft · solid · mastered · active · private |
| Tag | Tag | domains, difficulty |
| SectionHeading | SectionHeading | Library folders: large faint number + title |
| Accordion | Accordion | collapsible blocks in native screens |
| CountUp | CountUp | streak, XP, counts |
| CardDeck | HeroDeck | review stack with an "n / N" counter |
| DotGrid | InteractiveDotGrid | static SVG dot pattern (24 px pitch) behind Today and Graph |
| Toast | Toast | sync results and errors |
| ProgressRing, Heatmap | new | Library rings, Today heatmap |
| Sheet, Chip, SearchField, EmptyState, ErrorState, Skeleton | new | shared building blocks |

---

## 14. Screens and navigation

### 14.1 Router tree

```text
app/_layout.tsx            fonts · ThemeProvider · DB open + migrations · telemetry off · splash until ready · send to /onboarding if never synced
app/onboarding.tsx         first sync
app/(tabs)/_layout.tsx     bottom tabs: Today · Library · Search · Ask · Review
app/(tabs)/index.tsx       Today
app/(tabs)/library.tsx     Library
app/(tabs)/search.tsx      Search
app/(tabs)/ask.tsx         Ask (+ Gaps segment)
app/(tabs)/review.tsx      Review (placeholder until Phase 3)
app/folder/[folder].tsx    files in one folder
app/note/[...path].tsx     Reader; params: anchor, line, q
app/pack/[...path].tsx     interview-tomorrow pack
app/drill/[cardId].tsx     explain drill + second-why probe (Phase 4)
app/graph.tsx              knowledge graph (Phase 4)
app/settings/*.tsx         index · sync · models · privacy · data · about
app/dev/*.tsx              ai-spike · db-spike · eval (only when __DEV__)
```

Deep links use the scheme `prepverse://` (for example `prepverse://note/03-NodeJS/06-mnc-frequently-asked.md?anchor=…`), used by the widget and notifications. Android Back closes sheets before leaving a screen.

### 14.2 Screens

| Screen | What it shows | Empty and error states |
| --- | --- | --- |
| Onboarding | Repo prefilled (`t8887/interview-practice` · `master`), **Download notes**, phase progress (§6.2), then **Open PrepVerse** | Offline → Retry. Rate limit → the time to retry. |
| Today | Continue reading, question of the day, last sync line; Phase 3 adds due count + Start review, streak, XP, heatmap | Never synced → onboarding |
| Library | One SectionHeading per folder (number, label, files, words), private pill, Phase 3 rings; Meta last | Switch off → private folders hidden, with one line saying so |
| Folder | Files: title, MonoLabel path, status pill, question count, read %, last opened | — |
| Reader | §9 | Missing render → **Re-render** |
| Search | SearchField (150 ms debounce), filter chips, hits (§8.5), recent searches, Phase 2 "By meaning" toggle | No hits → suggestions + **Ask instead** |
| Ask | Threads, composer, Answer cards (Tier 0), streamed answer with citation chips, model name and speed; Gaps segment | No generator → Tier 0 only + **Download a model** |
| Review | CardDeck session (§11.3) | Nothing due → "All caught up" + next due time |
| Settings | Theme · Private folders · Sync · Models · Data (export, import, erase) · About (versions, parse report, re-index, licences) | — |

---

## 15. Settings, privacy and data

- **Settings** (zustand persisted with MMKV): `theme` ('system' | 'dark' | 'light'), `showPrivate` (true), `autoSyncWifi` (true), `newCardsPerDay` (15), `reminderTime` ('20:30' or null), `defaultGenerator` (catalog id), `includeMeta` (false), `allowMobileDataDownloads` (false).
- **Private switch**: when off, private rows are filtered in every query — Library, Search, Ask retrieval, Review queue, graph. Widgets and notifications never include private content, whatever the switch says.
- **Backup export** writes `prepverse-backup-YYYY-MM-DD.json` through the share sheet. It holds progress, review history, bookmarks, highlights, gaps, activity, stories, Ask threads and settings, validated by a zod `Backup` schema with `version: 1` and `contentCommit`. It may contain quotes from private notes (highlights, Ask answers); the export screen says so before saving.
- **Import** validates with zod, shows counts, then replaces local progress. Cards whose ids no longer exist are kept as inactive history.
- **Erase progress** requires typing `RESET`.
- **Licences** screen: libraries, model licences (Apache-2.0 for Qwen3, Gemma 4 and MiniLM; LFM Open License 1.0; Llama 3.2 Community License) and fonts (OFL).

---

## 16. Quality

### 16.1 Unit tests (Jest)

| Area | Must cover |
| --- | --- |
| `content/questions` | Every §3.4 pattern from fixtures; block-end rules; one-line and multi-line `<details>`; difficulty tag; `LN` series; empty answers; fences inside lists and inside `<details>` |
| `content/slug` | Parity: parser anchors equal reader heading ids for every fixture file |
| `content/links` | Relative paths, `../`, `#fragments`, wikilinks, prereq and related kinds, unresolved warnings |
| `content/chunker` | One chunk per question block; 80–220-word text chunks; no split inside fences, tables or `<details>`; correct line ranges |
| `sync/tar` | PAX path, global-header comment, ustar prefix, padding, end blocks |
| `sync/diff` | Added, modified, removed; > 40 changes → full sync; truncated tree → local blob SHA |
| `sync/github` | Rate-limit headers, retries and errors with mocked `fetch` |
| `search/query` | Fuzzed input with every special character never produces an FTS syntax error; prefix; OR fallback |
| `search` SQL (Node, `better-sqlite3`) | Keyword, trigram and vector lists; filters; RRF order |
| `ai/prompt`, `ai/citations` | Budget fitting; `[n]`, `[n][m]`, `[n, m]`; invalid numbers dropped; `NOT_IN_NOTES` |
| `review` | Scheduler wrapper; queue order; streak rollover at midnight IST; no double XP |
| `render` | Sanitiser drops `<script>`, `on*` and `javascript:`; `data-line` present; tables wrapped; Mermaid passed through |

### 16.2 Fixtures

- Committed excerpts (≤ 60 lines each) live in `test/fixtures/excerpts/`, taken **only from non-private folders**: `03-NodeJS/06-mnc-frequently-asked.md` (QH, blockquote answer, Where asked, Follow-up), `10-Interview-Prep/02-managerial-technical-round-prep.md` (LN, blockquote answer, keyword flow, follow-up traps), `07-System-Design/in-depth/01-networking-basics.md` (QB without a number, plain `A:`), `05-Redux/01-redux-toolkit-fundamentals.md` (HQ), `01-JavaScript/02-advanced-senior-level.md` (Prerequisites and Related links), `03-NodeJS/01-event-loop.md` (Mermaid).
- Patterns that only appear in private folders (QD with `<details>`, `#### Q:` with Interview tip, structured `30-sec answer` blocks) get **synthetic** fixtures that copy the structure, not the text.
- `scripts/fetch-fixtures.ts` downloads full files at commit `7b0b69e` into `test/fixtures/full/` (git-ignored) for local-only regression runs.

### 16.3 Budgets on the POCO F7

| Metric | Target |
| --- | --- |
| Cold start to interactive (after the first sync) | ≤ 2.0 s |
| First sync + index + render on Wi-Fi, without embeddings | ≤ 2 min |
| Embedding every chunk (foreground) | ≤ 5 min |
| Keyword search p95 | ≤ 150 ms |
| Cached note to first paint | ≤ 1.0 s |
| Ask Answer cards (Tier 0) | ≤ 400 ms |
| Ask first token (default generator) | ≤ 2.5 s |

These are targets to measure, not promises. If one is unrealistic, record the measured number and the new target in `docs/DECISIONS.md`.

### 16.4 Accessibility, errors, logging

- Icon buttons have labels; Search, Reader and Review work with TalkBack; touch targets ≥ 48 dp; status is never shown by colour alone.
- User-facing errors use ErrorState or Toast with a Retry.
- `src/utils/log.ts` records codes, counts and timings only, never note text (R5). A dev-only screen shows the last 200 log lines.

---

## 17. Build, run and release (Windows + POCO F7)

### 17.1 One-time setup

- Install Node.js LTS (20 or newer; ts-fsrs needs ≥ 20), Git, and Android Studio with the Android SDK, Platform-Tools and its bundled JDK. Set `ANDROID_HOME` and add `platform-tools` to `PATH`.
- Keep the project path short (for example `C:\dev\prepverse-android`) to avoid Windows path-length errors in native builds.
- POCO F7: Settings › About phone › tap **OS version** 7 times; then Settings › Additional settings › Developer options → turn on **USB debugging** and **Install via USB** (HyperOS may ask you to sign in to a Mi account for the second one). Connect by USB, accept the prompt, check `adb devices`.

### 17.2 Create and run (P0-T01)

```bash
npx create-expo-app@latest prepverse-android --template default@sdk-58   # or the current SDK template
cd prepverse-android
npx expo install expo-dev-client expo-router expo-sqlite expo-file-system expo-secure-store expo-font
npx expo run:android --device      # builds the development client and installs it on the F7
```

Day to day: `npx expo start --dev-client` and open the app on the phone. Rebuild with `npx expo run:android --device` after adding native packages or changing config plugins.

### 17.3 Release APK (sideload)

1. Create a keystore once: `keytool -genkeypair -v -storetype PKCS12 -keystore prepverse.keystore -alias prepverse -keyalg RSA -keysize 2048 -validity 10000`. Keep it outside the repo; put its path and passwords in a git-ignored `gradle.properties` or environment variables.
2. Build: `npx expo prebuild -p android`, then `cd android` and `gradlew.bat assembleRelease`. The APK lands in `android/app/build/outputs/apk/release/`.
3. Upload the APK to the app repo's GitHub Releases and install it on the phone.
4. Models are never bundled; they download inside the app, so the APK stays small.

The EAS free plan can also build in the cloud within its monthly quota; local Gradle builds have no quota.

---

## 18. Task backlog

Each task lists the spec sections to read, what to do, the tests to write first, and how to accept it on the phone. Weeks assume about 6 hours a week and are rough.

### Phase 0 · Spikes (week 1) — Gate 0: the F7 runs a model at a usable speed, and the parser handles every Q&A pattern

| ID | Task | Read | Do | Tests | Accept |
| --- | --- | --- | --- | --- | --- |
| P0-T01 | Scaffold | §4.1, §4.2, §17.2, §20 | Expo app (SDK 58, TypeScript strict, Expo Router), folder layout, ESLint + Prettier, Jest (`jest-expo`), scripts `typecheck` `lint` `test` `check:tokens` `parse:repo`, `docs/DECISIONS.md` and `docs/STATE.md`, `app.json` (name PrepVerse, scheme `prepverse`, package `com.t8887.prepverse`), `expo-build-properties` with Android `minSdkVersion` 26 (React Native ExecuTorch and ML Kit need it) | one smoke test | `npm run typecheck && npm run lint && npm test` pass; `npx expo run:android --device` opens a screen on the F7 |
| P0-T02 | Theme foundation | §13 | `tokens.ts`, ThemeProvider (System/Dark/Light), embedded fonts, AppText, Button, Card, MonoLabel, StatusPill, Tag, SectionHeading, a dev kitchen-sink screen, `scripts/check-tokens.ts` | check-tokens catches a planted hex | Both themes render every component; `npm run check:tokens` passes |
| P0-T03 | Parser + parse CLI | §3, §7, §16.1–16.2 | `src/content/*`, fixtures, `npm run parse:repo -- <path to a local clone>` | content rows of §16.1 | On a clone of `master`: totals within ±5% of §3.4, ≥ 98% of question blocks have answers, no crash on any of the 142 files; summary pasted into `docs/STATE.md` |
| P0-T04 | On-device AI spike | §10.1–10.3 | Install React Native ExecuTorch (worklets version range, Babel plugin last), telemetry off; `app/dev/ai-spike.tsx`: embed 100 sample chunks with MiniLM (ms per chunk); Qwen3 1.7B, Qwen3 4B and LFM2.5 1.2B on a fixed prompt (time to first token, tokens per second); unload between runs | — | Numbers and the chosen default generator recorded in `docs/DECISIONS.md` (D-009); three load/unload cycles without a crash |
| P0-T05 | Database spike | §5 | Open the DB, load sqlite-vec, run `001_init.sql`; `app/dev/db-spike.tsx` shows `sqlite_version()`, a porter FTS query, a trigram query and a vec0 KNN query | — | All four work on the F7; `sqlite_version()` ≥ 3.34 |

**Gate 0 review:** Onkar reads the parse report and the AI numbers; adjust §10.1 and §7.2 if needed.

### Phase 1 · Read and search (weeks 2–4) — Gate 1: any answer found offline in under 2 s, opening at the right line

| ID | Task | Read | Do | Tests | Accept |
| --- | --- | --- | --- | --- | --- |
| P1-T01 | DB layer | §4.5, §5 | `Db` interface, `expoDb` (mutex, transactions, extension load), `nodeDb` for tests, migration runner, repositories (meta, files, sections, chunks, cards, links) | migrations are idempotent; repository CRUD in Node | Cold start opens the DB and runs migrations |
| P1-T02 | GitHub client | §6.1, §6.5 | `getCommitSha`, `downloadTarball`, `getTree`, `getRaw`; headers; rate-limit parsing; retry with backoff; optional token from secure store | mocked `fetch`: 200, 403 rate limit, 404, network error | — |
| P1-T03 | First sync | §6.2, §6.4 | Tarball → pako → tar reader → include/exclude → `content.tmp` swap; tree call for blob SHAs; progress events | tar reader (git-archive fixture); include/exclude | First sync on the F7 writes all 142 files |
| P1-T04 | Indexer | §5 (re-indexing), §7 | Background loop yielding between files; one transaction per file; FTS rows; card upsert and `active`; links; warnings; progress; Re-index button | indexer over fixtures in Node | Full index on the F7; chunk count, card count, total time and the 97,000-word file's parse time in `docs/STATE.md` |
| P1-T05 | Incremental + background sync | §6.3, §6.6 | Tree diff, raw downloads (4 in parallel), re-index changed, delete removed, > 40 → full; daily background task on Wi-Fi; pull-to-refresh; Settings › Sync | diff logic with fixture trees | Push a small edit to the content repo → pull-to-refresh shows "1 updated" and the reader shows the change |
| P1-T06 | Render cache | §9.1 | markdown-it pipeline and plugins → `render/<blobSha>.html` during indexing | slug parity, sanitiser, `data-line`, table wrap | — |
| P1-T07 | Reader | §9.2–9.4 | WebView screen, template and theme variables, assets copied to `web/`, bridge (zod), reveal, contents sheet, internal and external links, progress and resume, Mermaid, Watch cards | bridge message validation | The 97,000-word file reaches first paint in ≤ 1 s; Mermaid renders in both themes; a relative link opens its target at the anchor |
| P1-T08 | Library and Folder | §14.2 | Numbered SectionHeadings, counts, private pills and switch filtering, Meta last; folder file rows | — | Every file is two taps from Library |
| P1-T09 | Search service | §8 | Query builders, SQL lists, RRF, boosts, filters, grouping, paging, timing log | §16.1 search rows | p95 ≤ 150 ms for 20 sample queries on the F7 |
| P1-T10 | Search screen | §8.5–8.6, §14.2 | Debounced input, chips, rows with MonoLabel and highlighted snippet, recent searches, jump into the reader | — | **Gate 1 demo:** 10 known answers found offline in under 2 s each, opening at the right line with the terms highlighted |
| P1-T11 | Onboarding, Today v1, Settings v1 | §14.2, §15 | Onboarding flow; Today (continue reading, question of the day, last sync); Settings (theme, private folders, sync, about with parse report and re-index) | — | Fresh install → onboarding → synced Library |
| P1-T12 | Find, bookmarks, highlights | §9.4 | Find bar, bookmarks list, highlights through `menuItems` | — | A highlight survives an app restart and a re-sync of an unchanged file |

### Phase 2 · Ask PrepVerse (weeks 5–7) — Gate 2: the §10.9 targets

| ID | Task | Read | Do | Tests | Accept |
| --- | --- | --- | --- | --- | --- |
| P2-T01 | Embedding pipeline | §7.3, §10.3 | `ExecuTorchEmbedder`; foreground job embeds `embedded = 0` chunks in batches of 32 into `chunk_vec`; progress in Settings › Models; pauses in background, resumes | batching and resume logic with a fake embedder | Every chunk embedded on the F7, time recorded; a re-sync embeds only changed chunks |
| P2-T02 | Meaning search | §8.2–8.3 | Vector list in the search service; "By meaning" toggle | RRF with three lists | — |
| P2-T03 | Retrieval + Answer cards | §10.4 | `retrieval.ts`; Tier 0 cards in Ask | budget, max 2 per file, meta excluded, private filter | Cards appear in ≤ 400 ms |
| P2-T04 | Generator provider | §10.3, §10.5 | `ExecuTorchGenerator`: streaming, stop, idle unload; Qwen3 non-thinking mode | — | A streamed answer within the first-token budget |
| P2-T05 | Prompt, citations, gaps | §10.5–10.7 | `prompt.ts`, `citations.ts`, the `NOT_IN_NOTES` path, gap list | §16.1 ai rows | — |
| P2-T06 | Ask screen | §14.2 | Threads, composer, cards + streamed answer, citation chips into the reader, copy, model and speed line, Gaps segment | — | A citation chip opens the cited note at the cited line |
| P2-T07 | Model manager | §10.8 | Catalog rows, Wi-Fi rule and space check, progress, delete, set default, benchmark | — | Download, benchmark and delete one generator on the F7 |
| P2-T08 | Eval | §10.9 | `eval/ask-eval.json`, dev eval screen, shareable results | — | Gate 2 targets met, or a DECISIONS entry with the gap and the fix plan |
| P2-T09 | *(optional)* Gemma 4 E2B via LiteRT-LM | §10.11 | Kotlin `native-llm` module, GPU backend, model download, `LiteRtGenerator` | — | Gemma 4 E2B answers the eval set on the F7; numbers recorded |
| P2-T10 | *(optional)* Gemini Nano provider | §10.10 | ML Kit Prompt API in `native-llm`, `GeminiNanoGenerator`, status-gated row in Models | — | On the F7, Models shows "Not supported on this phone" with no crash |
| P2-T11 | Backlinks and related notes | §9.4 | Backlinks from `links`; "Related by meaning": the 5 closest notes by their best-matching chunks | — | Both lists appear under every note |

### Phase 3 · Review loop (weeks 8–10) — Gate 3: seven days of review in a row

| ID | Task | Read | Accept |
| --- | --- | --- | --- |
| P3-T01 | Scheduler and queue (tests first) | §11.1–11.2 | Queue order and limits match §11.2 in tests |
| P3-T02 | Review screen | §11.3 | A full session with undo on the F7 |
| P3-T03 | Streak, XP, heatmap (tests first) | §11.4–11.5 | Rollover tests pass; Today shows streak, XP and heatmap |
| P3-T04 | Progress rings | §11.5 | Rings match a manual count for one domain |
| P3-T05 | Interview-tomorrow pack | §12 | A pack for one company file with a 45-minute timer |
| P3-T06 | Question-of-the-day widget | §11.5 | Widget on the home screen; never shows private content |
| P3-T07 | Reminder notification | §11.5 | Fires only on days without a study action |
| P3-T08 | Backup export and import | §15 | Export → erase → import restores the same counts |

### Phase 4 · Practice and explore (weeks 11–16)

| ID | Task | Read | Note |
| --- | --- | --- | --- |
| P4-T01 | Graph algorithms | §12, R7 | **Onkar writes the bodies.** Claude adds signatures and fixture graphs first, tests and review after. |
| P4-T02 | Graph screen | §12 | Pan, pinch, tap to open |
| P4-T03 | Mission paths | §12 | Uses P4-T01 |
| P4-T04 | Explain drill | §12 | Whisper benchmark first |
| P4-T05 | Second-why probe | §12 | Needs P4-T04 |
| P4-T06 | Quiz mode | §12 | zod-validated JSON only |
| P4-T07 | STAR story builder | §12 | Local cards |
| P4-T08 | Weak-spot mode | §12 | Needs review history |
| P4-T09 | Listen mode | §12 | Kokoro TTS |
| P4-T10 | *(optional)* Share-to-inbox | §12 | Intent filter |
| P4-T11 | *(later)* Comic-book skin | §12, §13 | Token map only |

---

## 19. Definition of Done

- [ ] The change matches the task's Do column and nothing more.
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run check:tokens` pass.
- [ ] The task's tests exist and pass.
- [ ] It runs on the POCO F7 development build, the acceptance check is done, and UI work is checked in both themes.
- [ ] No new network host (R4), no note text in logs (R5), nothing written to GitHub (R3).
- [ ] Any new dependency was approved by Onkar and recorded in `docs/DECISIONS.md` with its version.
- [ ] `docs/STATE.md` has one new line: date, task, result, numbers if any.
- [ ] One conventional commit with the task ID.

---

## 20. Seeds for `docs/DECISIONS.md` and `docs/STATE.md`

```markdown
# Decisions

| ID | Date | Decision | Why |
| --- | --- | --- | --- |
| D-001 | 2026-12-15 | Expo + TypeScript, not native Kotlin | Onkar's React Native experience; one language; React Native ExecuTorch covers on-device AI |
| D-002 | 2026-12-15 | expo-sqlite with FTS5 and sqlite-vec | Keyword, code and vector search in one database file |
| D-003 | 2026-12-15 | Own retrieval instead of react-native-rag | Q&A-aware chunks and hybrid ranking fit this repo better than a generic splitter |
| D-004 | 2026-12-15 | Tarball first sync, tree-diff updates | 3 REST calls the first time, 2 after, inside the 60-an-hour unauthenticated limit |
| D-005 | 2026-12-15 | WebView reader over cached HTML | Tables, `<details>`, code highlighting and Mermaid render as they do on GitHub |
| D-006 | 2026-12-15 | Gemini Nano hidden on the POCO F7 | The base F7 is not on Google's Prompt API device list |
| D-007 | 2026-12-15 | Private folders: 06, 12, 16, 21, 22 | Onkar's choice |
| D-008 | 2026-12-15 | The app never writes to the content repo | Onkar's choice; progress stays on the phone, with a JSON backup |
| D-009 | — | Default generator: filled in at P0-T04 | Benchmark on the F7 |
```

```markdown
# State

Phase: P0 · Next task: P0-T01

## Log (newest first, one line per session)
- 2026-12-15 · docs/SPEC.md v1.0 added
```

---

## 21. References

- React Native ExecuTorch: <https://github.com/software-mansion/react-native-executorch> · model registry <https://docs.swmansion.com/react-native-executorch/docs/utilities/model-registry> · LLM sizes <https://www.mintlify.com/software-mansion/react-native-executorch/llm/available-models> · text embeddings <https://docs.swmansion.com/react-native-executorch/docs/typescript-api/natural-language-processing/TextEmbeddingsModule>
- ML Kit GenAI and device support: <https://developers.google.com/ml-kit/genai> · Prompt API on Android: <https://developers.google.com/ml-kit/genai/prompt/android/get-started>
- LiteRT-LM overview and model sizes: <https://developers.google.com/edge/litert-lm/overview> · Android guide: <https://ai.google.dev/edge/litert-lm/android>
- expo-sqlite (FTS and sqlite-vec): <https://docs.expo.dev/versions/latest/sdk/sqlite/>
- ts-fsrs: <https://github.com/open-spaced-repetition/ts-fsrs>
- GitHub REST API rate limits: <https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api>
- Expo SDK 58: <https://expo.dev/sdk/58>
- POCO F7 specifications: <https://www.po.co/global/poco-f7/specs/>
- Portfolio tokens: `t8887/portfolio` → `app/styles/tokens/` and `app/styles/themes/`

