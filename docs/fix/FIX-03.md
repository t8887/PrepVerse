# FIX-03 progress tracker

Source: 3-minute screen recording on POCO F7, 2026-12-22.  
41 bugs (B01–B41) grouped into 15 tasks (T01–T15).

## Status

| Task | Scope | Status | Commit |
|------|-------|--------|--------|
| T01 | Model store + file-existence fix + rescue + all screens | ✅ done | ad3a8cf |
| T02 | Download survival + resume + UI | ✅ done | — |
| T03 | Ask improvements | ✅ done | b7f97ba |
| T04 | Listen audio (react-native-audio-api) | ✅ done | ee676aa |
| T05 | Quiz/Drill end-to-end | ✅ done | — |
| T06 | Ask encoding artifacts | ✅ done | — |
| T07 | Settings & Library display fixes | ✅ done | — |
| T08 | Review today date IST fix | ✅ done | — |
| T09 | STAR edit keyboard avoidance | ✅ done | — |
| T10 | ask.tsx remaining encoding artifacts | ✅ done | — |
| T11 | Heatmap IST date keys | ✅ done | — |
| T12 | IST date fixes: countToday SQL, backup filename, heatmap cutoff | ✅ done | — |
| T13 | Raw fontSize values → token references | ✅ done | — |
| T14 | Regression pass | ✅ done (automated) · ⛔ phone blocked | — |
| T15 | Audit unshown screens | ✅ done (code audit) · ⛔ phone blocked | — |

## Bugs addressed by T01

| Bug | Description |
|-----|-------------|
| B01 | Settings › Models shows every model as "Not downloaded" on each visit |
| B02 | Ask screen fails to load generator even though model is downloaded |
| B03 | Quiz generates even when no generator ready (or not, unreliably) |
| B04 | Listen says TTS not downloaded when kokoro-en-us is on disk |
| B05 | Drill says STT not downloaded when whisper-* is on disk |

**Root cause (B01–B05):** `new FSFile(localPath).exists` in `isReady()` returns false for
raw Android paths (e.g. `/storage/emulated/0/react-native-executorch/...`) because
`expo-file-system`'s `NativeFileSystemFile` constructor expects `file:///` URIs, not bare
POSIX paths. Fix: prefix raw paths with `file://` before constructing `FSFile`.

## Bugs addressed by T02

| Bug | Description |
|-----|-------------|
| B06 | Download cancelled when user navigates away from Settings › Models (cleanup aborted AbortControllers on unmount) |
| B07 | Progress bar shows 0% on return to Models screen during an active download (rowStates was local React state, reset on unmount) |
| B08 | React warning "Can't perform state update on unmounted component" in download catch handler |

**Root cause (B06–B08):** Download AbortControllers were stored in a component `useRef`, and the cleanup `useEffect` aborted all active downloads on unmount. Download progress lived only in `rowStates` (local React state), which reset on remount.

**Fix:** New singleton `src/ai/downloadManager.ts` owns the AbortControllers at module level; downloads survive navigation. Progress is forwarded exclusively through `modelStore`. Progress bar now reads `modelRecords[id].progress`. Failed-state Alert is triggered by a `useEffect` watching `modelRecords` for status transitions.

## Bugs addressed by T03

| Bug | Description |
|-----|-------------|
| B09 | Ask screen composer covered by keyboard when soft keyboard opens |
| B10 | FlatList does not auto-scroll during streaming; user must manually scroll to see new tokens |

**Root cause (B09):** No keyboard-avoidance wrapper on the Ask screen. React Native's built-in `KeyboardAvoidingView` with `behavior="padding"` mis-measures keyboard height with New Architecture enabled.

**Fix:** `react-native-keyboard-controller` v1.22.7 — `KeyboardProvider` added at root (`app/_layout.tsx`), `KeyboardAvoidingView behavior="height"` wraps the Ask segment FlatList+composer. `onContentSizeChange` on FlatList calls `scrollToEnd` while `loading` is true, keeping the stream visible.

## Bugs addressed by T04

| Bug | Description |
|-----|-------------|
| B11 | Listen → Play produces no sound (expo-audio `player.replace()` fails silently on New Architecture Android when playing the same URI path repeatedly) |
| B12 | Speed/voice change → Play does not re-synthesise (expo-audio player caches the URI) |
| B13 | Playback-end detection unreliable; phase never returns to 'ready' after audio finishes |

