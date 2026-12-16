# Interview-practice restructure v2: one-shot prompt for Claude Code

<!-- Written 15 Dec 2026 against t8887/interview-practice @ 7b0b69e. Part 0 is for Onkar; everything after it is for Claude Code. -->

## Part 0. For Onkar: set up once (about 3 minutes)

1. Save this file as `RESTRUCTURE-PROMPT.md` in the root of your local `interview-practice` clone, and open that folder in VS Code. Don't commit anything yourself.
2. Create `.claude/settings.local.json` with the block below. It pre-approves `node`, `npm`, `npx` and `git` commands, blocks force-pushes and history rewrites, and keeps Claude out of your local-only salary folder and PDFs. Deny rules hold in every permission mode.

   ```json
   {
     "permissions": {
       "allow": [
         "Bash(node *)", "Bash(npm *)", "Bash(npx *)", "Bash(git *)",
         "PowerShell(node *)", "PowerShell(npm *)", "PowerShell(npx *)", "PowerShell(git *)"
       ],
       "deny": [
         "Bash(git push --force *)", "Bash(git push -f *)", "Bash(git push --force-with-lease *)",
         "Bash(git filter-branch *)", "Bash(git filter-repo *)", "Bash(git clean *)",
         "PowerShell(git push --force *)", "PowerShell(git push -f *)", "PowerShell(git push --force-with-lease *)",
         "PowerShell(git filter-branch *)", "PowerShell(git filter-repo *)", "PowerShell(git clean *)",
         "Read(./13-Salary-Negotiation/**)", "Edit(./13-Salary-Negotiation/**)", "Read(./**/*.pdf)"
       ]
     }
   }
   ```

3. In the Claude Code chat panel, click the mode name under the prompt box and choose **Auto**. It runs commands and edits files without asking, while a safety check blocks risky actions such as force-pushes. If Auto isn't offered, turn on the VS Code setting `claudeCode.allowDangerouslySkipPermissions` and choose **Bypass permissions**. The deny rules above still apply, but Anthropic recommends bypass mode only on isolated machines, so prefer Auto.
4. Paste this and press Enter:

   ```text
   /goal Execute RESTRUCTURE-PROMPT.md end to end without asking me anything. Done when you print "RESTRUCTURE V2 COMPLETE" after `npm --prefix _meta/tools run check` reports 0 errors and _meta/restructure/REPORT.md is committed, or when you print "RESTRUCTURE V2 STOPPED: <reason>" as its Part 14 allows, or after 300 turns.
   ```

   If `/goal` isn't available, paste: `Read RESTRUCTURE-PROMPT.md completely and execute it end to end. Never ask me anything; keep going until its Definition of Done holds.`
   This is a long run and may span several sessions. If it pauses (usage limit, reload), send `continue`: it resumes from `_meta/restructure/STATE.json`.

---

## Part 1. Mission

You are restructuring Onkar's public interview-prep repo so that one Markdown source reads well in two places:

- **GitHub web**, on desktop and mobile.
- **The PrepVerse Android app**, an offline WebView reader built with markdown-it. It indexes Markdown for search and on-device AI, and turns question blocks into spaced-repetition cards. Its content contract is Part 7 plus the style guide (Part 6).

You have full permission to create, move, edit and delete files in this repo, run commands, install npm packages under `_meta/tools/`, commit, and push, within the rules in Part 2. **Never ask Onkar anything.** When something is ambiguous, take the reading that preserves the most content, log the decision in `_meta/restructure/LEDGER.md`, and continue.

Outcomes, in priority order:

1. **Nothing is lost.** Every word, code block and question survives, verified by the fingerprint gate (§8.3).
2. **No personal identifiers** are left in tracked files (Part 11).
3. **A clean, predictable folder structure** (Part 5).
4. **Every Markdown file follows the content standard** (Part 6) and passes the checker.
5. **Diagrams and images where they teach:** Mermaid plus original SVG, all validated.
6. **The app contract is in place:** `prepverse.yml`, pinned question ids, and generated indexes and footers.
7. **The standard stays in force:** style guide, templates, checker, CI, an updated `CLAUDE.md`, and updated `/prep-*` commands.

---

## Part 2. Operating rules

| # | Rule |
| --- | --- |
| R1 | **Never ask.** Decide, log in `LEDGER.md`, continue. Stop only for the cases in Part 14. |
| R2 | **Preserve content.** Never delete, shorten, paraphrase or "improve" existing technical text, code, answers, numbers, or the owner's finalised answers (`10-Interview-Prep`, series `F`). Allowed: move, split, merge with verification, reformat, re-level headings, wrap answers, convert syntax, redact privacy items (Part 11), and **add** material (TL;DRs, short answers, captions, diagrams, images, indexes, links). If you think existing content is wrong, leave it and list it under "Suspected errors" in `REPORT.md`. |
| R3 | **Lossless gate.** Run `npm --prefix _meta/tools run fingerprint` after every phase and fix every failure before moving on. |
| R4 | **Only Markdown is content.** The app syncs `.md` files plus images under `assets/`. Non-Markdown files may exist only in `06-SQL-MySQL-MongoDB/playground/` (a runnable tool; leave its code files as they are), `**/assets/`, `_meta/tools/`, `_meta/**/*.json`, `.claude/`, `.github/`, `.vscode/extensions.json`, root dotfiles and `prepverse.yml`. |
| R5 | **Git safety.** Work on branch `restructure/v2`. Use `git mv` for moves. Make one logical change per commit, as `type(restructure): summary` (Conventional Commits). Never force-push, rewrite history, delete branches or tags, run `git clean`, commit ignored files, or touch `13-Salary-Negotiation/` or `*.pdf`; those are local-only private files. |
| R6 | **Windows.** Onkar uses Windows 11, VS Code, Git Bash and PowerShell, and Node 22. Write all tooling as Node ESM scripts. Use forward slashes in repo paths. Read files with CRLF→LF normalisation and write LF. Don't depend on bash-only tools (`sed -i`, `find -exec`, `make`). |
| R7 | **Context.** Never read a file over 1,500 lines in one go: run `npm --prefix _meta/tools run outline -- <file>` and read ranges. Keep progress in `_meta/restructure/STATE.json` and `LEDGER.md`. On every start or resume, read `STATE.json` first and continue from the first unfinished step. |
| R8 | **Verify, don't assume.** Check package versions with `npm view <pkg> version`, read `--help`, and confirm current GitHub Action majors before using them. |
| R9 | **Subagents** are allowed in Phase 5 only: one folder per subagent, at most two at a time, on disjoint folders. Give each the path of `_meta/STYLE-GUIDE.md`, its file list and the §10.2 checklist. Forbid commits and edits outside its folder. You review, run `check`, and commit. |
| R10 | **Public repo.** This file and everything you write will be public. Never write a personal identifier into any tracked file, including the ledger, the report and commit messages. |

---

## Part 3. Repo facts at 7b0b69e (your baseline will be the source of truth)

| Fact | Value |
| --- | --- |
| Markdown files | 158 (142 outside `.claude/`), about 593,000 words |
| Largest files (words) | `12-Company/prutech-john-deere/prutech-john-deere-nodejs-aws-prep.md` 97k · `12-Company/particle41/particle41-interview-prep.md` 47k · `_meta/REPOSITORY_ANALYSIS.md` 40k · `10-Interview-Prep/02-managerial-technical-round-prep.md` 29k · `12-Company/recro-cheq-nodejs-prep.md` 23k · `12-Company/capgemini-L2-interview-prep.md` 21k |
| Code blocks | 1,740; 379 have no language (252 are ASCII-art diagrams: 81 in `07-System-Design`, 133 in `12-Company`, 15 in `03-NodeJS`) |
| Mermaid blocks | 26 (25 flowchart, 1 sequence) |
| `<details>` blocks | 539; 43 have no blank line after `</summary>`, so their Markdown renders as raw text on GitHub |
| Headings | 213 contain emoji; 21 contain bold; 49 duplicate slugs inside a file; 14 files have zero or several H1s (`14-Design-Patterns/*` have none; `12-Company/particle41/P41.md` has 27); 16 files skip heading levels |
| Tables | 535; 35 have 5 or more columns (mostly in 12-Company) |
| Links | 522 relative; 10 broken (below); 12 `[[wikilinks]]`; 14 link to a folder; `<a id>` anchors in `12-Company/recro-cheq-nodejs-prep.md` |
| Other markup | 146 two-space hard breaks; 19 bare `<T>`-style words that GitHub hides (`02-TypeScript/02-utility-types.md`, `04-React/06-mnc-frequently-asked.md`); 1,024 code lines over 80 characters |
| Frontmatter | 18 files (keys `topic level status last_reviewed next_review`, plus `sources_verified`, `role`, `vendor`, `client`, `tags`, `created`) |
| Question-like headings | QH `### Q1: …` 439 · QD `### Q1 — …` 159 · LN `### F1 · …` 67 · QB `**Q1: …**` 356 · HQ `### …?` 17 (some are section titles) · `### Puzzle N —` 48 · `### Problem N —` 58 · `### Question N` 6 (puzzle and problem answers sit apart in `01-JavaScript/06-answers.md`) |
| Non-Markdown | 2 Windows binaries at the root (`Xbox Accessories Installer.exe`, `Microsoft.Services.Store.winmd`); `01-JavaScript/Practice/*.js`, `02-TypeScript/Practice/Test.ts`, `16-DSA-Practice/design/*.js`; 3 `12-Company/*/questions.json`; the SQL playground; `_meta/*.json` |
| Obsolete | `.claude/commands/pv-*.md` and the PrepVerse section of `CLAUDE.md` point to the deleted `prepverse/` folder |
| Local-only private | `13-Salary-Negotiation/` and `*.pdf` are git-ignored and exist only on Onkar's PC; never read or move them |

**Broken links to fix:**

