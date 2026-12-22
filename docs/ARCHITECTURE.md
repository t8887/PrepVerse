# PrepVerse Android — Architecture Guide

> Written from the actual code at `master` (2026-12-22). Claims marked **planned** are not yet built.

---

## 1. What it is and the constraints

PrepVerse is a private, offline Android study app for Onkar Sawant. It syncs markdown notes from a public GitHub repo (`t8887/interview-practice`), lets him read them, search them, ask an on-device LLM that answers only from the notes (with file/line citations), and review ~1,050 Q&A cards with spaced repetition.

**Hard constraints:**

| Constraint | Detail |
|---|---|
| ₹0 | No paid services, no API keys, no analytics or crash-reporting SDKs |
| Offline-first | Everything except sync and model downloads works in airplane mode |
| Never write to GitHub | Read-only token, no write scopes |
| Network allowlist | `api.github.com`, `codeload.github.com`, `raw.githubusercontent.com`, Hugging Face CDN only |
| Privacy | 5 private folders never appear in widgets, notifications, or logs |
| Tokens-only styling | All colours, fonts, sizes, radii from `src/theme/tokens.ts`; enforced by `npm run check:tokens` |
| On-device AI only | react-native-executorch v1.0, Qwen3 1.7B + LFM2.5 1.2B; Kokoro TTS; Whisper STT |

**Stack:** Expo SDK 58 · React Native 0.88.2 · TypeScript strict · Expo Router v3 · New Architecture enabled · Target: POCO F7 (Snapdragon 8s Gen 4, 12 GB RAM)

---

## 2. System context

```mermaid
graph LR
  Phone["📱 PrepVerse\n(POCO F7)"]
  GH["GitHub API\napi.github.com\ncodeload.github.com\nraw.githubusercontent.com"]
  HF["Hugging Face\nmodel downloads\n(user-initiated)"]
  Local["SQLite + MMKV\n(on-device only)"]

  GH -->|tarball + file API| Phone
  HF -->|model weights| Phone
  Phone --- Local
```

No server, no cloud model, no analytics endpoint.

---

## 3. Module map

```
app/                  Expo Router screens (tabs, settings, note, review, …)
src/
  ai/                 On-device AI: prompts, guardrails, tasks, model lifecycle
  backup/             JSON export / import / erase
  content/            Markdown parser, display title, continue-reading picker
  db/                 SQLite connection, migrations, repositories
  game/               Gamification: levels, combo, goals, achievements, feedback
  graph/              Note dependency graph + layout
  notifications/      Daily reminder scheduling (expo-notifications)
  render/             markdown-it rendering, inline-markdown, speakable text
  review/             FSRS scheduler, XP, queue builder, streak
  search/             Keyword (FTS5), trigram, vector (KNN), RRF ranking
  settings/           Zustand + MMKV settings store
  sync/               GitHub tarball sync, parser, indexer
  theme/              Token definitions, ThemeProvider, webTheme CSS
  ui/                 Shared components (AppText, Button, Card, ProgressRing, …)
  widget/             Android AppWidget (react-native-android-widget)
assets/
  fonts/              Instrument Sans, EB Garamond, Bangers
  sounds/             CC0 WAV files (tap, correct, wrong, xp, streak, complete, levelup)
```

**Dependency rules:**
- `src/content`, `src/search/query|rrf|snippet`, `src/ai/prompt|citations`, `src/review/*`, `src/game/*` are **pure modules** — they import nothing from React Native.
- Screens in `app/` never contain SQL; they call `src/db/repositories/*`.
- Components in `src/ui/` import from `src/theme/` only; never from repositories.

---

## 4. Data flows

### 4.1 First sync (tarball path)

```mermaid
sequenceDiagram
  participant App
  participant GitHub
  participant Parser as src/sync/parser.ts
  participant Indexer as src/sync/indexer.ts
  participant DB as SQLite

  App->>GitHub: GET /repos/t8887/interview-practice/tarball/master
  GitHub-->>App: .tar.gz (~2 MB compressed)
  App->>App: untar to file cache
  App->>Parser: parseRepo(files[])
  Parser-->>App: ParsedFile[] (sections, chunks, cards)
  App->>Indexer: indexRepo(parsed, db)
  Indexer->>DB: INSERT files, sections, chunks (FTS5 + trigram), cards
  DB-->>App: synced_commit, counts
```

### 4.2 Incremental sync

On subsequent syncs the app calls `GET /repos/{owner}/{repo}/commits/{sha}` to compare the latest commit to the stored `synced_commit`. If they differ, it fetches only changed files via `GET /repos/{owner}/{repo}/contents/{path}?ref={sha}` and re-indexes them. Unchanged files are skipped.

### 4.3 Reading a note

