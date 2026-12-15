# State

Phase: P0 (device spikes P0-T04/T05 wait for the Android dev build) · P1 started early · Next task: P1-T10 (Search screen) or P1-T11 (Onboarding/Today/Settings); P1-T10/T11/T12 are UI and need the dev build

## Log (newest first, one line per session)

- 2026-12-16 · P1-T12 · Find, bookmarks, highlights done (bookmarksRepo save/listForPath/list/remove; highlightsRepo save/listForPath/remove; bridge.webjs: clearFindMarks/markFindText/findInPage/findStep/applyHighlights/selectionchange capture/window.__pvHighlight; baseCss: mark.find/find-current/highlight styles; NoteWebView: menuItems Highlight + onCustomMenuItemSelected; note screen: findOpen/findQuery/findCount/findIndex state, find bar UI, Bookmark button, applyHighlights on ready, selection → save + reapply); typecheck, lint, 561 tests, check:tokens pass; ON-DEVICE ACCEPTANCE PENDING: find bar, long-press Highlight, Bookmark button on POCO F7 · 11 new tests
- 2026-12-16 · P0-T05 · Database spike done (app/dev/db-spike.tsx: sqlite_version check ≥ 3.34, FTS5 porter insert+query, FTS5 trigram insert+query, vec0 KNN insert+nearest-self query; test rows at rowid=-999999 cleaned up after each check); typecheck, lint, 550 tests, check:tokens pass; ON-DEVICE ACCEPTANCE PENDING: all four checks green on POCO F7 · 0 new tests (UI only)
- 2026-12-16 · P0-T04 · On-device AI spike done (react-native-executorch 1.0.0 + react-native-blob-util 0.24.11 + @kesha-antonov/react-native-background-downloader 4.4.0; setTelemetryEnabled(false) in root layout; app/dev/ai-spike.tsx: MiniLM embed 100-chunk bench + Qwen3 1.7B/4B + LFM2.5 1.2B TTFT/tok-s bench; D-070 model constant names differ from SPEC); typecheck, lint, 550 tests, check:tokens pass; ON-DEVICE ACCEPTANCE PENDING: run benchmark on POCO F7, record TTFT/tok-s, then choose D-009 default generator · 0 new tests (spike is UI only)
- 2026-12-16 · P1-T11 · Onboarding, Today v1, Settings v1 done (zustand 5.1.0 + react-native-mmkv 3.3.3; settingsStore: theme/showPrivate/autoSyncWifi/newCardsPerDay/reminderTime/defaultGenerator/includeMeta/allowMobileDataDownloads; onboarding.tsx: phase progress Checking→Done, error states offline/rate-limit; today/index.tsx: continue reading, question of the day, last sync, ⚙ settings link, onboarding redirect; settings/index.tsx + sync.tsx: theme chips, privacy/sync switches, Sync now; root layout OnboardingGate redirect); typecheck, lint, 550 tests, check:tokens pass; ON-DEVICE ACCEPTANCE PENDING: fresh install → onboarding → synced Library · 5 new tests

- 2026-12-15 · P1-T10 · Search screen done (migration 002 recent_searches with id PK; recentSearchesRepo save/list/clear with DELETE+INSERT ordering; SearchField 150 ms debounce; Chip togglable filter; EmptyState; search.tsx: SearchField + kind/meta chips + RRF result list with file groups + snippet highlight spans + load-more pagination + recent searches); typecheck, lint, 545 tests, check:tokens pass; ON-DEVICE ACCEPTANCE PENDING: Gate 1 demo (10 known answers found in < 2s) · 6 new tests

- 2026-12-15 · P1-T09 · Search service done (query.ts: toFtsQuery/toTrigramQuery/looksLikeCode; rrf.ts: rrfRank with qa ×1.25, heading ×1.15, meta ×0.6; snippet.ts: parseSnippet; searchService.ts: keyword AND/OR + trigram, groupByFile max 3, page 20, timing log); typecheck, lint, 539 tests, check:tokens pass; 20-query PC benchmark on 4,543 real chunks: p50 4 ms, p95 9 ms, max 9 ms (target ≤ 150 ms) · 64 new tests

- 2026-12-15 · P1-T08 · Library and Folder screens done (libraryRepo with folders/filesForFolder queries; Tabs navigator; Library: SectionHeadings per folder, private switch, pull-to-refresh sync, meta last; Folder: file rows with title/path/status pill/question count/read %/last opened, tap → reader); typecheck, lint, 475 tests, check:tokens pass; ON-DEVICE ACCEPTANCE PENDING: every file two taps from Library · 10 new tests

- 2026-12-15 · P1-T07 · reader built (zod bridge, bridge.webjs, Mermaid asset, WebView component, Contents sheet, DbProvider, progress repo, resume, reveal, internal/external links, Watch cards, dev notes list); typecheck, lint, 465 tests, check:tokens pass; Android and web bundles both build (Android 1,577 modules, bridge and Mermaid bundled as assets); bridge.webjs verified in jsdom on real rendered pages (97k-word note: ready 147 ms, reveal 322 ms in jsdom); ON-DEVICE ACCEPTANCE PENDING: first paint of the 97k-word note ≤ 1 s, Mermaid in both themes, relative link opens at its anchor, fonts load in the WebView · 84 new tests