- `06-SQL-MySQL-MongoDB/playground/README.md` links to `./VERIFICATION.md` (generated by `verify.sh`; not tracked) and to `../../.vscode/extensions.json` and `settings.json` (ignored).
- `08-DSA/12-prefix-sum.md` links to `./19-bit-manipulation.md`, and `08-DSA/14-backtracking.md` links to `./18-greedy.md` (planned, missing).
- `12-Company/INDEX.md` and `12-Company/teksystems-hsbc/README.md` (two places) link to a wrong path for the teksystems guide.
- `12-Company/particle41/particle41-interview-prep.md:1467` links to `prepverse/docs/ARCHITECTURE.md` (deleted).
- `14-Design-Patterns/fundamentals/solid-principles.md:56` links to `../singleton/README.md`.

**Privacy findings** (locations only):

- A recruiter's name, email and phone: `12-Company/teksystems-hsbc/teksystems-hsbc-nodejs-backend.md` line 5.
- A person's corporate email: `12-Company/infosys-L2-interview-prep.md` line 50.
- The owner's phone number and email, written as strip-list values: `.claude/commands/prep-salvage.md` line 25 and `_meta/salvage-plan-12-Company.md` line 39.
- About 200 `₹` / `LPA` / `CTC` / `Candidate ID` hits across 25+ files, mostly in `12-Company`. Classify each one (Part 11).
- Fake example secrets in code samples (`sk_live_…`, `"prod-password"` in particle41 files) are teaching examples: leave them.
- The playground's `seed.sql` and `generate_seed.ts` hold synthetic emails and phone numbers: allowlist them.

---

## Part 4. Decisions already made (don't revisit)

- The repo stays **public**. The app reads it read-only and never writes back; the `next_review` and `last_reviewed` fields stay Onkar's to edit by hand.
- **Private folders (app-level):** `06-SQL-MySQL-MongoDB`, `12-Company`, `16-DSA-Practice`, `21-Mock-Interviews`, `22-Revision`. Keep these names exactly, and declare them in `prepverse.yml`.
- **Only Markdown, plus images it references, reaches the app.**
- **Folder numbers stay.** `13` stays reserved for the local-only folder.
- **Images use the portfolio's paper/olive palette** (§6, section 9 of the guide).
- The web PrepVerse was removed from this repo: delete the `pv-*` commands, the `CLAUDE.md` section and the dead links.
- **The 12-Company salvage-and-delete plan is not executed.** Folder 12 stays as a private app folder. Keep `_meta/salvage-*` as history, update its paths, and remove the literal identifiers from it.

---

## Part 5. Target structure

### 5.1 Rules