**Root cause (B11–B13):** expo-audio's `useAudioPlayer` + `player.replace(sameUri)` on New Architecture silently fails to reload audio. The `playbackStatusUpdate` event subscription is unreliable. Writing a WAV file to disk then playing it via expo-audio is a brittle two-step.

**Fix:** Replaced expo-audio player with `react-native-audio-api`. PCM float32 data is loaded directly into an `AudioBuffer` via `createBuffer` + `copyToChannel` — no WAV write to disk. `AudioBufferSourceNode.onended` reliably fires when playback ends. `suspend()`/`resume()` handle pause/resume. Speed/voice invalidates the cached PCM and re-synthesises.

## Bugs addressed by T05

| Bug | Description |
|-----|-------------|
| B14 | Drill: `useSpeechToText` triggers Hugging Face download when no STT model is on disk (`pickWhisperConfig()` returned BASE config even when `pickSttModelId() === null`) |
| B15 | Drill: `onBuffer` typed as `{ data: ArrayBuffer }` — ignores `buf.sampleRate`. On Android, hardware may deliver 44100/48000 Hz when 16000 Hz is requested; Whisper receives 3× too many samples and produces blank or garbled transcripts |

**Root cause (B14):** `pickWhisperConfig()` fell through to `return models.speechToText.WHISPER.EN.BASE.XNNPACK_INT8` when `pickSttModelId()` returned `null`. `useSpeechToText` received a valid config and tried to download the model from Hugging Face.

**Fix (B14):** Pass `{ preventLoad: !hasModel }` as the second argument to `useSpeechToText`. When no STT model is on disk, the hook skips all network activity.

**Root cause (B15):** The `onBuffer` callback was typed as `(buf: { data: ArrayBuffer })` — a narrower inline type that hides the `sampleRate` field of `AudioStreamBuffer`. The raw buffer was pushed directly without checking the actual sample rate.

**Fix (B15):** Type the callback as `AudioStreamBuffer` from expo-audio. When `buf.sampleRate !== 16000`, apply a linear-interpolation downsample to 16 kHz before pushing to `buffersRef`.

## Bugs addressed by T06

| Bug | Description |
|-----|-------------|
| B16 | Ask: citation chips show full note path instead of last segment (`split(' â€º ')` never matches because labels use `›`) |
| B17 | Ask: "Download a model" hint renders `â€º` instead of `›` |
| B18 | Ask: model speed line renders `Â·` instead of `·` |

**Root cause (B16–B18):** Three UTF-8 encoding artifacts in `ask.tsx` where `›` (U+203A) was saved as the garbled Latin-1 representation `â€º`, and `·` (U+00B7) as `Â·`.

**Fix:** Replaced each garbled sequence with the correct Unicode character. `CitationChip` now splits on `' › '` so labels show just the last path segment (e.g. `"Section Name"` instead of `"folder/file › Section Name"`).

## Bugs addressed by T07

| Bug | Description |
|-----|-------------|
| B19 | Settings: "Backup &amp; import" label used HTML entity `&amp;amp;` in a JSX attribute string, which React Native does not decode — renders literally as "Backup &amp;amp; import" |
| B20 | Library: `privateCount` derived from already-filtered list → always 0 when `showPrivate=false` → "X folders hidden" message never appears |

**Root cause (B19):** JSX attribute strings are not HTML-decoded in React Native. `label="Backup &amp;amp; import"` passes the literal string `"Backup &amp; import"` to the `SettingsRow` component.

**Fix (B19):** Use the plain character: `label="Backup & import"`.

**Root cause (B20):** `libraryRepo.folders(db, false)` omits private folders from the SQL query (`WHERE is_private = 0`). The `privateCount` was computed by filtering that already-pruned list → always 0 → `ListEmptyComponent` and `ListFooterComponent` both showed the wrong message.

**Fix (B20):** Always fetch all folders (`libraryRepo.folders(db, true)`), filter client-side for display (`allFolders.filter(f => showPrivate || f.is_private !== 1)`), and derive `privateCount` from `allFolders`. The `load` callback no longer depends on `showPrivate` — `useFocusEffect` triggers once on focus and the client-side filter reacts instantly to toggle changes.

## Bugs addressed by T08

| Bug | Description |
|-----|-------------|
| B21 | Review: `today = now.toISOString().slice(0, 10)` (UTC) passed to `buildQueue` and `countToday`, but both expect an IST date. New-card-per-day limit and queue priority tier did not reset at midnight IST — they reset at 5:30 AM IST (UTC midnight) |