- 2026-12-15 · P1-T06 · render cache done (markdown-it pipeline: data-line, shared-slugger heading ids, H2 sections, table wrap, highlight.js, link rewriting, wikilinks, Watch cards, image placeholders, allow-list sanitiser, page template with both themes + CSP; indexer renders and stores render_path); typecheck, lint, 381 tests, check:tokens pass; real repo (141 notes): heading ids equal parser anchors in all 141 files, 0 unsafe outputs, 9 Mermaid notes, 9 Watch cards, 47 dead links, 5.6 s total on the PC (97k-word note 469 ms, 8.6 MB of HTML); visual check and first-paint budget PENDING (reader is P1-T07) · 125 new tests

- 2026-12-15 · P1-T05 · incremental sync + runner + controller + daily background task done (headless; pull-to-refresh and Settings › Sync UI deferred to P1-T08/T11, D-049); typecheck, lint, 256 tests, check:tokens pass; live read-only check against api.github.com passed (commit, tree 195 blobs / 141 notes, raw sha match, tarball via codeload, self-diff 0 changes; 4 of 60 calls); on-device acceptance PENDING (needs screens and a dev build) · 52 new tests

- 2026-12-15 · P1-T04 · indexer done (indexFiles: one tx per file, skip unchanged, remove deleted, force/version re-index, progress, numeric log); all four checks pass; dev-PC run over the real repo (7b0b69e): 141 files, 3,825 sections, 4,519 chunks, 1,038 cards, 256 links, 12 warnings, 0 failed; full index 10.0 s (parse 2.6 s, DB 6.3 s), unchanged re-run 8 ms, one edited file 0.34 s; the 97,226-word file parses in 246 ms on the PC; F7 numbers PENDING (no dev build) · 24 new tests

- 2026-12-15 · P1-T01 · DB layer done (Db, createDb mutex, expoDb, nodeDb, migrate + 001_init, repositories for meta/files/sections/chunks/cards/links); typecheck, lint, 186 tests, check:tokens pass; real repo loaded through the repositories in Node: 141 files, 3,825 sections, 4,519 chunks, 1,038 cards, 256 links, keyword query 1.5 ms; cold start on the F7 PENDING (no dev build yet) · 36 new tests

- 2026-12-15 · P1-T03 · first sync done (tarball, pako gunzip, tar reader, include/exclude, content.tmp swap, blob SHAs, progress); typecheck, lint, 153 tests, check:tokens pass; real-repo dry run over the 7b0b69e tarball wrote 141 notes with 0 blob-SHA mismatches (also with a truncated tree) in 0.3 s; on-device check PENDING (no dev build yet) · 39 new tests

- 2026-12-15 · P1-T02 · GitHub client done (commit sha, tree, raw, tarball, rate-limit parsing, retry 2/8/30 s, token from secure store); typecheck, lint, 114 tests, check:tokens pass; no device check needed · 22 new tests

- 2026-12-15 · P0-T03 · parser + parse CLI done; typecheck, lint, 92 tests, check:tokens pass; parse:repo on `master` @ 7b0b69e passes the Gate 0 parser checks · 141 files, 1,038 cards, 4,519 chunks, 100% with answers, 0 crashes (details below)
- 2026-12-15 · P0-T02 · theme foundation done; all four checks pass; web bundle builds; visual check in both themes pending Onkar via `npm start` · 20 tests, 7 fonts, 7 components
- 2026-12-15 · P0-T01 · scaffold done; checks pass; Android device build deferred by Onkar (`npm start` works) · Expo SDK 58.1.3, RN 0.88.2
- 2026-12-15 · docs/SPEC.md v1.0 added

## P0-T03 parse report summary (clone of t8887/interview-practice @ 7b0b69e)

- 141 files indexed (142 `.md` files minus the excluded `CLAUDE.md`), 592,325 words, 3,825 sections, 4,519 chunks (spec expects 3,500-5,000).
- Cards: QH 443 · HQ 13 · QD 159 · LN 67 · QB 356 = 1,038 (spec 1,058, -1.9%). The spec's numbers are fence-blind (D-020) and its HQ includes four `Q1b:` headings (D-019). QH+HQ -2.1%, QB -2.7%.
- Blocks with an answer: 1,038 / 1,038. Files with Q-like lines but no cards: 0.
- Warnings 12: 11 unresolved links (dangling links in the notes) and 1 unclosed `<details>` (`12-Company/INDEX.md:64`).
- Parse time on the dev PC, whole repo 2.6 s; largest file (97,226 words) 246 ms. F7 timing is measured at P1-T04.
- Open proposal D-027: 111 questions written as `**Q1 🔴 …**` in the Prutech file are not detected.