- **Top-level folders** keep `NN-Title-Case/`. Each content folder and sub-folder (not `assets/` or the playground's code folders) gets a `README.md`, its index page.
- **Ordered content files** are named `NN-kebab-case.md` and numbered contiguously from `01`. `00-` is allowed for a cheatsheet. **Reference collections** use plain `kebab-case.md` (company extras, practice scratchpads). Names are lowercase ASCII, digits and hyphens, at most 60 characters.
- **Kept uppercase names:** `README.md`, `CLAUDE.md`, `TRACKING.md`, `LOG.md`, and the existing `_meta/*.md` docs. Those are referenced everywhere; don't rename them.
- **Depth:** at most 3 levels below the root.
- **Images:** `<top-folder>/assets/<file-stem>--<slug>.svg`.
- **Splitting:** any file over **15,000 words** outside `_meta/` becomes a folder: `README.md` (index) plus parts `01-<slug>.md` … (§5.4). Count words as whitespace-separated tokens in the body, with frontmatter excluded and code included.
- **The root holds only** `README.md`, `CLAUDE.md`, `TRACKING.md`, `prepverse.yml`, dotfiles, `.claude/`, `.github/`, `.vscode/`, `_meta/` and the numbered folders.

### 5.2 Moves and renames (from → to)

If a file exists that isn't listed here, place it using the §5.1 rules and log it. Never drop a file.

| From | To |
| --- | --- |
| `the-keel.md` | `_meta/the-keel.md` |
| `01-JavaScript/Practice/1.js` | `01-JavaScript/practice/01-scratchpad.md` (convert, §5.6) |
| `01-JavaScript/Practice/debounce-throttle.js` | `01-JavaScript/practice/02-debounce-throttle.md` (convert) |
| `01-JavaScript/05-tricky-output-puzzles.md` + `06-answers.md` | `01-JavaScript/05-output-puzzles.md` + `06-coding-problems.md` (merge, §5.5) |
| `02-TypeScript/Practice/Test.ts` | `02-TypeScript/practice/01-scratchpad.md` (convert) |
| `04-React/08-testing.md` | `04-React/07-testing.md` |
| `06-SQL-MySQL-MongoDB/COMPATIBILITY.md` | `06-SQL-MySQL-MongoDB/06-mysql-8-4-lts-compatibility.md` |
| `06-SQL-MySQL-MongoDB/MIGRATION_NOTES.md` | `06-SQL-MySQL-MongoDB/playground/migration-notes.md` |
| `07-System-Design/in-depth/01-system-design-interview-prep.md` | `07-System-Design/05-deep-dives/README.md` |
| `07-System-Design/in-depth/0N-*.md` (8 files) | `07-System-Design/05-deep-dives/0N-*.md` (same names) |
| `10-Interview-Prep/02-managerial-technical-round-prep.md` | `10-Interview-Prep/02-managerial-technical-round/` (split) |
| `12-Company/INDEX.md` | `12-Company/README.md` |
| `12-Company/bolttech-multivision-interview-prep.md` | `12-Company/bolttech-multivision/README.md` |
| `12-Company/capgemini-L2-interview-prep.md` | `12-Company/capgemini-l2/` (split) |
| `12-Company/citiustech-L1-interview-prep.md` | `12-Company/citiustech-l1/README.md` |
| `12-Company/coforge-tech-lead/coforge-prep.md` | `12-Company/coforge-tech-lead/README.md` |
| `12-Company/deloitte-interview-prep.md` | `12-Company/deloitte/README.md` |
| `12-Company/deloitte-cyber-1hour-cram.md` | `12-Company/deloitte/cyber-1-hour-cram.md` |
| `12-Company/encora-L2-backend-engineer.md` | `12-Company/encora-l2-backend/README.md` |
| `12-Company/EY-HDFC-Ergo-Apigee/interview-prep.md` | `12-Company/ey-hdfc-ergo-apigee/README.md` |
| `12-Company/guardian-india/guardian-prep.md` | `12-Company/guardian-india/README.md` |
| `12-Company/HCLTech_MERN_Interview_Prep.md` | `12-Company/hcltech-mern/README.md` |
| `12-Company/infosys-L2-interview-prep.md` | `12-Company/infosys-l2/README.md` |
| `12-Company/kaiser-permanente-node-fullstack.md` | `12-Company/kaiser-permanente/README.md` |
| `12-Company/metron-security-doselect-prep.md` | `12-Company/metron-security/README.md` |
| `12-Company/particle41/particle41-interview-prep.md` | `12-Company/particle41/` (split; the split index becomes `README.md`) |
| `12-Company/particle41/P41.md` | `12-Company/particle41/technical-interview-prep.md` |
| `12-Company/persistent-aws-backend-developer.md` | `12-Company/persistent-aws-backend/README.md` |
| `12-Company/prutech-john-deere/prutech-john-deere-nodejs-aws-prep.md` | `12-Company/prutech-john-deere/` (split) |
| `12-Company/recro-cheq-nodejs-prep.md` | `12-Company/recro-cheq/` (split) |
| `12-Company/tcs-L2-hr-preparation.md` | `12-Company/tcs-l2-hr/README.md` |
| `12-Company/teksystems-hsbc/teksystems-hsbc-nodejs-backend.md` | `12-Company/teksystems-hsbc/nodejs-backend-guide.md` |
| `12-Company/voyatek/voyatek-senior-node-developer-prep.md` | `12-Company/voyatek/README.md` |
| `14-Design-Patterns/fundamentals/solid-principles.md` | `14-Design-Patterns/01-fundamentals/01-solid-principles.md` |
| `14-Design-Patterns/fundamentals/dry-kiss-yagni.md` | `14-Design-Patterns/01-fundamentals/02-dry-kiss-yagni.md` |
| `14-Design-Patterns/fundamentals/coupling-vs-cohesion.md` | `14-Design-Patterns/01-fundamentals/03-coupling-vs-cohesion.md` |
| `14-Design-Patterns/fundamentals/composition-vs-inheritance.md` | `14-Design-Patterns/01-fundamentals/04-composition-vs-inheritance.md` |
| `14-Design-Patterns/fundamentals/anti-patterns.md` | `14-Design-Patterns/01-fundamentals/05-anti-patterns.md` |
| `14-Design-Patterns/creational/singleton/README.md` | `14-Design-Patterns/02-creational/01-singleton.md` |
| `14-Design-Patterns/creational/factory/README.md` | `14-Design-Patterns/02-creational/02-factory.md` |
| `14-Design-Patterns/todo.md` | merged into `14-Design-Patterns/README.md` as a "Roadmap" task list (`[~]` becomes `- [ ] … (in progress)`), then deleted |
| `15-AWS-Services/compute.md`, `storage.md`, `databases.md`, `networking.md`, `messaging-integration.md`, `iac-devops.md`, `security.md`, `analytics-search.md` | `01-compute.md`, `02-storage.md`, `03-databases.md`, `04-networking.md`, `05-messaging-integration.md`, `06-iac-devops.md`, `07-security.md`, `08-analytics-search.md` (the order the folder README already uses) |
| `16-DSA-Practice/design/lru-cache.js`, `lfu-cache.js`, `trie.js` | `16-DSA-Practice/design/01-lru-cache.md`, `02-lfu-cache.md`, `03-trie.md` (convert, DSA-solution template) |
| `17-CS-Fundamentals/os/`, `networking/`, `database-internals/` | `17-CS-Fundamentals/01-os/`, `02-networking/`, `03-database-internals/` |
| `20-Redis-OpenSearch/redis/`, `opensearch/` | `20-Redis-OpenSearch/01-redis/`, `02-opensearch/` |

**New files to create:**

- A `README.md` in every folder and sub-folder that lacks one: 01–10, 17, 20, `practice/`, `design/`, `01-fundamentals/`, `02-creational/`, `_meta/`.
- `prepverse.yml` (Part 7).
- `_meta/STYLE-GUIDE.md` (Part 6) and `_meta/templates/*.md` (Appendix A).
- `_meta/tools/**` (Part 8).
- `_meta/restructure/{PROMPT.md,STATE.json,LEDGER.md,PLAN.md,moves.json,CHECK.md,REPORT.md}`.
- `06-SQL-MySQL-MongoDB/playground/solutions/README.md`, generated from the `.sql` files and marked "generated, edit the .sql files".
- `.claude/commands/prep-format.md`, `.github/workflows/content-check.yml` and `.vscode/extensions.json`.

**Deletions:**

- The two root binaries.
- `.claude/commands/pv-next.md`, `pv-review.md`, `pv-ship.md`, `pv-task.md`.
- The three `questions.json` files, only after §5.5 verification.
- `01-JavaScript/06-answers.md`, after its merge.
- `14-Design-Patterns/todo.md`, after its merge.
- The converted `.js` and `.ts` files, after verification.

### 5.3 Company folders

Every company becomes `12-Company/<slug>/README.md` (the main prep doc), plus optional extras or parts in the same folder. `12-Company/README.md` keeps its curated company table, with paths updated. It also gets a one-line note that company folders are private in the app.

### 5.4 Splitting files over 15,000 words

Split these: prutech-john-deere, particle41-interview-prep, managerial-technical-round, recro-cheq and capgemini-L2. Don't split anything under `_meta/`.

- **Split only at H2 boundaries.** Group H2 sections in order into parts of 2,000–6,000 words. Never split inside an H2 unless that H2 alone is over 8,000 words; then split it at H3 boundaries.
- **The index (`README.md`) gets:**
  - the original frontmatter, re-titled as needed;
  - the original H1;
  - everything before the first H2;
  - any "Table of contents" or "Read this first" H2;
  - a generated parts list between index markers.
- **Each part gets:**
  - frontmatter with `title`, `part: "n/N"`, and the parent's tags and level;
  - a single H1. If the part holds one H2 section, promote that H2 to H1 and move its sub-headings up one level. If it holds several, add a new H1 with a group title and keep the H2s as they are;
  - the section content, unchanged.
- **Links.** Rewrite every anchor link into and out of the split file, across the whole repo, to `part-file#anchor` (§8.4).
- **Fingerprint.** The group made of the original file and all its parts must pass.

### 5.5 Merges and JSON verification

- **`01-JavaScript` puzzles.** `05-tricky-output-puzzles.md` has Part 1 (48 output puzzles) and Part 2 (54 coding problems, numbered 49–102). Their answers live in `06-answers.md` under matching "Puzzle N" and "Problem N" headings.
  - Produce `05-output-puzzles.md` (puzzles `P1`–`P48`) and `06-coding-problems.md` (problems `C49`–`C102`).
  - Each question keeps its prompt code visible and gets its answer from `06-answers.md` inside `<details><summary>Output and why</summary>`, or `<summary>Solution</summary>` for problems.
  - Quick-reference sections go with their part.
  - Delete `06-answers.md` only when the fingerprint group {05, 06 old} → {05, 06 new} passes and every answer was placed. Log any puzzle without an answer.
- **`questions.json` files** (healthsystems, setu-health, teksystems-hsbc). For each JSON item, find its question in the sibling `README.md` by normalised text (fuzzy match: 90% token overlap) and confirm at least 90% of its answer tokens are present.
  - Append missing items to the README under `## More questions (from questions.json)` as Q-blocks.
  - Then `git rm` the JSON. Log the counts (found and appended).

### 5.6 Converting code files to Markdown

- **DSA solutions** (`16-DSA-Practice/design/*.js`) use `_meta/templates/dsa-solution.md`. Summarise their header comments in its metadata table.
- **Scratchpads** (`Practice/*`) get only frontmatter, an H1, a one-line "What this is" note and the code block.
- **In both,** the original file text goes verbatim, header comments included, into one fenced block with the right language.

The fingerprint must confirm that the full original file text appears byte-for-byte (after LF normalisation) inside the block. Update `16-DSA-Practice/README.md` so the solve method saves solutions as `.md` from `_meta/templates/dsa-solution.md` instead of `.js`.

---

## Part 6. Content standard: write this block verbatim to `_meta/STYLE-GUIDE.md`

Copy the text **inside** the four-backtick fence between the two markers (not the fence lines) into the file. Replace `{TODAY}` with the run date.

<!-- STYLE-GUIDE:BEGIN -->
````markdown
---
title: Content style guide
description: How every Markdown file here is structured so it reads well on GitHub and in the PrepVerse app.
tags: [meta, style-guide]
status: solid
updated: {TODAY}
---

# Content style guide

One Markdown source, two readers: GitHub (web, desktop and mobile) and the PrepVerse Android app, an offline reader that also turns questions into review cards. Everything below uses only features both support. Before every commit, run `npm --prefix _meta/tools run check`; it must report 0 errors.

## 1. Folders and files

- Top-level folders are `NN-Title-Case/`. The numbers are stable, and 13 is reserved for a local-only folder. `prepverse.yml` lists the folders, their app titles, order and privacy.
- Every content folder and sub-folder (not `assets/`) has a `README.md`: its index page.
- Name content files `NN-kebab-case.md` when reading order matters, and `kebab-case.md` in reference collections. Use lowercase ASCII, digits and hyphens, at most 60 characters.
- Keep at most three levels below the root.
- Put images in `<top-folder>/assets/<file-stem>--<slug>.svg`.
- A file over 15,000 words becomes a folder: `README.md` (index) plus parts `01-….md`.
- Only Markdown is content. Other files live only in `06-SQL-MySQL-MongoDB/playground/`, `**/assets/`, `_meta/tools/`, `_meta/**/*.json`, `.claude/`, `.github/`, `.vscode/extensions.json`, and root config files (`prepverse.yml`, dotfiles).

## 2. File anatomy

1. Frontmatter (section 3).
2. `# Title`: exactly one H1, the same text as `title`.
3. An optional intro of one to three sentences saying what the file answers.
4. The TL;DR alert (section 6).
5. An optional `## Prerequisites` list of links.
6. Sections (H2), sub-sections (H3) and questions (section 5).
7. `## Related`: two to five links.
8. The navigation footer (generated, section 11).

## 3. Frontmatter

```yaml
---
title: Node.js event loop
description: How Node schedules callbacks across V8, libuv and the OS.
tags: [nodejs, event-loop, libuv]
level: advanced
status: solid
updated: 2026-12-15
---
```

| Key | Required | Rule |
| --- | --- | --- |
| `title` | yes | Plain text, equal to the H1 |
| `description` | yes | One sentence, at most 160 characters |
| `tags` | yes | 2–6 lowercase kebab-case tags; the first is the folder tag |
| `level` | content files | `beginner`, `intermediate`, `advanced` or `expert` |
| `status` | content files | `draft`, `in-progress`, `solid`, `needs-review` or `archived` |
| `updated` | yes | `YYYY-MM-DD` of the last content change |
| `last_reviewed`, `next_review` | no | Onkar's manual review dates; tools never change them |
| `series` | when letters other than Q are used | Map of letter to label, e.g. `{P: Output puzzle, C: Coding problem}` |
| `part` | split parts | `"2/6"` |

Other existing keys (`sources_verified`, `role`, `vendor`, `client`, `created`) may stay. The root `README.md`, `CLAUDE.md` and `.claude/**` have no frontmatter.

## 4. Headings

- One H1, then H2 sections and H3 sub-sections or questions. Use H4 rarely, and never skip a level.
- Use sentence case and keep acronyms (AWS, SQL, JWT). No emoji, bold or links in headings; inline code is fine.
- Keep headings to 80 characters; questions may run to 140.
- Keep headings unique within a file so anchors stay stable.
- Add a heading every 300–500 words of prose.

## 5. Questions (the app turns these into review cards)

```markdown
### Q7. What does `process.nextTick` do? `Medium`

<!-- qid: 3f9c2a7d10b4e6a1 -->

**Where asked:** Razorpay, Swiggy

**30-sec answer:** It queues a callback that runs right after the current operation, before promise callbacks and before the event loop moves on.

<details>
<summary>Answer</summary>

The full answer: paragraphs, lists, code, tables, a diagram.

**Follow-ups:**

- How does it differ from `setImmediate`?

</details>
```

- **Heading.** Write `### <S><n>. <question>`.
  - `S` is `Q`, or a letter declared in frontmatter `series`. Common letters: `P` output puzzle, `C` coding problem, `S` scenario, `T` technical, `M` managerial, `B` behavioral, `F` finalised answer.
  - `n` is 1–999. Keep existing numbers, and number new questions after the file's highest.
  - Use H3, or H4 when the question sits under an H3 group.
  - An optional difficulty tag goes last: `` `Easy` ``, `` `Medium` ``, `` `Hard` ``, `` `Very Hard` `` or `` `Tricky` ``.
- **Repeated generic questions** get a short descriptor: `### Q3. What is the output? — var in a for loop`.
- **`<!-- qid: … -->`** is 16 hex characters, pinned once by `npm run ids`. Never edit, copy or reuse one.
- **Visible part, in this order (all optional):**
  1. the question material (code to read, a scenario, a table);
  2. `**Where asked:**`;
  3. `**Why asked:**`;
  4. `**30-sec answer:**` (at most 45 words, spoken style);
  5. `**Keyword flow:**`.
- **Hidden part.** Everything else goes inside exactly one `<details>` block. Its summary is `Answer`, `Solution`, `Output and why`, or `Approach and code`. Leave a blank line after `<summary>…</summary>` and before `</details>`.
- **Inside `<details>`,** use no headings (write bold labels such as `**Approach**` instead) and no alerts.

## 6. Callouts (GitHub alerts)

| Alert | Use for |
| --- | --- |
| `> [!NOTE]` | The TL;DR at the top of a file (first line `**TL;DR**`) or background |
| `> [!TIP]` | An interview tip, a mnemonic, how to say it |
| `> [!IMPORTANT]` | A must-know rule or definition |
| `> [!WARNING]` | A common mistake or trap |
| `> [!CAUTION]` | A production or security risk |

Put alerts at the top level only, never inside a list, a `<details>` block or another quote. Never put two in a row. Use about one per 600 words, plus the TL;DR.

```markdown
> [!NOTE]
> **TL;DR**
> - One idea to remember.
> - The second idea.
> - The trade-off or trap.
```

## 7. Code

- Always use backtick fences with a language: `js`, `ts`, `jsx`, `tsx`, `sql`, `bash`, `powershell`, `json`, `yaml`, `text`, `mermaid`, `python`, `java`, `css`, `html`, `graphql`, `dockerfile`, `xml`, `ini`, `hcl`, `prisma`, `groovy`, `csharp` or `markdown`. Use `text` for output, logs, folder trees and plain-text diagrams.
- Put `**Output:**` above an output block.
- In new code, keep lines to 80 characters, indent with 2 spaces, no tabs, and write comments that say why. Don't reformat existing code.

## 8. Diagrams (Mermaid)

- **Allowed types:** `flowchart`, `sequenceDiagram`, `classDiagram`, `stateDiagram-v2`, `erDiagram`, `gitGraph`, `pie`. Others (mindmap, timeline, block, architecture, sankey, xychart, quadrant, C4, kanban, packet, radar, treemap) aren't drawn the same way everywhere, so don't use them.
- **Shape and size.** Use `flowchart TD` unless a left-to-right flow has at most 4 nodes. Keep to 15 nodes and 5-word labels. Quote labels with punctuation: `A["fs.readFile()"]`.
- **First lines inside the fence:** `accTitle:` and `accDescr:`, one sentence each.
- **Caption.** Put a line directly above the fence: `_Figure: what the diagram shows._` Viewers that can't draw Mermaid still get the point.
- **No styling.** No `%%{init}%%`, `classDef`, `style`, `linkStyle`, `click`, or HTML in labels other than `<br/>`. GitHub and the app colour diagrams to match their theme.
- **Converted ASCII art** keeps the original, unchanged, in a `<details>` block titled `Text diagram` directly below the Mermaid version, inside a `text` fence.

## 9. Images

- **Sources.** Draw original SVG for this repo. No copied or hotlinked images. Use PNG or WebP only for screenshots Onkar owns.
- **Embedding.** Write `![One sentence saying what the image shows](./assets/file--slug.svg)` with a relative path, then a caption line below: `_Figure: …_`. Keep alt text to about 125 characters.
- **SVG size.** Use `viewBox="0 0 640 H"` with `width="640"` and `height="H"` (H at most 960), and keep the file to 60 KB.
- **Background.** Give every image an opaque card, `<rect width="100%" height="100%" rx="16" fill="#f4f2e6" stroke="#cfcac1"/>`, so it reads the same in light and dark themes.
- **Colours.** Ink `#0f0e0c`, muted `#4d4840`, accent `#3b4320`; highlight fills `#e4e9a6` and `#d8de8a`; neutral fill `#eeebe5`.
- **Fonts.** Text uses `'Instrument Sans','Segoe UI',Roboto,Helvetica,Arial,sans-serif`; code uses `'Geist Mono',ui-monospace,Consolas,monospace`. Text is at least 16 px, with at most 14 labels.
- **Accessibility.** Set `role="img"` and include `<title>` and `<desc>`.
- **Not allowed:** `<script>`, `<foreignObject>`, event attributes, or external fonts, images or CSS.

## 10. Tables

- Always include a header row. Keep to 4 columns (5 at most) and short cells (about 12 words). Use `—` for an empty cell, and escape pipes inside code as `\|`.
- For wider data, use two tables, transpose it, or write a list of `**Key:** value` lines.

## 11. Links and navigation

- **Relative links to files only,** like `[Event loop](../03-NodeJS/01-event-loop.md#phases)`. Link to a folder through its `README.md`.
- **Anchors** are GitHub slugs: lowercase, punctuation removed, spaces turned into hyphens, `-1` and `-2` added to repeats.
- **Not allowed:** wikilinks, absolute links to this repo, bare URLs (write `<https://…>` or give the link text), and link text like "here" or "click".
- **YouTube** links look like `[![Watch: Title](https://img.youtube.com/vi/ID/hqdefault.jpg)](https://www.youtube.com/watch?v=ID)`; the app shows them as a Watch card.
- **Generated blocks.** Footers between `<!-- nav:start -->` and `<!-- nav:end -->`, and README tables between `<!-- index:start -->` and `<!-- index:end -->`, are generated by `npm run index`; never edit them by hand. The app hides the footer.

## 12. Text

- Keep paragraphs to four sentences. Use `-` for lists and nest at most two levels.
- Use `**bold**` for labels and key terms and `_italic_` for captions. Don't use ALL CAPS for emphasis.
- A hard line break is a trailing backslash `\`, never two spaces.
- **HTML allowed:** `<details>`, `<summary>`, `<br>`, `<kbd>`, `<sup>`, `<sub>`, `<picture>`, `<source>`, `<img>` (local images only), and comments. Nothing else: no `div`, `span`, `style` or `a`.
- Put generic types and placeholders in code, like `` `Promise<T>` `` or `` `<dealerId>` ``: a bare `<T>` disappears on GitHub.
- Use emoji sparingly in body text and tables (✅ ❌ ⚠️), never in headings.

## 13. Phone check

- Diagrams fit a phone: TD direction, at most 15 nodes, short labels.
- Tables have at most 4 columns.
- New code lines are at most 80 characters.
- Every wide ASCII drawing has a Mermaid version.
- There's a TL;DR at the top, and headings come often enough to navigate.

## 14. Privacy (this repo is public)

Never commit:

- phone numbers, personal emails, a home address or locality;
- salary, CTC, LPA or ₹ compensation figures, or offer details;
- candidate, application or portal IDs, or interview links;
- names or contact details of recruiters and interviewers.

Keep them in `_meta/private-local/`, which is git-ignored and never reaches GitHub or the app. Company names, public job requirements and domain numbers are fine.

## 15. Tools

| Command (from the repo root) | Does |
| --- | --- |
| `npm --prefix _meta/tools run check` | Every check; must print `0 errors` |
| `npm --prefix _meta/tools run fix` | Safe mechanical fixes, then `index` |
| `npm --prefix _meta/tools run index` | Rebuilds README index tables and footers |
| `npm --prefix _meta/tools run ids` | Pins `qid`s for new questions |
| `npm --prefix _meta/tools run outline -- <file>` | Headings with line numbers and word counts |
| `npm --prefix _meta/tools run cards` | Question cards as the app will read them |

Templates for new files: `_meta/templates/`.
````
<!-- STYLE-GUIDE:END -->

---

## Part 7. App contract: `prepverse.yml` (write verbatim at the root)

```yaml
# PrepVerse content manifest, read by the PrepVerse Android app on every sync.
# Order here = order in the app. "private: true" hides a folder from widgets and notifications
# and lets the app's Private switch hide it. Content rules: _meta/STYLE-GUIDE.md
version: 2
standard: _meta/STYLE-GUIDE.md
home: README.md
folders:
  - { path: 01-JavaScript, title: "JavaScript" }
  - { path: 02-TypeScript, title: "TypeScript" }
  - { path: 03-NodeJS, title: "Node.js" }
  - { path: 04-React, title: "React" }
  - { path: 05-Redux, title: "Redux" }
  - { path: 06-SQL-MySQL-MongoDB, title: "Databases", private: true }
  - { path: 07-System-Design, title: "System Design" }
  - { path: 08-DSA, title: "DSA" }
  - { path: 09-Agentic-AI, title: "Agentic AI" }
  - { path: 10-Interview-Prep, title: "Behavioral & Managerial" }
  - { path: 11-AI-Risk-Assistant-Project, title: "AI Risk Project" }
  - { path: 12-Company, title: "Company Prep", private: true }
  - { path: 14-Design-Patterns, title: "Design Patterns" }
  - { path: 15-AWS-Services, title: "AWS" }
  - { path: 16-DSA-Practice, title: "DSA Practice", private: true }
  - { path: 17-CS-Fundamentals, title: "CS Fundamentals" }
  - { path: 18-LLD-Machine-Coding, title: "LLD & Machine Coding" }
  - { path: 19-Distributed-Systems, title: "Distributed Systems" }
  - { path: 20-Redis-OpenSearch, title: "Redis & OpenSearch" }
  - { path: 21-Mock-Interviews, title: "Mock Interviews", private: true }
  - { path: 22-Revision, title: "Revision", private: true }
meta: ["README.md", "TRACKING.md", "_meta/*.md"]
exclude:
  - ".claude/**"
  - "CLAUDE.md"
  - "_meta/tools/**"
  - "_meta/templates/**"
  - "_meta/restructure/**"
  - "_meta/private-local/**"
  - "_meta/imported/**"
  - "**/node_modules/**"
assets: ["**/assets/*.svg", "**/assets/*.png", "**/assets/*.webp"]
```

The checker fails if a numbered folder is missing from `folders`, or a listed folder doesn't exist.

---

## Part 8. Tooling (`_meta/tools/`)

### 8.1 Package

- Add `_meta/tools/package.json` (`"type": "module"`, Node ≥ 20) with scripts: `test`, `audit`, `baseline`, `fingerprint`, `outline`, `move`, `split`, `normalize`, `fix`, `index`, `ids`, `cards`, `mermaid-check`, `svg-check`, `privacy-scan`, `preview`, `check`.
- Dependencies, at versions you look up: `markdown-it`, `markdown-it-github-alerts` (or `@mdit/plugin-alert`), `markdown-it-footnote`, `github-slugger`, `js-yaml`, `markdownlint-cli2`, `@mermaid-js/mermaid-cli`, `@resvg/resvg-js`, `fast-xml-parser`, `github-markdown-css`.
- Commit `_meta/tools/package-lock.json`: add `!_meta/tools/package-lock.json` to `.gitignore`, since the root ignores lockfiles.

### 8.2 Shared library (`_meta/tools/lib/`)

- **`scan.mjs`.** One line scanner that every script uses. It tracks fenced code (marker and indent, including fences inside blockquotes and lists), `<details>` depth, blockquotes, HTML comments and frontmatter. It exposes headings, fences, details blocks, links, images and Q-blocks with line ranges.
- **`slug.mjs`.** `github-slugger`, with one fresh slugger per file, fed headings in order.
- **`frontmatter.mjs`.** Parses and serialises with `js-yaml`, preserving key order: `title`, `description`, `tags`, `level`, `status`, `updated`, then the others.
- **`qblock.mjs`.** The patterns below, plus a canonical formatter. Every regex runs on the trimmed line, outside fences, `<details>` and blockquotes. The first match wins, in this order:

```js
export const LEGACY = [
  ['QH', /^(#{2,4})\s*Q(\d+)?\s*[:.)]\s*(.+)$/],
  ['QD', /^(#{2,4})\s*Q(\d+)\s*[—–-]\s*(.+)$/],
  ['PZ', /^(#{2,4})\s*Puzzle\s*#?(\d+)\s*[—–:.-]\s*(.+)$/],
  ['PR', /^(#{2,4})\s*Problem\s*#?(\d+)\s*[—–:.-]\s*(.+)$/],
  ['QN', /^(#{2,4})\s*Question\s*#?(\d+)\s*[—–:.-]\s*(.+)$/],
  ['LN', /^(#{2,4})\s*([A-Z])(\d{1,3})\s*[·:—–-]\s*(.+)$/],
  ['QB', /^\*\*Q(\d+)?\s*[:.)]\s*(.+?)\*\*\s*$/],
  ['HQ', /^(#{3,4})\s+(?![A-Z]\d)(.+\?)\s*(`[^`]+`)?\s*$/], // candidate only; decide per file
];
export const CANONICAL = /^(#{2,4}) ([A-Z])([1-9]\d{0,2})\. (.+?)(?: `(Easy|Medium|Hard|Very Hard|Tricky)`)?$/;
export const QID = /^<!--\s*qid:\s*([0-9a-f]{16})\s*-->$/;
```

- **`git.mjs`.** Wraps `git mv` and `git rm`, and runs `git log -1 --format=%cs -- <path>` for `updated` dates.

### 8.3 Fingerprint (`baseline`, `fingerprint`)

- **`baseline`** writes `_meta/restructure/baseline.json`. For each tracked `.md` file (except `.claude/**` and `CLAUDE.md`) it records:
  - a word multiset: lowercase Unicode letter and number tokens from the body. Exclude frontmatter, HTML comments, URLs and Markdown punctuation.
  - the set of fenced code contents: text between fences, with one level of `> ` removed, LF line endings and trailing spaces trimmed.
  - legacy question counts by pattern.
  - its outgoing link targets.

  For each code file listed for conversion, it records the full text.
- **`fingerprint`** builds groups from `_meta/restructure/moves.json` (moves, splits, merges, conversions and deletions, joined with union-find). For every group it checks:
  - **Words.** The tokens missing from the new files, summed, are at most `max(25, 0.5% of the group's words)`, plus tokens listed in the privacy ledger and in documented replacements (such as a removed `SPOILER ALERT` banner).
  - **Code.** Every baseline code block appears in some file of the group, ASCII art included; that's why converted diagrams keep a `Text diagram` copy. Compare `mermaid` blocks after dropping `accTitle`, `accDescr`, `%%{init…}%%`, `classDef`, `class`, `style` and `linkStyle` lines and collapsing whitespace, since the guide adds or removes exactly those.
  - **Questions.** Canonical cards are at least the strict baseline: QH, QD, LN, QB, PZ, PR and QN, excluding `01-JavaScript/06-answers.md`. HQ conversions come on top.
  - **Conversions.** The original file text appears verbatim inside a fenced block.

  It prints per-group results and exits non-zero on any failure.

### 8.4 Moving and link rewriting (`move`)

`move` applies `moves.json` with `git mv`, then rewrites references across every tracked text file. It uses a map from old path to new path, and from (old path, old anchor) to (new path, new anchor):

- Markdown links, images and reference definitions are resolved from the **old** location of the linking file and rewritten relative to its **new** location.
- Inline-code paths and plain-text paths in `.claude/commands/*.md`, `CLAUDE.md`, `README.md`, `TRACKING.md` and `_meta/**` that exactly match an old repo path are updated.
- Anchors change when headings change (re-levelling, case, emoji removal, Q canonicalisation, splits). Record old and new slugs per file by matching headings in order on their normalised text (case, emoji, number prefix and punctuation ignored), then rewrite every `#fragment` repo-wide.
- Each `<a id="x"></a>` placed right before a heading maps `#x` to that heading's slug, and the tag is removed.

### 8.5 Normaliser (`normalize`, `fix`)

These codemods are idempotent, each has a `--check` mode, and each has unit tests with synthetic fixtures in `_meta/tools/test/fixtures/` (no real private text). They never touch `.claude/**` (command files have their own frontmatter; only `move` updates their paths), `_meta/imported/**`, `_meta/restructure/**`, `_meta/templates/**` or `06-SQL-MySQL-MongoDB/playground/` code files. They run in this order:

1. **Whitespace.** LF endings, no trailing spaces, one final newline, no runs of more than one blank line.
2. **Frontmatter v2.**
   - Rename `topic` to `title`, and add any missing `title` from the H1 or file name.
   - Draft a `description` from the intro, "What this file answers" line or first paragraph (the first sentence, at most 160 characters).
   - Set `tags` from the folder tag plus file-name words.
   - Normalise `level` and `status` values.
   - Set `updated` from git history (the last commit on the old path).
   - Add `series` when non-Q letters are used.
3. **Headings.**
   - Leave exactly one H1: add one if missing, demote extra H1s.
   - Remove level jumps by re-levelling.
   - Strip emoji and bold from heading text.
   - Turn ALL-CAPS headings into sentence case, keeping acronyms from a list (AWS, SQL, JWT, API, TDZ, DSA, LLD, CAP, ACID, HTTP, TCP, UDP, DNS, CDN, S3, SQS, SNS, IAM, VPC, RDS, ECS, EKS, MERN, RTK, JSON, YAML, CSS, HTML, DOM, OS, CPU, I/O, GC, V8, CI, CD, IaC, RAG, LLM, MCP, UPI, PII).
   - Record the anchor map for each change.
4. **Fences.**
   - Use backticks. Give every fence a language: box-drawing or arrow art becomes `text`; a JSON-shaped block becomes `json`; `$ `- or `npm `-led lines become `bash`; SQL keywords make it `sql`; JS syntax makes it `js`; anything else is `text`.
   - Map `javascript` to `js` and `typescript` to `ts` in info strings.
5. **`<details>`.** `<summary>` goes on its own line after `<details>`. Leave a blank line after `</summary>` and before `</details>`.
6. **Q-blocks to canonical form (§6, section 5 of the guide).**
   - Convert QH and QD to `Q`, PZ to `P`, PR to `C`, QN to `Q`, and keep the LN letter.
   - LN headings count as questions only when a file has at least three LN headings with the same letter in a run. So the particle41 `B1`–`B12` bug hunts and the managerial `F`/`T`/`M`/`B` series are questions, but EY's two `L1 —`/`L2 —` round titles stay section headings.
   - Turn QB lines into headings one level below the enclosing section, capped at H4. For an HQ line, convert it only in a file or section that is a question bank; otherwise leave it and log it.
   - `### Scenario N: …?` headings inside Q&A sections become `S<n>.` questions (series `S`). "Why <company>?"-style HR questions in company files become `Q` cards. Headings that describe the company or a round ("What is L2 at TCS?") stay as sections.
   - Move a trailing `(Asked at X, Y)` in a question heading into a `**Where asked:**` line.
   - The answer is the rest of the block. Strip a leading `**A:**`, `**Answer:**` or `A:` label, and unquote one level when the whole answer is a blockquote. Wrap it in one `<details>` block, unless it's already in one.
   - Turn any headings inside the answer into bold labels.
   - `**A (Short version…)**` becomes `**30-sec answer:**`.
   - Questions inside lists or quotes are left alone and logged.
7. **Inline HTML.** Wrap bare `<Word>` text outside code in backticks. Turn `<b>`/`<strong>` into `**`. Remove `<a id>` tags after the anchor map is built. Turn `<br>` in prose into a backslash break; keep it in table cells.
8. **Line breaks.** Two trailing spaces become a trailing `\`.
9. **Links.** Resolve wikilinks to relative links by file stem; if a stem doesn't resolve, use plain text and log it. Make absolute links to this repo relative. Point folder links at the folder's `README.md`.
10. **markdownlint.** Run `markdownlint-cli2 --fix` with the Appendix B config.

### 8.6 Indexes, footers, ids, cards

- **`index`** rebuilds every README's `<!-- index:start -->…<!-- index:end -->` table. The columns are `#`, `Note`, `What it covers` (from `description`) and `Level`; the rows are the folder's files and sub-folder READMEs, sorted by name. It also writes footers:
  - content files get previous and next among their siblings, plus the folder index;
  - split parts get previous and next among the parts, plus the split index;
  - READMEs get `[↑ Parent index](../README.md)`, except the root.

  It also rebuilds the root README's folder table from `prepverse.yml` and each folder README's first paragraph. The curated table in `12-Company/README.md` stays manual (no markers there).
- **`ids`** pins `<!-- qid: … -->` under every canonical question that lacks one. The id is the first 16 hex of `sha1(path + "\n" + normalize(question) + suffix)`:
  - `normalize`: lowercase; strip Markdown (emphasis, code ticks, link syntax); remove the `<S><n>.` prefix and the difficulty tag; collapse whitespace; trim.
  - `suffix` is `"\n#k"` for the k-th repeat (k ≥ 2) of the same normalised text in a file.
  - Never change an existing qid.
- **`cards`** parses every file the way the app will (canonical regex first, legacy patterns as a fallback) and writes `_meta/restructure/cards.json` plus a summary: cards per folder, with an answer, with a 30-sec answer, without a qid, and still in legacy form.

### 8.7 Visual checks (`mermaid-check`, `svg-check`, `preview`)

- **`mermaid-check`** extracts each Mermaid block to a temp file under `_meta/restructure/tmp/` and renders it with `@mermaid-js/mermaid-cli`, reusing one browser when the API allows. In CI, pass a Puppeteer config with `--no-sandbox`. It enforces the allowed types, `accTitle` and `accDescr`, the caption line, no `%%{init}`, `classDef`, `style`, `linkStyle` or `click`, and warns over 20 nodes. A render error is an error.
- **`svg-check`** parses each SVG and enforces the guide's section 9 rules: `viewBox` width 640, height at most 960, background rect, `title` and `desc`, no forbidden elements or external references, font-size at least 16, size at most 60 KB (warn) and 100 KB (error). It rasterises each SVG with `@resvg/resvg-js` to `_meta/restructure/tmp/previews/*.png`.
- **`preview -- <files…>`** renders files with markdown-it, the alert and footnote plugins, `github-markdown-css` and Mermaid in Puppeteer, and saves screenshots at widths 390 and 1012 to `_meta/restructure/tmp/screens/`. Open the PNGs with your Read tool and judge them.

### 8.8 Privacy scan (`privacy-scan`)

- **Phones:** `(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)` and `\+\d{1,3}[\s-]?\d{3,5}[\s-]?\d{3,5}[\s-]?\d{0,5}`.
- **Emails:** anything except the domains `example.*`, `test.com`, `email.com`, `domain.com`, `company.com`, `x.com` and `acme.*`.
- **Money and IDs:** `₹`, `\bLPA\b`, `\bCTC\b`, `\b\d+(\.\d+)?\s?(lakhs?|L|Cr|crore)\b`, `Candidate ID`, `Applicant ID`, `Application ID`.
- **Meeting and test links:** `zoom.us/j/`, `teams.microsoft.com/l/meetup-join`, `meet.google.com/`, `doselect.com`, `hackerrank.com/test`, `codility.com`, `hirevue`.
- **Person labels:** lines starting with `Recruiter:`, `Interviewer:`, `HR:`, `Panel:`, `Hiring manager:` or `TA:` followed by a capitalised name.

Hits are matched against `_meta/tools/privacy-allowlist.json`, which stores `{path, sha1 of the matched text, reason}` and never the text itself. Path allowlists cover `06-SQL-MySQL-MongoDB/playground/seed.sql` and `generate_seed.ts` (synthetic data). The scan covers every tracked text file.

### 8.9 `check`

`check` runs everything and writes `_meta/restructure/CHECK.md`. `--fast` skips Mermaid rendering and SVG rasterising; `--ci` uses the CI Puppeteer config. It exits non-zero on any **error**.

**Errors:**

- markdownlint (Appendix B);
- a broken relative link, missing anchor or missing image;
- invalid frontmatter;
- not exactly one H1, or a heading level jump;
- a legacy QH, QD, PZ, PR, QN or QB pattern, or an LN series of three or more, left in a non-meta file (HQ headings kept as sections are fine), or a canonical question without its `<details>` when it has answer text;
- a missing qid (from Phase 7 on);
- a nested or invalid alert;
- HTML outside the allowlist, or bare `<Word>` text;
- a Mermaid violation or render failure, an SVG violation, or missing alt text;
- an unallowlisted privacy hit;
- a naming violation, a content folder without `README.md` (numbered folders and their sub-folders, plus `_meta/`; not `assets/`, `.claude/`, `_meta/tools|templates|imported|restructure|private-local/` or the playground's `expected/`), or a mismatch with the manifest;
- a non-Markdown file outside the R4 locations;
- a file over 15,000 words outside `_meta/`;
- a fingerprint failure (while a baseline exists).

**Warnings:**

- a table with more than 4 columns;
- a paragraph over 120 words;
- a topic file without a diagram;
- a content file without a TL;DR alert;
- a card without an answer, or (in public folders) without a 30-sec answer;
- a heading over 90 characters;
- a Mermaid diagram over 20 nodes;
- an SVG over 60 KB.

The checker ignores `.claude/**`, `_meta/imported/**`, `_meta/restructure/**`, `_meta/private-local/**` and `node_modules`. Run frontmatter and structure rules on `_meta/*.md` too, but skip Q-block and enrichment rules there.

### 8.10 Tests

`node --test` covers:

- the scanner: fences inside lists, quotes and `<details>`, and `<details>` on one line or split across lines;
- each legacy-to-canonical conversion;
- answer wrapping and unquoting;
- the anchor map;
- link rewriting from old and new locations;
- the splitter;
- frontmatter round-trips;
- qid stability and repeat suffixes;
- fingerprint groups;
- privacy patterns;
- `index` idempotency.

---

## Part 9. Phases

Track every step in `STATE.json` as `{ "phase": "…", "steps": { "0.1": "done", … } }`. Write one `LEDGER.md` row per decision.

### Phase 0. Prepare (no content changes)

1. Read this file, `CLAUDE.md`, `README.md`, `.claude/commands/*.md` and `_meta/state.json`.
2. Run `git status --porcelain` and ignore `RESTRUCTURE-PROMPT.md` and `.claude/settings.local.json`.
   - If other changes exist, create the local branch `wip/pre-restructure-<YYYYMMDD>`, `git add` those paths, commit `chore: snapshot local work before restructure (local only)`, and switch back. **Never push that branch.** Report it.
3. Switch to `master`, run `git fetch origin` and `git pull --ff-only`. If the pull fails, continue from local `master` and log it.
4. Tag `pre-restructure-v2` and create the branch `restructure/v2`.
5. Update `.gitignore` before creating any private file:
   - add `.claude/settings.local.json`, `_meta/private-local/`, `_meta/restructure/tmp/`, `*.exe`, `*.winmd` and `*.msi`;
   - replace `.vscode/` with `.vscode/*` plus `!.vscode/extensions.json`;
   - add `!_meta/tools/package-lock.json`.
6. Copy this file to `_meta/restructure/PROMPT.md` and commit the copy, with new `STATE.json` and `LEDGER.md` files.
   - Keep the root `RESTRUCTURE-PROMPT.md` untracked: add it to `.git/info/exclude`, which is local and not committed, so a resumed session can still open it.
   - Delete the root copy at the very end of Phase 7.
7. Build `_meta/tools` (Part 8) with its tests, run `npm --prefix _meta/tools install`, and make `npm test` pass.
8. Run `audit` and compare with Part 3; log the differences. Run `baseline`. Commit `chore(restructure): tooling and baseline`.

**Gate 0:** tests pass, `baseline.json` exists, and `check --fast` runs (errors are expected now; record the count).

### Phase 1. Plan

1. Write `moves.json` from §5.2–5.6 plus the §5.1 rules for anything unlisted. Write `PLAN.md`: old → new, splits with their part boundaries and word counts, merges, conversions, deletions, and an action per file.
2. Check that every tracked file is accounted for (kept, moved, split, merged, converted or deleted). Commit.

**Gate 1:** no unaccounted file.

### Phase 2. Structure

Commit after each step:

1. Delete the junk files (`git rm`).
2. Run `move`: renames, re-homing, company folders, numbering, then link rewriting.
3. Merges (§5.5) and the JSON checks.
4. Splits (§5.4), with link and anchor rewriting.
5. Conversions (§5.6).
6. Create the missing READMEs with real content: scope, how to use, a topic-map diagram, the index markers, and planned items as a task list. Write `prepverse.yml`.
7. Run `fingerprint`, and `check --fast` for links and anchors.

**Gate 2:** 0 broken links and anchors, fingerprint passes, nothing lost.

### Phase 3. Privacy scrub (Part 11)

1. Run `privacy-scan` and classify every hit. Write `_meta/restructure/privacy-ledger.md` (path, line, category, action, with **no values**) and `_meta/private-local/redactions.md` (path, line, original text; git-ignored).
2. Apply the redactions. Add allowlist entries, each with a reason, for content hits.
3. In `.claude/commands/prep-salvage.md` and `_meta/salvage-plan-12-Company.md`, replace the literal owner identifiers with "see `_meta/private-local/identifiers.md` (git-ignored)", and write that file locally with the values.
4. Commit `fix(restructure): remove personal identifiers from tracked files`.

**Gate 3:** `privacy-scan` reports 0 unallowlisted hits.

### Phase 4. Normalise (scripted)

1. Run each §8.5 codemod in order. Commit after each one, and run `fingerprint` after each Q-block batch (one folder per batch).
2. After the heading and Q-block codemods, run the §8.4 anchor rewriter repo-wide, so every `#fragment` points at the new slugs.
3. Run `index`.
4. Run `check --fast`.

**Gate 4:**

- `check --fast` has no errors except the caption and `accTitle`/`accDescr` errors on existing Mermaid diagrams, which Phase 5 fixes; list what remains.
- `fingerprint` passes.
- `cards` shows at least the strict baseline, with 0 legacy patterns left outside `_meta`.

### Phase 5. Enrich (editorial, file by file; Part 10)

Work in this order:

1. `03`, `01`, `02`, `04`, `05`, `07`, `08`, `09`, `14`, `15`
2. `06`, `10`, `16`, `11`, `17`–`22`
3. `12-Company`
4. the root `README.md`
5. `_meta/README.md`

For each file, finish the §10.2 checklist, run `check --fast -- <files>`, update the ledger, and commit per folder (`docs(restructure): enrich 03-NodeJS`). Run `fingerprint` per folder. Make the images (§10.4) as you reach their folders.

**Gate 5:** `check --fast` reports 0 errors and the full `mermaid-check` and `svg-check` pass.

### Phase 6. Docs and automation (Part 12)

Style guide, templates, `CLAUDE.md`, commands, `.vscode/extensions.json`, CI, `_meta/state.json`, `_meta/README.md`. Commit.

**Gate 6:** `check --fast` reports 0 errors.

### Phase 7. Final checks, report, merge, push

1. Run `ids` to pin qids, then `index`. Commit.
2. Run the full `check` (no `--fast`); it must report 0 errors. Run `fingerprint` and `cards`.
3. Run `preview` on 6 representative files, then look at every screenshot and fix what reads badly:
   - a Q-bank;
   - a deep dive with diagrams;
   - a folder README;
   - a split index;
   - a company README;
   - the root README.
4. Write `REPORT.md` (Part 13) and commit.
5. Merge and push:
   - `git switch master`, then `git merge --no-ff restructure/v2 -m "restructure: v2 content standard, structure and visuals"`.
   - `git push origin master`, `git push origin restructure/v2`, `git push origin pre-restructure-v2`.
   - If the push is rejected because the remote moved, run `git fetch` then `git merge origin/master` (no rebase). Run `fix` and `check` on the files that came from the remote, commit, and push.
   - If that merge conflicts, abort it, push only `restructure/v2`, and explain in `REPORT.md`.
6. Print the final block:

   ```text
   RESTRUCTURE V2 COMPLETE
   check: 0 errors · warnings: <n> · cards: <n> (with answers <n>, 30-sec <n>)
   files: <before> → <after> · diagrams: <n> (+<n>) · images: <n>
   pushed: master <yes/no> · report: _meta/restructure/REPORT.md
   ```

---

## Part 10. Enrichment playbook

### 10.1 Tiers and quotas

- **Tier A:** `01`, `02`, `03`, `04`, `05`, `07`, `08`, `09`, `14`, `15`. Do everything in §10.2 for every content file.
- **Tier B:** `06`, `10`, `11`, `16` and the `17`–`22` READMEs. Write TL;DRs, convert ASCII art, add diagrams where they teach, and refine tags and descriptions. Short answers in `06` and `10` only.
- **Tier C (`12-Company`):**
  - each company README gets a TL;DR and, where rounds are documented, an interview-process flowchart;
  - convert the ASCII art in the five largest company docs;
  - no short answers unless everything else is done.
- **Diagrams.** Convert every ASCII drawing in Tier A and B that shows a flow, architecture, sequence, state or hierarchy; everything else gets `text`. Add at least one new diagram to each Tier A topic file whose subject has structure. Expect 150 or more converted or new diagrams in total.
- **Images.** Draw 15–25 original SVGs, mostly Tier A (§10.4).

### 10.2 Per-file checklist (log one row per file in `LEDGER.md`)

1. `description` and `tags` rewritten by hand: specific, accurate, and at most 160 characters.
2. A TL;DR alert with 3–5 bullets drawn from the file itself (no new claims).
3. A `**30-sec answer:**` for every question in Tier A and in 06 and 10: at most 45 words, spoken style, derived only from that question's existing answer.
4. ASCII art converted (the original kept in `Text diagram`); new diagrams captioned and built from facts already in the file.
5. Tables with more than 4 columns reworked when lossless (split, transpose or key–value list); otherwise left with a warning.
6. `## Prerequisites` where obvious, and `## Related` with 2–5 links.
7. Repeated generic question headings given descriptors.
8. `check --fast -- <file>` clean. Use `preview` when unsure how it reads on a phone.

### 10.3 Diagram ideas (pick what the content supports)

- **JavaScript:**
  - microtask/macrotask ordering (sequence);
  - promise states (state);
  - prototype chain (flowchart);
  - debounce versus throttle timing (SVG).
- **TypeScript:**
  - the narrowing decision flow;
  - utility types derived from a base type;
  - the type lattice from `unknown` to `never` (SVG).
- **Node.js:**
  - event-loop phases (SVG ring);
  - stream backpressure (sequence);
  - the error-handling decision tree;
  - the Express middleware pipeline;
  - worker threads versus cluster versus child processes.
- **React:**
  - render and commit (existing);
  - the hooks lifecycle (sequence);
  - the state-management choice tree.
- **Redux:**
  - data flow;
  - the RTK Query cache entry lifecycle (state).
- **Databases:**
  - B-tree (existing);
  - transaction states;
  - isolation levels versus anomalies (table);
  - replication;
  - the aggregation pipeline (existing).
- **System Design:**
  - convert the 81 ASCII drawings;
  - cache-aside, write-through and write-behind (sequence);
  - OAuth and JWT flows (sequence);
  - queue fan-out and DLQ;
  - consistent-hashing ring (SVG);
  - CAP and PACELC (SVG);
  - token-bucket rate limiter (SVG).
- **DSA:**
  - a pattern-choice flowchart in the README;
  - two pointers and sliding window (SVG);
  - binary-search boundaries (SVG);
  - traversal orders;
  - BFS versus DFS;
  - the DP state flow;
  - the backtracking tree.
- **Agentic AI:**
  - the agent loop;
  - the RAG pipeline;
  - tool calling (sequence).
- **Design Patterns:**
  - singleton and factory as class diagrams;
  - a SOLID overview.
- **AWS:**
  - the serverless request path;
  - SQS/SNS/EventBridge fan-out;
  - the IAM evaluation flow;
  - the VPC layout (SVG).
- **Behavioral:**
  - STAR structure;
  - an answer framework for managerial questions.
- **Folder READMEs:** a topic map (flowchart TD) for every numbered folder.
- **Root README:** a learning-path flowchart.

### 10.4 Images (15–25 SVGs)

- **Draw an SVG only where a picture beats text and Mermaid:** rings, lattices, memory layouts, timing strips, geometric layouts.
- **Content.** Use only facts from the file the image sits in.
- **Before drawing,** sketch the layout in the ledger: the elements and the text on each.
- **Check.** After `svg-check`, open each preview PNG and confirm the text is readable at 390 px wide and nothing overlaps.

---

## Part 11. Privacy scrub rules

| Category | Action | Replacement text |
| --- | --- | --- |
| Phone number of anyone | Redact | `[kept offline]` |
| Personal email (not a placeholder domain) | Redact | `[kept offline]` |
| Recruiter, interviewer or HR person's name | Replace with the role | "the recruiter", "the interviewer" |
| Compensation (current, expected or offered CTC; LPA; ₹ salary; hike; buyout; negotiation numbers) | Redact the figure, keep the sentence | `[figure kept offline]` |
| Candidate, application or portal ID; interview, test or meeting link | Redact | `[kept offline]` |
| Home locality | Remove | — |
| Domain numbers (UPI limits, invoice amounts in examples, project cost savings), company names, public requisition IDs, role titles | Keep and allowlist, with a reason | — |
| Fake secrets in teaching code | Keep and allowlist ("illustrative") | — |

- Write the original values only to `_meta/private-local/redactions.md`, which is git-ignored.
- Count redactions per category in `REPORT.md`.
- Tell Onkar that old commits still contain these values. If he wants them gone from history, it takes `git filter-repo --replace-text` and a force-push, which he must run himself. **Do not do it.**

---

## Part 12. Docs and automation updates

1. **`_meta/STYLE-GUIDE.md`** from Part 6; **`_meta/templates/`** from Appendix A.
2. **`_meta/README.md`:** an index of the meta docs, grouped as roadmap and plans, analysis, the restructure, tools, and templates.
3. **`CLAUDE.md`** (minimal edits):
   - In the owner profile, change "~6 YOE" to "~5 YOE (the figure he uses on his portfolio)".
   - Replace rule 8 with: "Formatting: follow `_meta/STYLE-GUIDE.md` (frontmatter, one H1, Q-blocks with qids, alerts, Mermaid and image rules); run `npm --prefix _meta/tools run check` before committing; new files start from `_meta/templates/`."
   - Replace the "PrepVerse project" section with: "PrepVerse Android reads this repo read-only. Only Markdown and images under `assets/` reach the app. Folder titles, order and privacy live in `prepverse.yml` (private: 06, 12, 16, 21, 22). Never break the contract in `_meta/STYLE-GUIDE.md`."
   - Add a "Privacy (public repo)" section with the guide's section 14 rules, and point to `_meta/private-local/` for identifiers.
4. **`.claude/commands/`:**
   - Delete `pv-*.md`.
   - Update `prep-company.md` (create `12-Company/<slug>/README.md` from `company-readme.md`, apply the privacy rules, write Q-blocks), `prep-curriculum.md` (follow the style guide and templates) and `prep-salvage.md` (use the private-local identifiers file, new paths).
   - Fix the paths in all the others.
   - Mark `prep-restructure.md` as "v1, done; v2 = `_meta/restructure/REPORT.md`".
   - Add `prep-format.md`: "Format `$ARGUMENTS` to `_meta/STYLE-GUIDE.md`: run `fix`, then do the judgment fixes (TL;DR, short answers, diagrams, descriptions), run `ids` and `check`, then commit."
5. **`.vscode/extensions.json`:** recommend `bierner.markdown-mermaid`, `bierner.markdown-preview-github-styles` and `DavidAnson.vscode-markdownlint`, plus the playground's `mtxr.sqltools`, `mtxr.sqltools-driver-mysql`, `ms-vscode-remote.remote-wsl` and `inferrinizzard.prettier-sql-vscode`.
6. **`.github/workflows/content-check.yml`** (Appendix B): runs `check --ci` on pushes and pull requests that touch `**/*.md`, `**/assets/**`, `prepverse.yml` or `_meta/tools/**`.
7. **`_meta/state.json`:** add `"restructure_v2_done": true`, `"restructure_v2_date": "<date>"` and `"last_command": "restructure-v2"`.
8. **Root `README.md`:**
   - keep Onkar's title and owner block;
   - a learning-path diagram;
   - the generated folder table;
   - how to study (links to `TRACKING.md`, `22-Revision/`, `_meta/MASTER_ROADMAP.md`);
   - "Reading this repo" (GitHub; VS Code with the recommended extensions; the PrepVerse app);
   - "Writing notes" (style guide, templates, `check`);
   - no frontmatter.

---

## Part 13. Definition of Done and `REPORT.md`

**Done when all of these hold:**

- [ ] The full `check` reports 0 errors.
- [ ] `fingerprint` passes for every group.
- [ ] `privacy-scan` is clean.
- [ ] Every question card has a qid.
- [ ] `cards` is at least the strict baseline.
- [ ] Every content folder has a README.
- [ ] `prepverse.yml` matches the folders.
- [ ] No Markdown file outside `_meta` is over 15,000 words.
- [ ] There are no non-Markdown files outside the R4 locations.
- [ ] The style guide, templates, CLAUDE.md, commands, CI and VS Code recommendations are in place.
- [ ] The preview screenshots were reviewed.
- [ ] `REPORT.md` is committed.
- [ ] `master` is pushed, or the report says why not.

**`REPORT.md` sections:**

1. Summary table, before and after: files, words, folders, READMEs, cards (with answers, with 30-sec answers), diagrams, images, broken links, lint errors.
2. Structure changes: counts, with a link to `PLAN.md`.
3. Format changes: counts per codemod.
4. Enrichment: TL;DRs, short answers, ASCII drawings converted, new diagrams, images (with paths).
5. Privacy: counts per category, no values, plus the history note.
6. Final check summary, with a link to `CHECK.md`.
7. Suspected content errors you noticed and didn't change.
8. Not done and follow-ups:
   - Folders 17–20 are still mostly planned notes, and need a separate writing pass.
   - The remaining 12-Company enrichment.
   - The planned `08-DSA` greedy and bit-manipulation files.
9. How to keep it clean: the four commands, and the `/prep-format` command.
10. The local-only WIP branch, if one was created.

---

## Part 14. When something goes wrong

- **A tool won't install** (network or proxy). Retry once. If Mermaid's browser can't download, run the other checks, mark `mermaid-check` as "not run" in `REPORT.md`, and **don't merge to master**: push `restructure/v2` only.
- **A gate fails and you can't fix it after two honest attempts.** Commit what is safe, write the blocker in `REPORT.md`, push `restructure/v2` only, print `RESTRUCTURE V2 STOPPED: <reason>`, and stop.
- **A file has changed since the plan.** Re-plan that file only and log it.
- **The run is interrupted.** On resume, read `STATE.json`, run `check --fast` and `fingerprint`, and continue.
- **Never work around a gate** by weakening the checker, the allowlist or the tolerance without logging the reason in `LEDGER.md` and `REPORT.md`.

---

## Appendix A. Templates (write each to `_meta/templates/<name>.md`)

Each file is the text inside its four-backtick fence, without the fence lines.

### `topic-note.md`

````markdown
---
title: Topic name
description: One sentence on what this note answers.
tags: [folder-tag, topic-tag]
level: intermediate
status: draft
updated: 2026-12-15
---

# Topic name

What this note answers, in one to three sentences.

> [!NOTE]
> **TL;DR**
> - The one idea to remember.
> - The second idea.
> - The trade-off or trap.

## Prerequisites

- [Earlier note](./01-earlier-note.md)

## Core idea

Short paragraphs. Add a diagram where it helps.

_Figure: what the diagram shows, in one line._

```mermaid
flowchart TD
  accTitle: Diagram title
  accDescr: One sentence describing the diagram.
  A["Start"] --> B["Next step"]
```

## Interview questions

### Q1. Question text? `Medium`

**30-sec answer:** The spoken answer in one or two sentences.

<details>
<summary>Answer</summary>

The full answer.

</details>

## Related

- [Related note](../NN-Folder/NN-note.md)
````

### `qa-bank.md`

Same frontmatter, H1 and TL;DR as `topic-note.md`, then `## <Section>` groups that each hold Q-blocks, then `## Related`.

### `company-readme.md`

````markdown
---
title: Company — Role
description: "Prep for the role at the company: format, focus areas and question bank."
tags: [company, nodejs, aws]
status: in-progress
updated: 2026-12-15
---

# Company — Role

<!-- Public repo: no recruiter names or contacts, no CTC or ₹ figures, no candidate IDs. Keep those in _meta/private-local/. -->

> [!NOTE]
> **TL;DR**
> - Format and rounds.
> - The three biggest focus areas.
> - What to revise the night before.

## Role and stack

## Interview process

_Figure: the rounds in order._

```mermaid
flowchart TD
  accTitle: Interview rounds
  accDescr: The order of rounds for this role.
  A["Screening"] --> B["Technical 1"] --> C["Technical 2"] --> D["Managerial"]
```

## Focus areas

## Question bank

### Q1. Question text?

<details>
<summary>Answer</summary>

The full answer.

</details>

## Night-before checklist

- [ ] Item

## Related
````

### `dsa-solution.md`

````markdown
---
title: LC 239 · Sliding window maximum
description: Monotonic-deque solution with complexity, edge cases and redo date.
tags: [dsa-practice, sliding-window, deque]
level: advanced
status: solid
updated: 2026-12-15
---

# LC 239 · Sliding window maximum

| Field | Value |
| --- | --- |
| Problem | LeetCode 239 · Hard |
| Date | 2026-08-24 |
| Attempt | 31 min · 1 hint (monotonic deque) |
| Result | solved-with-hint |
| Redo | D3 ✗ → D7 |

## Approach

Brute force first, then the optimal idea, in a few sentences.

## Solution

```js
// code
```

## Complexity

- Time: O(n)
- Space: O(k)

## Edge cases

- k = 1, k = n, all equal, strictly decreasing.
````

### `folder-readme.md`

````markdown
---
title: Folder title
description: One sentence on what this folder covers.
tags: [folder-tag]
updated: 2026-12-15
---

# Folder title

The scope in two or three sentences.

> [!NOTE]
> **How to use this folder:** read in order, about N hours in total; start with the first note.

_Figure: how the notes in this folder build on each other._

```mermaid
flowchart TD
  accTitle: Topic map
  accDescr: How the notes in this folder connect.
  A["01 First topic"] --> B["02 Second topic"]
```

## Notes

<!-- index:start -->
<!-- index:end -->

## Planned

- [ ] A planned note (keep this section only while the folder is being built)
````

---

## Appendix B. Configs

### `_meta/tools/.markdownlint-cli2.jsonc`

```jsonc
{
  "config": {
    "default": true,
    "MD003": { "style": "atx" },
    "MD004": { "style": "dash" },
    "MD007": { "indent": 2 },
    "MD009": { "br_spaces": 0 },
    "MD010": { "code_blocks": false },
    "MD013": false,
    "MD024": { "siblings_only": true },
    "MD025": { "front_matter_title": "" },
    "MD026": { "punctuation": ".,;:!" },
    "MD028": false,
    "MD029": { "style": "one_or_ordered" },
    "MD033": { "allowed_elements": ["details", "summary", "br", "kbd", "sup", "sub", "picture", "source", "img"] },
    "MD035": { "style": "---" },
    "MD036": false,
    "MD041": false,
    "MD046": { "style": "fenced" },
    "MD048": { "style": "backtick" },
    "MD049": { "style": "underscore" },
    "MD050": { "style": "asterisk" },
    "MD055": { "style": "leading_and_trailing" },
    "MD060": false
  },
  "ignores": [".claude/**", "**/node_modules/**", "_meta/imported/**", "_meta/restructure/**", "_meta/private-local/**", "_meta/templates/**"]
}
```

Point `markdownlint-cli2` at the repo root with this config (`--config _meta/tools/.markdownlint-cli2.jsonc "**/*.md"`). If an option name differs in the installed version, follow its docs and log the change.

### `_meta/tools/puppeteer-ci.json`

```json
{ "args": ["--no-sandbox", "--disable-setuid-sandbox"] }
```

### `.github/workflows/content-check.yml`

Use the current major versions of `actions/checkout` and `actions/setup-node`; check their READMEs.

```yaml
name: content-check
on:
  push:
    branches: [master]
    paths: ["**/*.md", "**/assets/**", "prepverse.yml", "_meta/tools/**"]
  pull_request:
    paths: ["**/*.md", "**/assets/**", "prepverse.yml", "_meta/tools/**"]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with:
          node-version: 22
      - run: npm --prefix _meta/tools ci
      - run: npm --prefix _meta/tools run check -- --ci
```

---

## Appendix C. Why these rules (research, Dec 2026)

- **GitHub alerts.** There are five types. They can't be nested inside other elements, and GitHub's docs advise against placing them back to back. <https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax>
- **Anchors.** GitHub lowercases, removes punctuation, turns spaces into hyphens and numbers repeats, which is the same algorithm as `github-slugger`. Links starting with `/` are relative to the repo root. A trailing backslash makes a hard break, and HTML comments are hidden. (Same page.)
- **Front matter** renders as a table at the top of a file on GitHub, so keep it short. <https://github.blog/news-insights/product-news/viewing-yaml-metadata-in-your-documents/>
- **Mermaid.** GitHub renders it, and the `info` diagram reveals the version. Not every viewer draws it: VS Code's built-in preview needs an extension, and the GitHub mobile app has shown raw code. That's why diagrams carry captions, and why ASCII art keeps a text copy. <https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams>
- **Themed images.** The `<picture>` element replaced the deprecated `#gh-dark-mode-only` fragments; this repo uses theme-neutral SVG cards instead, which work everywhere. <https://github.blog/changelog/2022-08-15-specify-theme-context-for-images-in-markdown-ga>
- **Large files.** GitHub renders previews of small files (generally under 2 MB), and complex files may time out, so split the giants. <https://docs.github.com/en/repositories/creating-and-managing-repositories/repository-limits>
- **Claude Code.** VS Code permission modes, `initialPermissionMode`, `allowDangerouslySkipPermissions`, auto mode and `/goal`:
  - <https://code.claude.com/docs/en/vs-code-settings>
  - <https://code.claude.com/docs/en/permission-modes>
  - <https://code.claude.com/docs/en/goal>
  - <https://code.claude.com/docs/en/permissions>
- **markdown-it parity** in the app: `markdown-it-github-alerts` (<https://www.npmjs.com/package/markdown-it-github-alerts>) and `markdown-it-footnote`.
