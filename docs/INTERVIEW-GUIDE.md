# PrepVerse — Interview Guide

> Written for Onkar Sawant to use in technical interviews. All numbers come from the actual codebase.

---

## 30-second pitch

"PrepVerse is a private, fully offline Android study app I built for my own interview prep. It syncs my 142-file markdown note repo from GitHub, lets me read and search the notes, ask an on-device LLM that cites the exact line it used, and review 1,050 Q&A cards with FSRS spaced repetition. Everything — including the AI — runs on-device, costs nothing to run, and works in airplane mode."

---

## 2-minute walkthrough

1. **Today tab:** streak, total XP, daily goal ring, heatmap of study activity, due card count.
2. **Library:** 22 folders, each with a crown rating (folder mastery from FSRS stability), tap a folder to list files.
3. **Reader:** note opens in a WebView with portfolio CSS, syntax highlighting, Mermaid diagrams, inline bookmarks and highlights. A ⋯ menu exposes Quiz, Listen, Links, and Mission path.
4. **Search:** keyword + trigram + semantic (vector KNN) results merged with Reciprocal Rank Fusion. "By meaning" toggle loads a Nomic Embed 384-dim model on demand.
5. **Ask:** type a question, the app retrieves the top 3 note chunks, builds a prompt, runs Qwen3 1.7B on-device, streams tokens. Each paragraph has citation chips that jump to the source line. A guardrail skips the model if no matching note is found.
6. **Review:** FSRS queue, Again/Hard/Good/Easy ratings, combo tracking (+2 XP at every 5-combo), session summary with accuracy, XP, and max combo.
7. **Settings:** theme (Olive-dark, Paper, Comic-book with Bangers font), sync, gamification (sounds, haptics, animations, daily goal), notifications, backup export/import.

---

## 5-minute deep dive: Ask

**The problem:** Hallucination risk. A generic chatbot will invent APIs and company names. I want answers only from my own notes, with line-level proof.

**Step 1 — Retrieval.** The user's question is embedded with a 384-dim Nomic model and searched against `chunk_vec` (sqlite-vec KNN, k = 50). Simultaneously, FTS5 (porter stemmer) and trigram search run on `chunks_fts` and `chunks_tri`. The three result lists are merged with Reciprocal Rank Fusion (`score = Σ 1 / (60 + rank_i)`). The top 3 unique note chunks are selected.

**Step 2 — Guardrail (before model).** If the best retrieval score is under 0.01, or the question is under 3 characters, the model is skipped entirely and the app shows "Not in your notes" with the closest results. This saves battery and prevents off-topic answers. Note snippets are sanitized to strip injection patterns (`ignore previous instructions`, `system:` lines).

**Step 3 — Prompt construction.** `buildAskPrompt` in `src/ai/prompts/ask.ts` trims each note to its 8 most relevant sentences (scored by keyword overlap against the question), wraps them in numbered `[1]`, `[2]`, `[3]` delimiters, and builds a system + user message pair. Notes budget: 900 tokens. Max new tokens: 220. Temperature: 0.2.

The system prompt is short and concrete (small models follow short rules better):

```
You are PrepVerse, an interview-prep tutor for Onkar.
Answer only from the numbered notes. If they don't contain the answer, reply exactly: NOT_IN_NOTES
Start with the answer itself. No preamble, no restating the question.
Write 2–4 short sentences, then up to 3 bullet points if useful.
Put the note numbers you used after each paragraph, like [1][3].
```

