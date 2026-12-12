# Tasks: Starter sections

**Input**: `specs/065-starter-sections/spec.md` and `plan.md`

**Tests**: Constitution Principle I. Each code task has test tasks written first and seen to fail. Each test task names its one primary layer. Docs tasks carry no test (`no behaviour: n/a (docs)`).

**Format**: `[ID] [P?] [Story] Description`. `[P]` means a different file with no dependency on an open task. `[PREVIEW-CHECK]` marks work that needs the preview deployment or Don's eyes; implement subagents leave it unticked.

**Toolchain**: run Vitest under `bash scripts/run-guarded.sh <seconds> ...` and `pnpm run verify:quick` before finishing each phase (`CLAUDE.md`, Local toolchain).

## Phase 1: Comparison starter section in the seed (US1, P1)

**Goal**: `seed/seed.json` and `seed/fixtures.json` hold `comparison` (before `project-story`) and the round-trip test still holds.

**Independent test**: `bash scripts/run-guarded.sh 600 pnpm vitest run --project unit tests/unit/content-model` and `bash scripts/run-guarded.sh 600 pnpm vitest run --project scripts tests/scripts/model-change.test.ts` are green.

- [ ] T001 [P] [US1] Test first: add `tests/unit/content-model/comparison-section.ts`, exporting `expectComparisonSection(file)`, next to `project-story-section.ts`. It checks the title, a non-empty description, no heading block, block order (paragraph, table, paragraph), empty paragraph text, a header row of exactly `Option`, `Criterion 1`, `Criterion 2`, `Criterion 3`, two body rows of four empty cells, and `source` equal to `user`. [layer: unit]
- [ ] T002 [US1] Test first: in `tests/unit/content-model/seed.test.ts` change the one-section test to call `expectProjectStorySection` and `expectComparisonSection` and expect exactly 2 sections. Run it and see it fail. [layer: unit]
- [ ] T003 [US1] Test first: in `tests/unit/content-model/fixture-seed.test.ts` replace the "holds the project-story section" test with one that calls both `expect...Section(fixtures)` helpers and checks that `fixtures.sections` deep-equals `seed.sections`. Run it and see it fail. [layer: unit]
- [ ] T004 [US1] Add the `comparison` section to `seed/seed.json` before `project-story`, as the plan's Design specifies (tab-indented; keys `slug`, `title`, `content`, `description`, `keywords`, `source`; content keys `cmp1` to `cmp3`; `source: "user"`). Leave `project-story` unchanged. Run the unit tests from T002 and the round-trip test "is what EmDash's export-seed writes ..." in `tests/scripts/model-change.test.ts`. [layer: scripts, existing]
- [ ] T005 [US1] Add the identical `comparison` section to `seed/fixtures.json`. Run the T003 test, then `node scripts/operations/model-change.ts types` and confirm `emdash-env.d.ts` has no diff.
- [ ] T006 [US1] Run the targeted `tests/unit/content-model` project and `pnpm run verify:quick` under the guard. Confirm nothing under `src/` reads sections (`grep -rn "_emdash_sections\|getSections" src` finds nothing).

---

## Phase 2: The `add-sections` command (US2, P1)

**Goal**: `node scripts/operations/model-change.ts add-sections --to preview|production [--check]` creates missing seed sections through the sections API, never updates or deletes, and is safe to re-run.

**Independent test**: `bash scripts/run-guarded.sh 600 pnpm vitest run --project scripts tests/scripts/model-change.test.ts` is green, including the unchanged `remove-field` tests.

- [ ] T007 [US2] Test first: in `tests/scripts/model-change.test.ts` add `describe("add-sections")` with a stub sections API that records method and path, injected through `MainOptions`. Cover each of these and see them fail:
  - Create only the missing section. The stub holds `project-story` with different content. Run 1 makes one POST for `comparison` with `source: "user"` and the seed's content, leaves `project-story` untouched and names both in the output. Run 2 makes zero POSTs and reports both as present.
  - No `PUT` or `DELETE` call is ever made.
  - `--check` makes only GET calls and prints `comparison: missing`.
  - Preview uses `EMDASH_PREVIEW_TOKEN` and `--preview-url`. Production uses `EMDASH_TOKEN`, the `wrangler.jsonc` URL and the typed `dcc-web-content` confirmation.
  - A wrong typed name, a missing or unknown `--to`, a version address, a missing token or a missing `EMDASH_HEADERS` each stop with zero stub calls.
  - A stub error that echoes the token is redacted in the output and the log.
  - A failed POST exits 1 after one attempt, with no retry.
  [layer: scripts, because it runs the real entry point with an injected stub and no network]