```mermaid
sequenceDiagram
  participant Screen as note/[...path].tsx
  participant Render as src/render/template.ts
  participant Cache as MMKV render cache
  participant WebView

  Screen->>Cache: get(path + commit)
  alt cache hit
    Cache-->>Screen: HTML string
  else cache miss
    Screen->>Render: renderNote(markdown, sections, theme)
    Render-->>Screen: HTML (markdown-it + hljs + Mermaid + CSS)
    Screen->>Cache: set(path + commit, html)
  end
  Screen->>WebView: source={{ html }}
  WebView-->>Screen: postMessage(scroll %, anchor)
  Screen->>DB: progressRepo.record(path, pct, anchor)
```

### 4.4 Search (keyword + trigram + semantic)

```mermaid
sequenceDiagram
  participant Screen as search.tsx
  participant Service as src/search/searchService.ts
  participant DB as SQLite FTS5 + vec0
  participant Embedder as ExecuTorchEmbedder

  Screen->>Service: search(query, { byMeaning, showPrivate, kind })
  Service->>DB: FTS5 query (porter stemmer)
  Service->>DB: trigram query (exact substring)
  opt byMeaning
    Service->>Embedder: embed(query) → float32[384]
    Service->>DB: vec0 KNN (k=50)
  end
  DB-->>Service: RawHit[] × 3 lists
  Service->>Service: rrfRank(hits) → RankedHit[]
  Service-->>Screen: FileGroup[] (top 3 hits per file, page 0)
```

RRF formula: `score = Σ 1/(k + rank_i)` where `k = 60`. Three lists (FTS5, trigram, KNN) are merged; chunks matching all three rank highest.

### 4.5 Ask (retrieval → prompt → LLM → citations)

```mermaid
sequenceDiagram
  participant Screen as ask.tsx
  participant Guard as src/ai/guardrails.ts
  participant Retrieval as src/search/searchService.ts
  participant Prompt as src/ai/prompts/ask.ts
  participant Gen as ExecuTorchGenerator
  participant LLM as Qwen3 1.7B (on-device)

  Screen->>Retrieval: search(question, { byMeaning: true })
  Retrieval-->>Screen: top 3 chunks (bestScore)
  Screen->>Guard: shouldSkipModel(question, bestScore)
  alt score < 0.01 or question < 3 chars
    Guard-->>Screen: skip → show "Not in your notes"
  else
    Screen->>Prompt: buildAskPrompt(question, chunks, profile)
    Note over Prompt: trimNoteToQuestion (8 best sentences per note)<br>sanitizeNoteText (strip injection patterns)<br>max 3 notes, 900 token budget
    Prompt-->>Screen: { system, user }
    Screen->>Gen: session.generate(user)
    Gen->>LLM: prefill + decode (220 max tokens, temp 0.2)
    LLM-->>Gen: stream tokens
    Gen-->>Screen: onToken stream
    Screen->>Guard: cutTrailingSentence(text)
    Screen->>Guard: validateCitations(text, numNotes)
    Screen-->>Screen: render paragraphs + citation chips
  end
```

### 4.6 Review (FSRS)

```mermaid
sequenceDiagram
  participant Screen as review.tsx
  participant Queue as src/review/queue.ts
  participant FSRS as ts-fsrs scheduler
  participant DB as SQLite

  Screen->>DB: reviewRepo.forQueue() → QueueCardRow[]
  Screen->>Queue: buildQueue(rows, { now, today, newPerDay })
  Queue-->>Screen: QueueCard[] (due + new, capped)
  loop each rating
    Screen->>FSRS: scheduler.next(card, now, grade)
    FSRS-->>Screen: { card: updated, log }
    Screen->>DB: reviewRepo.save(cardId, record)
    Screen->>DB: activityRepo.record(day, xpForRating(grade))
    Screen->>Screen: incrementCombo(combo, grade) + comboBonus
  end
  Screen-->>Screen: session summary (cards, accuracy, XP, maxCombo)
```

**XP rules:** Good/Easy → 3 XP, Again/Hard → 1 XP. Every 5-combo gives +2 bonus XP. Streak extends when at least one review is done on a calendar day (IST).

### 4.7 Listen (TTS)

Two voices:
- **Standard** (`expo-speech`, Android TTS): starts in <1 s, works offline.
- **Natural** (Kokoro FP32 via react-native-executorch): ~1.8 s compute per audio second on the F7; streams chunks via `AudioBufferSourceNode` queue on one `AudioContext`.

Speech text is built by `src/render/speakable.ts` from the note's markdown source (code/tables/Mermaid/emoji replaced or dropped).

### 4.8 Drill (Explain drill)

