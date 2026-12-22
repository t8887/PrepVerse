# FIX-03 progress tracker

Source: 3-minute screen recording on POCO F7, 2026-12-22.  
41 bugs (B01–B41) grouped into 15 tasks (T01–T15).

## Status

| Task | Scope | Status | Commit |
|------|-------|--------|--------|
| T01 | Model store + file-existence fix + rescue + all screens | ⏳ in progress | — |
| T02 | Download survival + resume + UI | — | — |
| T03 | Ask improvements | — | — |
| T04 | Listen audio (react-native-audio-api) | — | — |
| T05 | Quiz/Drill end-to-end | — | — |
| T06 | — | — | — |
| T07 | — | — | — |
| T08 | — | — | — |
| T09 | — | — | — |
| T10 | — | — | — |
| T11 | — | — | — |
| T12 | — | — | — |
| T13 | — | — | — |
| T14 | — | — | — |
| T15 | — | — | — |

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

## Log

- 2026-12-22 · T01 started (FIX-03.md created, investigation complete)
