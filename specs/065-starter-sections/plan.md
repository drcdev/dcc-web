# Implementation Plan: Starter sections

**Branch**: `065-starter-sections` | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/065-starter-sections/spec.md`

## Summary

Add one starter section, **Comparison** (`comparison`), to the committed seed and its fixture twin, next to
the unchanged `project-story`. Add one Don-run command, `add-sections`, to
`scripts/operations/model-change.ts`. It creates in the preview or production content database each seed
section whose slug is missing there, through EmDash's own sections API. It has a check-only mode and never
updates or deletes. Update the writing guide, the content model page, the operations page and the E5 row.
Nothing a visitor sees changes: no code under `src/` reads sections.

Checked against `origin/main` at `fed31fc1` and the installed `emdash` 1.7.0 on 2026-12-11.

## Technical Context

**Language/Version**: TypeScript (erasable syntax, run by Node's type stripping), Node from `.nvmrc`

**Primary Dependencies**: `emdash` 1.7.0 (`emdash/client` `EmDashClient`, `emdash/client/cf-access`
`customHeadersInterceptor`), already installed; nothing new

**Storage**: EmDash's `_emdash_sections` table in the content D1 databases (`dcc-web-content`,
`dcc-web-content-preview`); the committed `seed/seed.json` and `seed/fixtures.json`

**Testing**: Vitest, `unit` project (`tests/unit/content-model/`) and `scripts` project
(`tests/scripts/model-change.test.ts`)

**Target Platform**: Don's machine for the command; the Worker is untouched

**Project Type**: Astro site with EmDash; this change touches seed data, one operations script, tests and docs

**Performance Goals / Constraints / Scale**: n/a (two sections, a handful of API calls per run)

## Findings that shape the plan

1. **The API cannot record `source: "theme"`.** EmDash's `createSectionBody` (in
   `node_modules/emdash/dist/entry-lock-*.mjs`, the schema behind `POST /_emdash/api/sections`) allows
   `source: z.enum(["user", "import"]).optional()`, and `handleSectionCreate` stores `input.source ?? "user"`.
   A body with `"theme"` is refused with a validation error. Only seed apply writes `theme`
   (`source: section.source || "theme"` in `apply-*.mjs`). `export-seed` writes the stored `source` back out
   (`exportSections` in `dist/cli/index.mjs`). So a section the command creates is stored as `user`, and a
   later `baseline` writes `"source": "user"` for it.
   - **Consequence, decided:** the committed `comparison` entry carries `"source": "user"`, the value the API
     will record. A fresh database seeded from the seed then stores `user` too, and the round-trip test still
     holds. The next `baseline` from production then shows no diff for `comparison` (FR-004, SC-005).
   - **Existing drift, not fixed here:** the slice-10 script (`scripts/operations/project-model.ts` at
     `3ab1c304`, since removed) posted `project-story` with `source: "user"`, so both live databases hold
     `user` while the seed says `theme`. No `baseline` has yet been run on a real production dump
     (`docs/operations.md`: "The first `baseline` run ... is a preview check for Don"). The first one will
     show that one line (`"source": "theme"` to `"user"` on `project-story`), whatever this change does. The
     spec puts `project-story` out of scope, so the plan leaves it alone. Follow-up for the PR body: bring
     the seed's `project-story` `source` in line on the first real `baseline` run. The diff is expected and
     harmless. A `user` section can be deleted through the API and a `theme` one cannot; the command never
     deletes.
2. **Export order.** `exportSections` orders by slug, so the seed lists `comparison` before
   `project-story`. Keys follow the export's order: `slug`, `title`, `content`, `description`, `keywords`,
   `source`. The byte-for-byte round-trip test in `tests/scripts/model-change.test.ts` ("is what EmDash's
   export-seed writes ...") enforces this.
3. **The command has a proven first-party path.** The EmDash CLI has no sections command (checked:
   `dist/cli/index.mjs` touches `_emdash_sections` only in `export-seed`). `remove-field` shells out to the
   CLI, so it cannot be reused for sections. The slice-10 script created `project-story` on both live
   databases with `EmDashClient` plus `customHeadersInterceptor`. The calls were `GET /sections/<slug>`
   (a 404 means absent, `EmDashApiError.status`) and then `POST /sections`. This plan reuses that pattern.
   `EmDashClient.request` is not in the published types, so the call goes through the same narrow cast the
   slice-10 script used. That cast is a risk at an EmDash upgrade (see Risks).
4. **Nothing reads sections.** A grep of `src/` for `_emdash_sections` and `getSections` finds nothing. The
   type generator (`generateProjectEnvTypes`) reads collections only, so `emdash-env.d.ts` does not change.
   Implement confirms this by running `node scripts/operations/model-change.ts types` and finding no diff.
5. **Backups.** `docs/operations.md`, "Backups", calls for a backup before every content-model change.
   `backup-content.sh` covers production only (dump plus Time Travel bookmark). The preview's cover is D1
   Time Travel, recorded with `wrangler d1 time-travel info`. Both are in Don's steps.

## Design

### The Comparison section (FR-001, FR-002, FR-003, FR-012)

Added to `sections` in both `seed/seed.json` and `seed/fixtures.json`, before `project-story`, identical in
both files. Tab-indented, as the export writes it:

- `slug`: `comparison`
- `title`: `Comparison`
- `content`, in order (keys `cmp1` to `cmp3`, following `project-story`'s `ps*` scheme):
  1. `cmp1`: a `block` of style `normal` with one empty span (the lead paragraph).
  2. `cmp2`: a `table` with `hasHeaderRow: true` and three `tableRow`s. Row 0 is header cells (`isHeader: true`)
     reading `Option`, `Criterion 1`, `Criterion 2`, `Criterion 3`. Rows 1 and 2 each hold four cells with
     `isHeader: false` and one empty span each. Every cell has `markDefs: []`, and every span has
     `marks: []`, the same shape as `project-story`'s table.
  3. `cmp3`: a `block` of style `normal` with one empty span (why the chosen option won).
- `description`: `A lead paragraph, an empty comparison table and a closing line on why the chosen option won.`
- `keywords`: `["comparison", "options", "table"]`
- `source`: `user` (Finding 1)

There is no heading, so the section fits under any level-2 heading and cannot break heading order
(FR-012). The table has a header row, which the site's `BlockTable` draws as a labelled, focusable scroll
region.

Rejected: a post-outline section. Don decided against it in clarify, and the writing guide prescribes no
post shape. Also rejected: `source: "theme"` in the seed. The API cannot record it, so every `baseline`
would show a diff.

### The `add-sections` command (FR-005, FR-006, FR-007, FR-009)

It lives in `scripts/operations/model-change.ts` as a fourth entry in `commands`, next to `remove-field`.
That keeps one model-change routine, one header and one test file. A new script was rejected because it
would copy the target, token and redaction logic.

```text
node scripts/operations/model-change.ts add-sections --to preview --preview-url <https://<alias>-dcc-web.drc-dev.workers.dev> [--check]
node scripts/operations/model-change.ts add-sections --to production [--check]
```

- **Target and tokens.** Extract the target resolution in `removeFields` into one helper,
  `resolveDeployedTarget`, and have both commands call it. It returns url, token, database name and the
  secrets to redact. Its rules are the current ones: `--to` is required and is `preview` or `production`.
  The preview needs `--preview-url`, checked by `parsePullArgs`, which refuses a version address. Production
  takes `vars.EMDASH_SITE_URL` from `wrangler.jsonc` and refuses `--preview-url`. The preview uses
  `EMDASH_PREVIEW_TOKEN` and production `EMDASH_TOKEN`, never swapped, and a missing token stops the run
  before any call. `EMDASH_HEADERS` is required. All of this happens before any request (spec US2-5). This
  is a coverage-preserving move: the existing remove-field tests keep guarding it unchanged.
- **API.** An injectable `makeSectionsApi(settings) => { request(method, path, body?) }`, added to
  `MainOptions` and `Ctx`. By default it builds `EmDashClient({ baseUrl, token, interceptors:
  [customHeadersInterceptor(headers)] })` and parses `EMDASH_HEADERS` the way `remove-field`'s child process
  receives it (one `Name: value` per line). Tests replace it with a stub, so no network call is made.
- **Logic.** The pure function is `applySections(api, seedSections, { check })`. For each section in
  `seed/seed.json` `sections`, in file order, it calls `GET /sections/<slug>`:
  - 200 → `present`, left untouched. A section Don has edited counts as present (spec US2-3).
  - 404 → `missing` under `--check`. Otherwise it calls `POST /sections` with `{ slug, title, description?,
    keywords?, content, source: "user" }`, reads the section back with `GET`, and reports `created`.
  - Any other status or error stops the run at once, with no retry. Sections already created stay, and a
    re-run creates only the rest.
  - The command makes no `PUT` or `DELETE` call. The stub records every method, and a test asserts this.
- **Production confirmation.** A real run on production asks for the database name typed
  (`dcc-web-content`), as `remove-field` does. `--check` asks nothing.
- **Output and log.** One line per section (`comparison: created`, `project-story: already present`, or
  `comparison: missing` under `--check`), then a summary count. Every line goes through `redact`. The log is
  `.cache/operations/model-change-add-sections-<stamp>-<id>.log`. The last line names the next step: take a
  backup, then `baseline` when the production run is done.
- The header comment and `helpText` gain the command. `docs/operations.md` describes it.

Rejected alternatives:

- **Creating the section by hand in the admin.** It is the fallback, but a hand-typed table drifts from the
  seed, and the spec asks for a committed command.
- **`emdash seed --on-conflict skip` against a live site.** EmDash's seed apply needs direct database
  access, not the API, and would touch collections and menus as well.
- **Raw `fetch`.** `EmDashClient` already handles the token, CSRF and Access interceptors, and worked
  against both live sites in slice 10.

## Principles touched

- **I. Tests.** The seed, a script and the content-model baseline change, so each starts with a failing
  test (Test plan below). Docs are not test-first.
- **II. Human review.** The command writes to deployed databases, so Don runs it. Agents run it only
  against stubs.
- **III. First-party before custom.** It uses EmDash's own sections API and client, and the built-in
  paragraph and table blocks. No Astro choice is involved, so the Astro Docs MCP was not needed.
- **IV. Architecture.** No route, binding or Worker change. EmDash's own tables are outside the
  "committed and applied through CI" rule, and Don applies the section with a committed script.
- **V. Content in the CMS, code in Git.** The section is part of the stored model, and its baseline is
  committed. Don applies it to the preview first, then production. No agent changes the model on a deployed
  site.
- **VI. Secrets.** Tokens come only from Don's shell, each is used only for its own target, and every
  printed or logged line is redacted.
- **VIII. Cost.** Nothing new runs or is stored beyond two rows. Expected monthly cost: $0.
- **IX. Accessible.** No public page changes. A filled-in Comparison keeps heading order (it adds no
  heading), and its table has a header row.

## Test plan (Principle I)

Each test is written first and seen to fail.

| Behaviour | Layer (primary) | File | Test |
|---|---|---|---|
| The seed holds `comparison` with the agreed shape, plus the unchanged `project-story`, and exactly 2 sections | unit | `tests/unit/content-model/seed.test.ts` (and a new shared helper `tests/unit/content-model/comparison-section.ts`, next to `project-story-section.ts`) | Change the "one section, project-story" test: keep `expectProjectStorySection`, add `expectComparisonSection`, and expect 2 sections. The helper checks the title, a non-empty description, no heading block, the block order (paragraph, table, paragraph), empty paragraph text, a header row of exactly `Option`, `Criterion 1`, `Criterion 2`, `Criterion 3`, two body rows of four empty cells, and `source` equal to `user` |
| The fixtures hold the same sections as the seed (FR-003) | unit | `tests/unit/content-model/fixture-seed.test.ts` | Replace the "holds the project-story section" test with one that keeps `expectProjectStorySection(fixtures)`, adds `expectComparisonSection(fixtures)`, and checks that `fixtures.sections` deep-equals `seed.sections` |
| The seed stays EmDash's export byte for byte (FR-004) | scripts (existing) | `tests/scripts/model-change.test.ts`, "is what EmDash's export-seed writes ..." | Existing test, unchanged. It fails if the order or keys are wrong |
| `add-sections`: creates only the missing sections, reports created and present, makes no PUT or DELETE, and a second run creates nothing (FR-005, SC-004) | scripts | `tests/scripts/model-change.test.ts`, new `describe("add-sections")` | A stub API holds `project-story` (with different content, standing for Don's edit). Run 1: one POST for `comparison`, with `source: "user"` and the seed's content. The stored `project-story` is unchanged. The output names both. Run 2: zero POSTs and both reported present |
| `--check` lists missing sections and changes nothing (FR-006) | scripts | same | Only GET calls; the output says `comparison: missing` |
| Token and target rules, refusal before any call, no token printed (FR-007, US2-5) | scripts | same | Preview: the stub receives `EMDASH_PREVIEW_TOKEN` and the preview URL. Production: `EMDASH_TOKEN` and `wrangler.jsonc`'s URL, after the typed name. A wrong typed name, a missing `--to`, an unknown `--to`, a version address or a missing token each stop with zero stub calls. A stub error that echoes the token is redacted in the output and the log |
| A failed write stops the run, with no retry | scripts | same | The stub fails the POST: exit 1, one POST attempt |
| `remove-field` behaviour after the target helper is extracted | scripts (existing) | `tests/scripts/model-change.test.ts`, `describe("remove-field")` | Existing tests, unchanged. They guard the moved logic, and no assertion is removed |
| No public page changes (FR-008, SC-003) | existing suites | all | No new test: nothing under `src/` reads sections. The existing page, template and accessibility suites pass unchanged |
| Docs | none | | `no behaviour: n/a (docs)` |

The `types` check: `tests/unit/content-model/types.test.ts` (existing) still passes because
`emdash-env.d.ts` does not change.

## Docs (FR-010)

- `docs/writing.md`: in "Writing and publishing a post", add a short paragraph on the **Comparison** section:
  what it gives (a lead paragraph, an empty four-column comparison table with a header row, and a closing
  line) and when to use it (any post or story that weighs options, inserted under a level-2 heading). In
  "Writing and publishing a project story", note that Project story already includes this table, so
  Comparison is for posts or a second comparison. Keep the cell convention (Yes, Partly, No; the chosen
  option in bold) in one place and refer to it. Mention that sections are copied in on insert and later
  edits to a section do not touch an entry.
- `docs/content-model.md`: replace the single `project-story` bullet's framing with a short list of the
  stored sections (`project-story`, `comparison`), each with its shape. State that both are in the seed and
  in both live databases (once Don applies them), and that the API stores a created section as `user`.
- `docs/operations.md`: in "Changing the content model on production", add a step for sections. Run
  `add-sections` with `--check`, then for real, preview first and then production, with a backup before
  each. Use the exact commands, the tokens and the typed confirmation. Note that `baseline` writes
  `source: "user"` and that the first real run also shows the known `project-story` line.
- `docs/complexity-review.md`, E5 row: part 1 (starter sections: Comparison added next to Project story,
  and the `add-sections` command) is done in this pull request. Part 2 (site settings) and part 3 (the
  widget trial) are open.

## Deploy safety (FR-009)

No code under `src/` reads sections, and the seed applies only to a fresh database. Deploying before or
after Don runs `add-sections` draws every page the same. The seeded test server gains one section row that
no page reads.

## Validation scenarios (for the PR body)

1. `bash scripts/run-guarded.sh 600 pnpm vitest run --project unit tests/unit/content-model` is green, with
   the new seed and fixture assertions.
2. `bash scripts/run-guarded.sh 600 pnpm vitest run --project scripts tests/scripts/model-change.test.ts` is
   green. That covers the round trip, `add-sections` create-only, check-only, token and target refusals, and
   the unchanged `remove-field`.
3. `node scripts/operations/model-change.ts types` leaves `emdash-env.d.ts` unchanged.
4. `node scripts/operations/model-change.ts add-sections` (no `--to`) prints the refusal and makes no
   request.
5. `[PREVIEW-CHECK]` Don's steps 1 to 4 below: the preview admin's Sections library lists Comparison and
   Project story, and Comparison inserts as described.

Contract notes: the command uses EmDash's `GET /_emdash/api/sections/<slug>` (`sections:read`) and
`POST /_emdash/api/sections` (`sections:manage`, body `CreateSectionBody`, where `source` is only `user` or
`import`). An Admin token has both permissions. The command never calls `PUT` or `DELETE`. It has exit code
0 on success, 1 on a stopped run and 2 on usage errors, as the existing commands do.

## Operator steps for Don (FR-011)

Run these in a terminal; agents never run them. Steps 1 to 4 come before approving the pull request, from
this branch's worktree. Steps 5 to 8 come after the merge, from the main checkout on an up-to-date `main`.
Either order is safe for the site (FR-009).

1. Open the branch's worktree and select Node:
   `cd /Users/doncoleman/orca/workspaces/dcc-web/e5-sections-settings-widgets && source ~/.nvm/nvm.sh && nvm use`
2. Record a Time Travel bookmark for the preview content database (the preview's backup):
   `pnpm exec wrangler d1 time-travel info dcc-web-content-preview --env-file /dev/null`
   Keep the bookmark it prints. To undo:
   `pnpm exec wrangler d1 time-travel restore dcc-web-content-preview --bookmark <that bookmark> --env-file /dev/null`
3. Set the preview token and the Access headers in this shell, then check and apply on the preview:
   `export EMDASH_PREVIEW_TOKEN='<the preview Admin token>'`
   `export EMDASH_HEADERS=$'CF-Access-Client-Id: <service token id>\nCF-Access-Client-Secret: <service token secret>'`
   `node scripts/operations/model-change.ts add-sections --to preview --preview-url https://br-065-starter-sections-dcc-web.drc-dev.workers.dev --check`
   It should list `comparison: missing` and `project-story: already present`. Then:
   `node scripts/operations/model-change.ts add-sections --to preview --preview-url https://br-065-starter-sections-dcc-web.drc-dev.workers.dev`
   It should print `comparison: created` and `project-story: already present`.