**Root cause (B21):** `buildQueue`'s `QueueOptions.today` is documented as "Local date in Asia/Kolkata". Passing UTC instead meant that from midnight IST to 5:30 AM IST, `today` was still the previous IST day. Cards scheduled for the new IST day were not prioritised in the queue (wrong tier), and the new-card limit used the previous day's review count (not reset yet).

**Fix (B21):** `const today = toISTDate(now);` — `toISTDate` was already imported from `src/review/streak`.

## Bugs addressed by T09

| Bug | Description |
|-----|-------------|
| B22 | STAR edit screen used native `KeyboardAvoidingView` from `react-native`. On Android New Architecture this mis-measures the keyboard height (same root cause as B09/T03), so multiline text inputs were hidden behind the keyboard |

**Root cause (B22):** `app/star/[storyId].tsx` imported `KeyboardAvoidingView` from `react-native` core. On New Architecture Android, the core component's inset calculation is broken (D-103). The STAR edit form has 6 multiline fields; without correct keyboard avoidance they scroll behind the keyboard.

**Fix (B22):** Replace the import with `KeyboardAvoidingView` from `react-native-keyboard-controller` — same fix applied to the Ask screen in T03. `KeyboardProvider` is already installed at root (`_layout.tsx`) from T03.

## Bugs addressed by T10

| Bug | Description |
|-----|-------------|
| B23 | Ask: streaming cursor `▌` (U+258C) rendered as garbled `â–Œ` — same Windows-1252 encoding bug as T06, but on the streaming cursor character in `TurnRow` |
| — | Ask: JSDoc comment and inline comment also contained garbled em-dash (`â€"` → `—`) and right-arrow (`â†'` → `→`), consistent fix |

**Root cause (B23):** `app/(tabs)/ask.tsx` was saved with the same UTF-8-as-Latin-1 encoding issue as T06. The streaming cursor `▌` (U+258C, UTF-8 bytes E2 96 8C) was stored as the three Windows-1252 characters â–Œ. The two comment artifacts use the same misencoding for `—` (E2 80 94) and `→` (E2 86 92).

**Fix (B23):** Replaced all three garbled sequences with their correct Unicode characters. Architecture gate test `app/__tests__/t10ask.test.ts` asserts the correct code points are present.

## Bugs addressed by T11

| Bug | Description |
|-----|-------------|
| B24 | Heatmap: day key strings generated as UTC dates (`toISOString().slice(0,10)`) but `activityRepo.heatmap` keys data by IST date — today's heatmap cell shows empty during the midnight-IST to 5:30 AM IST window |
| B25 | Heatmap: `dowOffset` variable computed (`getUTCDay()`) but never used — caused a lint warning |

**Root cause (B24):** `src/ui/Heatmap.tsx` generated day keys by calling `.toISOString().slice(0, 10)` on each UTC `Date`. Activity data is stored and retrieved by IST date strings (via `toISTDate` from `src/review/streak`). During the 5.5-hour window between midnight IST and 5:30 AM IST, the UTC date lags one day behind, so the heatmap looked up the wrong key and showed today's cell as empty even after studying.

**Fix (B24):** Shift each `Date` by `+19800000 ms` (+05:30) before slicing: `new Date(d.getTime() + 19800000).toISOString().slice(0, 10)`. This matches the IST key format used by `activityRepo.heatmap`.

**Fix (B25):** Removed the dead `dowOffset` variable. The column layout already works without it (array slicing into 7-day columns).

## Bugs addressed by T12

| Bug | Description |
|-----|-------------|
| B26 | Review: `reviewRepo.countToday` used `date(rl.reviewed_at)` (UTC) compared against IST `today` — reviews between midnight IST and 5:30 AM IST were not counted, so the new-card daily limit didn't reset at IST midnight |
| B27 | Backup: export filename date computed with `new Date().toISOString().slice(0, 10)` (UTC) — during midnight-5:30 IST window filename showed previous day |
| B28 | Activity: `activityRepo.heatmap` cutoff was UTC (`toISOString().slice(0, 10)`) but activity days are stored as IST — could include one extra historical day at left boundary |

**Root cause (B26–B28):** Same UTC/IST date mismatch as B21/B24. `review_log.reviewed_at` stores UTC ISO timestamps; SQLite's `date()` without a timezone modifier extracts the UTC calendar day. Activity days are stored as IST date strings via `toISTDate`. Two more raw `new Date().toISOString().slice(0, 10)` calls outside the already-fixed screens.

