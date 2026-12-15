# PrepVerse Android — Claude Code contract

## What this is

Onkar's private, offline Android study app, built with Expo and TypeScript. It syncs the markdown notes from his public repo `t8887/interview-practice` (branch `master`) and lets him read them, search them with exact file references, ask an on-device AI that answers only from the notes (with citations), and review about 1,050 Q&A cards with spaced repetition. Target phone: POCO F7 (Snapdragon 8s Gen 4, 12 GB RAM). The full contract is `docs/SPEC.md`.

## Read before acting

- `docs/SPEC.md`: the source of truth. Tasks are in §18; each lists the sections to read.
- `docs/STATE.md`: current phase and the next task.
- `docs/DECISIONS.md`: choices already made. Don't reopen them; propose an edit instead.

## Session workflow

1. Do one task per session, using a task ID from SPEC §18. Read the sections that task lists.
2. Before coding, list the files you will create or change and any new dependency, with versions taken from current docs. Wait for Onkar's OK on new dependencies.
3. Write the task's tests first, then implement.
4. Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run check:tokens`.
5. Tell Onkar exactly how to run the acceptance check on his POCO F7 dev build.
6. Add one line to `docs/STATE.md`, record any choice in `docs/DECISIONS.md`, then commit as `<type>(<scope>): <ID> <summary>`.

## Hard rules (full list in SPEC §2)

1. **₹0.** No paid service, API key, analytics or crash-reporting SDK.
2. **Offline-first** after the first sync.
3. **Never write to GitHub.** No write tokens, no write scopes.
4. **Network allowlist:** `api.github.com`, `codeload.github.com`, `raw.githubusercontent.com`, and Hugging Face for model downloads the user starts. Call React Native ExecuTorch's `setTelemetryEnabled(false)` at startup.
5. **Private folders** (`06-SQL-MySQL-MongoDB`, `12-Company`, `16-DSA-Practice`, `21-Mock-Interviews`, `22-Revision`) never appear in widgets, notifications or logs. Logs never contain note text.
6. **Tokens only.** Colours, fonts, sizes, spacing, radii and durations come from `src/theme/tokens.ts`. A hex value anywhere else is a defect.
7. **Onkar writes the graph algorithms** (`src/graph/bfs.ts`, `topoSort.ts`, `detectCycle.ts`) as DSA practice. You may add signatures and test fixtures, then review and test. Never write the function bodies first.
8. **TypeScript strict**, no `any`, a one-line JSDoc on every export. Pure modules (`src/content`, `src/render` except the WebView component, `src/search/query|rrf|snippet`, `src/ai/prompt|citations`, `src/review/*`) import nothing from React Native.
9. **Verify APIs.** The spec names APIs as of Dec 2026. Check every library API against the installed version's docs before using it. If they disagree with the spec, follow the docs, record the difference in `docs/DECISIONS.md` and tell Onkar.
10. **Scope.** Do only the current task. Anything else is a proposed spec edit, not code.

## Commands

```bash
npx expo run:android --device   # build and install the dev client on the F7 (after native changes)
npx expo start --dev-client     # day-to-day dev server
npm run typecheck
npm run lint
npm test
npm run check:tokens
npm run parse:repo -- <path-to-a-local-interview-practice-clone>   # parser report
```

## Conventions

- Screens live in `app/` (Expo Router); shared UI lives in `src/ui`. Screens never contain SQL; they use `src/db/repositories`.
- Module files are camelCase `.ts`; components are PascalCase `.tsx`.
- Tests sit in `__tests__/` folders next to the code; fixtures live in `test/fixtures/`. Committed fixtures come only from non-private folders (SPEC §16.2).
- Commits follow Conventional Commits with the task ID, e.g. `feat(search): P1-T09 RRF ranking`.
- A `docs/STATE.md` line looks like `YYYY-MM-DD · ID · result · numbers`.

## Definition of Done (SPEC §19)

The change matches the task and nothing more · all four checks pass · the task's tests exist and pass · it runs on the F7 dev build and the acceptance check is done (UI checked in both themes) · no new network host, no note text in logs, nothing written to GitHub · new dependencies approved and recorded with versions · one `STATE.md` line · one commit with the task ID.

## Working with Onkar

- Senior full-stack engineer (Node.js, TypeScript, React, AWS) who has shipped an Expo app before. Skip TypeScript and React basics; explain Android-native steps (Gradle, Kotlin modules, signing) briefly when they come up.
- Develops on Windows, with the POCO F7 connected over USB.
- Has about 6 hours a week, so keep each session focused on one task.