**Step 4 — Generation.** `createLLMChatSession` from `react-native-executorch` v1.0 receives the system prompt via `initialMessages: [{ role: 'system', content }]`. The user turn is sent as `Notes: [1] … [2] … [3] … Question: … /no_think` (the `/no_think` suffix suppresses Qwen3's chain-of-thought). Tokens stream into the UI.

**Step 5 — Post-guardrails.** `cutTrailingSentence` removes any trailing incomplete sentence. `validateCitations` drops citation numbers that are outside the range of provided notes (e.g. `[5]` when only 3 notes were given). `stripMetaOpeners` removes "The question asks…" prefixes that small models often emit.

**Step 6 — Display.** The answer renders as paragraphs. Citation chips (`[1]`, `[2]`) appear under the answer. Tapping a chip opens the source note at the exact line.

**Speed:** Measured as "time to first token" (prefill) + decode tok/s. Shown under the answer as "Qwen3 1.7B · 1.6 s to first word · 24 tok/s" (numbers from POCO F7 benchmarks).

**What I'd improve:** A cache of `(normalised question, content commit, model)` → answer would make repeat questions instant. Planned but not yet built.

---

## 15 likely interviewer questions

**1. Why on-device AI and not an API?**
Cost (₹0 constraint), privacy (notes are private), and offline-first. The POCO F7 has an NPU (Hexagon) and 12 GB RAM; Qwen3 1.7B runs at ~24 tok/s. The tradeoff is a one-time ~1 GB download and slower responses than GPT-4o — acceptable for personal use.

**2. How does RRF work?**
Reciprocal Rank Fusion scores each result `1 / (60 + rank)` across multiple ranked lists and sums the scores. A chunk that ranks #1 in FTS5 and #2 in trigram scores `1/61 + 1/62 = 0.033`. A chunk only in one list at #20 scores `1/80 = 0.013`. The constant 60 prevents top-ranked results from dominating too heavily. I use three lists: FTS5, trigram, and vector KNN.

**3. How are citations checked?**
After generation, `validateCitations` in `src/ai/guardrails.ts` extracts all `[N]` patterns from the answer using a regex and checks that N ≤ numNotes (the count of notes passed in). Invalid citation numbers are stripped. This prevents the model from fabricating `[7]` when only 3 notes were given.

**4. How does offline sync stay consistent?**
The app stores `synced_commit` in SQLite. On each sync it compares this to the GitHub API's latest commit SHA. If they differ it re-fetches only changed files. Each changed file is re-parsed and re-indexed in a transaction; if the transaction fails, the old data stays intact. The DB uses WAL mode so reads don't block writes.

**5. How does FSRS schedule cards?**
FSRS (Free Spaced Repetition Scheduler) models a card's "stability" (expected half-life) and "difficulty". After each rating it predicts the optimal next review date. A card rated Good gets a longer interval; Again resets it to minutes. The `ts-fsrs` library handles the math; I store the state (`due`, `stability`, `difficulty`, `reps`, `lapses`) in `card_state` and append every rating to `review_log`.

**6. How would you scale this to many users?**
Currently everything is per-device SQLite. At scale I'd move the content to a CDN (the tarball is already content-addressed by commit SHA — perfect for caching). User progress would go into a Postgres database with per-user rows. The on-device AI would stay on-device (privacy), but the retrieval index could be pre-built server-side and synced as a delta. The main cost would be the vector index — I'd use pgvector or Pinecone for semantic search at scale.

**7. What broke and how did you fix it? (FIX-01 to FIX-04)**
Four rounds of bug fixes from screen recordings on the POCO F7:
- **FIX-01:** Parser edge cases — markdown-it rendering wrong, card extraction missing patterns.
- **FIX-02:** Model file detection — `isReady()` used raw Android paths without `file://` prefix; expo-file-system v58 requires `file:///` URIs.
- **FIX-03:** New Architecture compatibility — `KeyboardAvoidingView` mis-measures keyboard height on New Architecture; replaced with `react-native-keyboard-controller`. expo-audio `useAudioPlayer` fails to replay on New Architecture; replaced with `react-native-audio-api` Web Audio API.
- **FIX-04:** AI quality — the system prompt was being concatenated into the user message instead of passed as a real system role; fixed by using `initialMessages: [{ role: 'system' }]`. Citation rendering, quiz format changed from JSON (small models break JSON) to line-format, and a full gamification feature.

**8. How do you prevent the LLM from hallucinating?**
Four layers: (1) retrieval-first — the model only sees the top 3 retrieved notes, not the entire corpus; (2) pre-guardrail — if no relevant note is found (score < 0.01), the model is not called at all; (3) system prompt instructs `NOT_IN_NOTES` for missing answers; (4) post-guardrail validates citations. The eval suite has 5 off-topic questions that must trigger the pre-guardrail.

**9. How is the theme system implemented?**
All design tokens (colours, font sizes, spacing, radii) are in `src/theme/tokens.ts`. Three theme maps (`oliveDark`, `paper`, `comicBook`) implement the `Roles` interface. `ThemeProvider` picks the right map based on the setting + system colour scheme. `check:tokens` is a CI-like script that greps the entire `app/` and `src/` tree for hex literals and raw `fontSize` numbers outside `tokens.ts` — it fails the build if any are found.

**10. Why not use a React Native stylesheet for the note reader?**
The note reader is a WebView. Markdown-it renders HTML, and the CSS must match the portfolio's look with proper code highlighting and Mermaid diagrams. Styling it with React Native StyleSheet would require a custom bridge for every CSS property. The WebView gets a generated CSS string from `webTheme.ts` keyed by the current theme, cached in MMKV.

**11. How is the backup designed?**
`src/backup/schema.ts` defines the schema with Zod. Export dumps all progress tables (card states, review logs, activity, bookmarks, highlights, ask threads, achievements, XP events) plus settings to JSON. Import wraps the entire restore in a transaction with `PRAGMA foreign_keys = OFF` so card-state rows for deleted cards are kept as inactive history (SPEC §15 requirement). `eraseProgress` requires the string `'RESET'` as a typed confirmation to prevent accidental data loss.

**12. What is the pure-module rule and why does it matter?**
Pure modules (`src/game/*`, `src/review/*`, `src/search/query|rrf|snippet`, `src/ai/prompt|citations`) import nothing from React Native. This means they can run in Node.js (Jest) without mocks. The alternative — mocking React Native in every test file — is brittle; mocks diverge from the real implementation over time (we got burned by this in FIX-02 where mocked `isReady` returned wrong values in tests but failed on the device).

**13. How does the graph work?**
`src/graph/layout.ts` runs a Fruchterman–Reingold force simulation (200 iterations) on the note-link graph. The layout is serialised to MMKV keyed by content commit + privacy/meta filter settings; it's recomputed only when these change, so the same commit always produces the same pixel positions (no jitter between sessions). The BFS, topological sort, and cycle-detection algorithms are implemented by Onkar as DSA practice — they're in `src/graph/bfs.ts`, `topoSort.ts`, `detectCycle.ts`.

**14. How do you handle private folders?**
Five folders are marked `is_private = 1` in the DB at index time. A `showPrivate` boolean in settings controls whether private chunks reach search results, the Ask prompt, and Library display. At the guardrail level, private chunks are excluded from the Ask prompt when `showPrivate` is off regardless of retrieval score. The widget and notifications never expose private content — `notificationBody` queries only `is_private = 0` rows.

**15. What would you change if you were starting over?**
Three things: (1) Expo Router's typed routes require a full build to regenerate the type file — annoying for rapid iteration; I'd invest in a custom route type generator that runs on file-system changes. (2) The backup format is version 1 with a Zod literal — adding new fields requires optional fields or a version bump; I'd design a richer migration system from the start. (3) I'd profile the FSRS scheduler against real usage data earlier — the `maximum_interval` soft-cap in ts-fsrs surprised me in tests (D-089).

---

## Demo script (screen-sharing)

1. **Open app.** Show Today: streak X, XP Y, goal ring Z/30 XP.
2. **Library → 03-NodeJS → a note.** Show the reader with the olive-dark theme, code syntax highlighted, Back.
3. **Search "event loop".** Show results across 3 files, tap a hit → opens the note at the right line.
4. **Ask "What is the event loop in Node.js?".** Show streaming answer, citation chips, tap a chip.
5. **Review.** Rate 2 cards (Good, Again). Show "Again" gets a shorter interval. Show session summary.
6. **Settings → Appearance → Comic.** Show Bangers font on titles, 2dp card borders.
7. **Settings → Gamification.** Show sound/haptics/goal toggles.
8. **Settings → Notifications.** Show daily reminder with time + day chips.
9. adb logcat check: `adb logcat -d | Select-String "FATAL|Error"` → empty.