4. Open `https://br-065-starter-sections-dcc-web.drc-dev.workers.dev/_emdash/admin`, start a new post
   (do not publish it), open the Sections library with the section button, and confirm it lists
   Comparison and Project story. Insert Comparison: you should see an empty paragraph, a table headed Option,
   Criterion 1, Criterion 2 and Criterion 3 with two empty rows, and an empty paragraph. Delete the draft
   afterwards.
5. After the merge, go to the main checkout, update it and select Node:
   `cd /Users/doncoleman/Repos/dcc-web && git switch main && git pull && source ~/.nvm/nvm.sh && nvm use`
6. Take a production backup (dump and Time Travel bookmark):
   `bash scripts/operations/backup-content.sh`
7. Set the production token and the Access headers in this shell, then check and apply on production:
   `export EMDASH_TOKEN='<the production Admin token>'`
   `export EMDASH_HEADERS=$'CF-Access-Client-Id: <service token id>\nCF-Access-Client-Secret: <service token secret>'`
   `node scripts/operations/model-change.ts add-sections --to production --check`
   It should list `comparison: missing` and `project-story: already present`. Then:
   `node scripts/operations/model-change.ts add-sections --to production`
   When it asks, type `dcc-web-content`. It should print `comparison: created` and
   `project-story: already present`. Then open `https://www.doncoleman.ca/_emdash/admin` and check the
   Sections library as in step 4.