**Planned** (screen exists, grading pipeline in progress): record → Whisper STT (expo-audio AudioStream, 16 kHz PCM) → `src/ai/prompts/drillGrading.ts` → LLM grading.

---

## 5. Storage

### 5.1 SQLite (expo-sqlite, WAL mode, FTS5)

Opened as `prepverse.db` via `src/db/expoDb.ts`. Migrations run on every start (safe, idempotent).

**Migration history:**

| Version | Name | Key tables added |
|---|---|---|
| 1 | init | meta, files, sections, chunks (FTS5 + trigram + vec0), cards, card_state, review_log, links, progress, bookmarks, highlights, ask_threads, ask_messages, gaps, activity, stories |
| 2 | recent_searches | recent_searches |
| 3 | inbox | inbox |
| 4 | gamification | achievements, xp_events |

**ER diagram (key relationships):**

```mermaid
erDiagram
  files ||--o{ sections : "contains"
  files ||--o{ chunks : "contains"
  files ||--o{ cards : "has"
  chunks_fts ||--|| chunks : "indexes"
  chunks_tri ||--|| chunks : "indexes"
  chunk_vec ||--|| chunks : "embeds"
  cards ||--o| card_state : "has state"
  cards ||--o{ review_log : "has logs"
  files ||--o{ links : "links from"
  ask_threads ||--o{ ask_messages : "contains"
  activity { text day PK; int actions; int xp }
  achievements { text id PK; int unlocked_at }
  xp_events { int id PK; int amount; text source; text day }
```

### 5.2 MMKV stores

| Key | Content |
|---|---|
| `prepverse.settings` | Theme, privacy flags, review settings, gamification preferences |
| `prepverse.model-store` | Download status, progress, file paths for LLM/TTS/STT models |
| `prepverse.graph` | Serialised graph layout keyed by `layout.<commit>.priv<0\|1>.meta<0\|1>` |
| `prepverse.mission_skips` | Per-step skip state for mission paths |

### 5.3 File cache

Models stored at `react-native-executorch`'s cache path (`/storage/emulated/0/react-native-executorch/`). Render HTML cache in MMKV (key = path + commit). No other file I/O at runtime.

---

## 6. On-device AI

### 6.1 Models

| Model | Use | Approx. size | Format |
|---|---|---|---|
| Qwen3 1.7B (default) | Ask, Quiz, Second-why, Drill grading | ~1.0 GB | ET bundle |
| LFM2.5 1.2B (optional) | Quiz (preferred when downloaded) | ~0.7 GB | ET bundle |
| Nomic Embed Text v1.5 | Semantic search embeddings (384-dim) | ~90 MB | ET bundle |
| Kokoro TTS | Natural voice in Listen | ~332 MB | ET bundle |
| Whisper Base (planned) | Drill STT | ~150 MB | ET bundle |

All weights downloaded on demand from Hugging Face by the user. `setTelemetryEnabled(false)` is called at app startup.

### 6.2 Model lifecycle (`src/ai/modelLifecycle.ts`)

One heavy model at a time: loading a new model calls `unload()` on the current one first. The LLM generator is preloaded when the Ask TextInput gets focus or Quiz opens, then unloaded after 5 minutes of inactivity. Kokoro is disposed when the Listen screen unmounts.

### 6.3 Task profiles (`src/ai/tasks.ts`)

| Task | Notes budget | Max tokens | Temp | Model |
|---|---|---|---|---|
| Ask | 900 | 220 | 0.2 | default |
| Quiz | 600 | 360 | 0.4 | LFM2.5 1.2B if ready |
| Second-why | 400 | 120 | 0.3 | default |
| Drill grading | 500 + transcript | 200 | 0.1 | default |

### 6.4 Guardrails (`src/ai/guardrails.ts`)

**Before model:**
- Empty or <3-char questions → skip (no model call, show closest sources)
- Best retrieval score < 0.01 → skip ("Not in your notes")
- `sanitizeNoteText`: strips `ignore previous instructions`, `system:` injection patterns
- Private chunks excluded when "Show private" is off

**After model:**
- `cutTrailingSentence`: removes incomplete trailing sentence
- `validateCitations`: drops citation numbers that exceed the note count
- `stripMetaOpeners`: removes "The question asks…", "Based on the notes…" prefixes

### 6.5 Measured speeds (POCO F7 — pending phone checks)

Time to first token and tok/s to be measured and recorded in `docs/STATE.md` after on-device acceptance.

---

## 7. Privacy and security

| Property | Implementation |
|---|---|
| Private folders never in notifications | `activityRepo.record` and `notificationBody` exclude private content |
| No note text in logs | `src/utils/log.ts` logs only paths and counts |
| No write token | Sync uses anonymous GitHub API or optional read-only PAT |
| Network allowlist | Only the four listed hosts (enforced by CLAUDE.md, verified manually) |
| Backup privacy | Backup file may contain private content; export screen warns the user |
| `telemetryEnabled: false` | Called at app startup on `react-native-executorch` |