- [ ] T008 [US2] Refactor `scripts/operations/model-change.ts`: extract the target resolution in `removeFields` into `resolveDeployedTarget` (url, token, database name, secrets to redact) and have `remove-field` call it. Run the existing `remove-field` tests unchanged and confirm none is removed or loosened. [layer: scripts, existing]
- [ ] T009 [US2] Implement `add-sections` in `scripts/operations/model-change.ts`:
  - Add `makeSectionsApi(settings)` (default `EmDashClient` with `customHeadersInterceptor`, `EMDASH_HEADERS` parsed one `Name: value` per line, the `request` cast kept in one function) to `MainOptions` and `Ctx`.
  - Add `applySections(api, seedSections, { check })` as in the plan: GET, 404 means missing, POST with `source: "user"`, read back with GET, stop on any other error with no retry, and no PUT or DELETE.
  - Add the production typed confirmation (skipped under `--check`), one redacted line per section plus a summary, the log `.cache/operations/model-change-add-sections-<stamp>-<id>.log` and the next-step line.
  - Update the header comment and `helpText`. Make the T007 tests pass.
- [ ] T010 [US2] Run `node scripts/operations/model-change.ts add-sections` with no `--to` and confirm the refusal with no request. Run the whole `tests/scripts/model-change.test.ts` and `pnpm run verify:quick` under the guard. Never run the command against a live database.

---

## Phase 3: Docs and the E5 row (US3, P2)

**Goal**: The docs name the same sections, the steps match the command, and the E5 row says part 1 is done.

**Independent test**: Read the four docs; they agree. `no behaviour: n/a (docs)`, so no test task. Run `pnpm run lint:secrets` and `pnpm run test:unit` under the guard, in case a doc is read by a test.

- [ ] T011 [P] [US3] `docs/writing.md`: in "Writing and publishing a post", add a short paragraph on the Comparison section (what it gives, when to use it, inserted under a level-2 heading). In "Writing and publishing a project story", note that Project story already includes the table. Keep the cell convention (Yes, Partly, No; chosen option in bold) in one place and refer to it. Say that sections are copied in on insert and later edits to a section do not touch an entry.
- [ ] T012 [P] [US3] `docs/content-model.md`: replace the single `project-story` bullet with a short list of the stored sections (`project-story`, `comparison`), each with its shape. Say that both are in the seed and in both live databases once Don applies them, and that the API stores a created section as `user`.
- [ ] T013 [P] [US3] `docs/operations.md`: in "Changing the content model on production", add the sections step: `add-sections` with `--check`, then for real, preview first then production, a backup before each, the exact commands, tokens and typed confirmation. Note that `baseline` writes `source: "user"` and that the first real run also shows the known `project-story` line.
- [ ] T014 [P] [US3] `docs/complexity-review.md`: update the E5 row to say part 1 (starter sections: Comparison next to Project story, and the `add-sections` command) is done in this pull request, and part 2 (site settings) and part 3 (the widget trial) are open.
- [ ] T015 [US3] Check that the four docs agree on section names, commands and flags, then run the docs-tier checks under the guard (`pnpm run lint:secrets` and `pnpm run test:unit`).

---

## Phase 4: Don-run checks (leave unticked)

**Purpose**: Operator steps from the plan. Agents never sign in to the admin and never run `add-sections` against a live database. The orchestrator lists these under "Preview checks" in the PR body.

- [ ] T016 [PREVIEW-CHECK] Don: record a Time Travel bookmark for the preview database, then run `add-sections --to preview --preview-url <preview URL> --check`, then without `--check` (plan, Operator steps 1 to 3). Expect `comparison: missing`, then `comparison: created`, with `project-story: already present` both times.
- [ ] T017 [PREVIEW-CHECK] Don: in the preview admin, start a new post (do not publish it), open the Sections library, and confirm it lists Comparison and Project story. Insert Comparison and confirm the empty paragraph, the table headed Option, Criterion 1, Criterion 2, Criterion 3 with two empty rows, and the empty closing paragraph. Delete the draft (plan, step 4).
- [ ] T018 [PREVIEW-CHECK] Don, after the merge: take a production backup with `scripts/operations/backup-content.sh`, then run `add-sections --to production --check` and the real run, typing `dcc-web-content` when asked. Check the Sections library on `https://www.doncoleman.ca/_emdash/admin` as in T017 (plan, steps 5 to 7).
- [ ] T019 [PREVIEW-CHECK] Don, optional (SC-005): take a second backup and run `model-change.ts baseline` on it. Expect no diff for `comparison`; the one known line is `project-story`'s `source` going from `theme` to `user`. Do not commit that diff here (plan, step 8).

---

## Dependencies and order

- Phase 1 before Phase 2: the command reads `seed/seed.json`, and its tests expect `comparison` there.
- Phase 3 follows Phase 2 so the docs match the command's final flags and output. T011 to T014 are parallel.
- Phase 4 is Don's, after Phases 1 to 3 are committed and the preview is deployed.
- Within a phase, test tasks come first and must fail before the implementation task.
- MVP: Phases 1 and 2.