8. Optional (SC-005): take a second backup with `bash scripts/operations/backup-content.sh`, then run
   `node scripts/operations/model-change.ts baseline <the backup directory it printed>`. Expected:
   `comparison` shows no change. The one known line is `project-story`'s `"source": "theme"` becoming
   `"user"` (Finding 1), which comes from before this change. Do not commit that diff here.
   `git checkout -- seed/seed.json emdash-env.d.ts` drops it.

## Project Structure

### Documentation (this feature)

```text
specs/065-starter-sections/
├── spec.md
└── plan.md
```

### Source code touched

```text
seed/seed.json                                  # + comparison section
seed/fixtures.json                              # + the same section
scripts/operations/model-change.ts              # + add-sections, resolveDeployedTarget extracted
tests/unit/content-model/comparison-section.ts  # new shared shape check
tests/unit/content-model/seed.test.ts           # 2 sections, comparison shape
tests/unit/content-model/fixture-seed.test.ts   # fixtures sections equal seed sections
tests/scripts/model-change.test.ts              # add-sections describe block
docs/writing.md, docs/content-model.md, docs/operations.md, docs/complexity-review.md
```

**Structure Decision**: Existing layout. One command added to the existing operations script, and tests in
the existing unit and scripts projects.

## Requirement coverage