---

## 8. Testing

| Layer | Test count (approx.) | Type |
|---|---|---|
| Pure modules (search, review, ai, game, sync) | ~800 | Jest unit |
| DB repositories + migrations | ~200 | Jest + in-memory SQLite |
| Component/encoding | ~150 | Jest unit |
| Architecture gate | ~50 | Jest (token hygiene, import rules) |
| **Total** | **~1,256** | All Jest (no Detox yet) |

**Pure-module rule:** `src/content`, `src/search/query|rrf|snippet`, `src/ai/prompt|citations`, `src/review/*`, `src/game/*` import nothing from React Native. Enforced by architecture gate tests.

Fixtures: `test/fixtures/` holds markdown excerpts from non-private folders only.

---

## 9. Performance numbers (POCO F7 — pending)

| Metric | Expected | Measured |
|---|---|---|
| Cold start → Today | < 2 s | pending |
| Full sync (first) | < 60 s | pending |
| Incremental sync | < 5 s | pending |
| Search p95 (keyword) | < 200 ms | pending |
| Ask: time to first token | ~1.5 s | pending |
| Ask: decode speed | ~24 tok/s | pending |
| Listen: standard voice first sound | < 1 s | pending |
| Listen: Kokoro first sound | ~3 s | pending |

---

## 10. Design decisions and trade-offs

Ten of the most important decisions (full reasoning in `docs/DECISIONS.md`):

| ID | Decision | Chosen | Rejected | Why |
|---|---|---|---|---|
| D-015 | Font loading | Static TTF in assets | expo-font dynamic | Avoids flash-of-unstyled text; works offline |
| D-093 | Home widget | react-native-android-widget | expo-widgets | expo-widgets is iOS-only |
| D-095 | File system API | expo-file-system v58 `File` class | Old `writeAsStringAsync` | SDK 58 removed the old top-level API |
| D-096 | Backup FK safety | `PRAGMA foreign_keys = OFF` during import | Reject FK-violating rows | Preserves history of deleted cards (SPEC §15) |
| D-100 | Comic display font | Bangers Regular (SIL OFL) | Google Fonts CDN | Must work offline; font file copied to assets |
| D-104 | Listen audio | react-native-audio-api `AudioContext` | expo-audio `useAudioPlayer` | expo-audio fails to replay same URI on New Architecture |
| D-103 | Keyboard avoidance | react-native-keyboard-controller | RN built-in `KeyboardAvoidingView` | Built-in mis-measures keyboard height on New Architecture |
| D-107 | LLM system prompt | `initialMessages: [{ role: 'system', content }]` | `systemPrompt` property | `systemPrompt` does not exist in react-native-executorch v1.0 |
| D-108 | Date/time picker | `@react-native-community/datetimepicker` | `@expo/ui` Picker | `@expo/ui` Picker is a dropdown selector, not a date-time picker |
| D-109 | Haptics | `expo-haptics ~58.0.8` | Custom native module | Pre-approved in FIX-04; SDK 58 compatible |

---

## 11. Coding practices

- **TypeScript strict** — `noImplicitAny: true`, no suppression
- **Tokens-only styling** — `check:tokens` script greps for hex literals and raw `fontSize` numbers outside `tokens.ts`
- **Pure modules** — game logic, search ranking, review scheduling, AI prompts are framework-free; tested without RN mocks
- **Repositories** — all SQL lives in `src/db/repositories/*`; screens call repositories, never `db.run()` directly
- **One task per commit** — Conventional Commits with the task ID (`feat(game): FIX-04-T13 …`)
- **STATE.md** — one line per task with numbers and acceptance check
- **DECISIONS.md** — every non-obvious choice recorded with alternatives and rationale

---

## 12. Known limits and what I'd do next

**Known limits:**
- Whisper drill grading is **planned** but not fully integrated
- No iOS build (Android only, sideloaded APK)
- Kokoro TTS is slower than real-time on the F7 (CPU FP32); FP16 or quantised weights would help
- Graph algorithms (`bfs.ts`, `topoSort.ts`, `detectCycle.ts`) are Onkar's DSA practice — stubs exist, bodies to be written
- No Detox E2E tests; phone checks are manual

**What's next:**
- Publish signed APK to GitHub Releases for sideload
- Add Detox smoke test for cold-start + Today screen
- Whisper STT integration for Drill grading
- Export `docs/ARCHITECTURE.md` as an in-app offline guide (bundled as an asset at build time, shown in the reader — **planned** per SPEC §16.3)