**Fix (B26):** `date(rl.reviewed_at, '+330 minutes')` — SQLite datetime modifier shifts UTC to IST (+5:30 = +330 min) before extracting the date, matching the IST `today` parameter.

**Fix (B27):** `toISTDate(new Date())` imported from `src/review/streak` — backup filename now uses the IST calendar date.

**Fix (B28):** `toISTDate(new Date(Date.now() - weeks * 7 * 86_400_000))` — cutoff now in IST to match activity row keys.

## Bugs addressed by T13

| Bug | Description |
|-----|-------------|
| B29 | Settings/index.tsx: `fontSize: 11` raw numeric value (should be `fontSize.tag`) |
| B30 | Onboarding.tsx: `repoLabel` style `fontSize: 11` raw value (should be `fontSize.tag`) |
| B31 | Drill/[cardId].tsx: `gapHint` style `fontSize: 12` raw value (should be `fontSize.label`) |
| B32 | Settings/backup.tsx: `input` style `fontSize: 15` raw value (should be `fontSize.sm`) |
| B33 | Star/[storyId].tsx: `input` style `fontSize: 16` raw value (should be `fontSize.base`) |
| B34 | Pack/[...path].tsx: checkmark `fontSize: 10` raw value (should be `fontSize.tag`) |
| B35 | Pack/[...path].tsx: timer `fontSize: 20` raw value (no matching token existed — added `fontSize.xl = 20`) |

**Root cause (B29–B35):** Seven raw numeric `fontSize` values in app/ screens. SPEC §2 rule 6 and `check:tokens` require all sizes to come from `src/theme/tokens.ts`. Most had exact token matches; `fontSize: 20` had no match, so a new `xl: 20` token was added between `lead: 18` and `cardTitle: 24` (D-105).

**Fix:** Added `fontSize.xl = 20` to `src/theme/tokens.ts`. Replaced all 7 raw values with their token references. Architecture gate tests in `app/__tests__/t13tokens.test.ts` assert no raw numeric fontSize remains in any of the 5 affected files.

## T14 — Regression pass

Automated checks (typecheck, lint, test, check:tokens): all pass — 1035 tests, 0 typecheck errors, 6 pre-existing lint warnings, check:tokens ok.

Phone regression pass (release build, force-stop, Dark + Light): **blocked — no device connected**. Checks to run when POCO F7 is reconnected:
- Force-stop → relaunch → all models show Ready
- Ask, Quiz, Listen, Drill each complete one real run
- Download survives leaving and returns to correct %
- No content under status bar / gesture bar / keyboard in Dark + Light
- Every route uses ScreenHeader (no hand-made back controls)

## T15 — Audit of unshown screens

Code audit completed 2026-12-22 for: Search + By meaning, Inbox (bookmarks), Mission paths, STAR list, Backup export/import, Mermaid rendering, widget private-filter.

Findings from code audit:
- **Search:** clean — tokens correct, private filtering via SQL, no crashes
- **Inbox:** clean — `is_private` not applicable (user's own starred text); File API uses `Paths.cache` correctly
- **Mission paths:** clean — MMKV skip storage, tokens correct
- **STAR list (index.tsx):** clean — useFocusEffect reloads on focus
- **Backup export/import:** clean — `toISTDate` applied, `parseBackup`/`importBackup` present
- **Mermaid:** `hasMermaid` flag correctly conditional-loads `mermaid.min.js` in template
- **Widget:** `widgetRepo.nextDuePublicCard` SQL filters `is_private = 0` on both card and file — correct

Phone-based visual audit: **blocked — no device connected**. Screens to open when device is reconnected: Search, By meaning toggle, Gaps, Find in note, highlights, bookmarks list, backlinks, interview-tomorrow pack, weak-spot mode, mission paths, widget, reminder firing, backup export → import, onboarding (emulator), font scale 1.3.

## Log

- 2026-12-22 · T15 done (code audit; phone tests blocked)
- 2026-12-22 · T14 done (automated checks; phone tests blocked)
- 2026-12-22 · T13 done
- 2026-12-22 · T12 done
- 2026-12-22 · T11 done
- 2026-12-22 · T10 done
- 2026-12-22 · T09 done
- 2026-12-22 · T08 done
- 2026-12-22 · T07 done
- 2026-12-22 · T06 done
- 2026-12-22 · T05 done
- 2026-12-22 · T04 done
- 2026-12-22 · T03 done
- 2026-12-22 · T02 done
- 2026-12-22 · T01 done (commit ad3a8cf)