| FR | Plan part |
|---|---|
| FR-001, FR-002 | Design: the Comparison section; Test plan rows 1 and 2 |
| FR-003 | Design: in both seed files; Test plan row 2 |
| FR-004 | Findings 1 and 2; existing round-trip test |
| FR-005, FR-006, FR-007 | Design: `add-sections`; Test plan rows 4 to 7 |
| FR-008, FR-009 | Finding 4; Deploy safety |
| FR-010 | Docs |
| FR-011 | Operator steps for Don |
| FR-012 | Design: no heading, header row; existing accessibility suite |

## Risks

- `EmDashClient.request` is not in EmDash's published types. A rename at an upgrade would break the
  command's default API, and the stubbed tests would not catch it. A `--check` run fails loudly without
  writing, so Don sees it before any change. The cast is kept in one function.
- The preview alias in Don's steps exists only while the branch preview is deployed. Any other branch's
  preview alias reaches the same shared preview database.
- The first real `baseline` shows the `project-story` `source` line (Finding 1). It is expected and
  documented, and it is a follow-up, not this change.
- If the preview is reset (`content:pull --reset`), sections created by the API are lost with the rest of
  the model change. `docs/operations.md` already says to re-apply a model change after a reset. Running
  `add-sections` again restores them.

## Follow-ups (for the PR body)

- Bring the seed's `project-story` `source` from `theme` to `user` on the first real `baseline` run from
  production.
- E5 part 2 (site settings) and part 3 (the widget trial).
