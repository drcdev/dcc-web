# Plan: trim the docs and stop testing their wording

Slug `trim-docs-wording-tests`, branch `chore/trim-docs-wording-tests`, size small (no visible change).
The PR says `Closes #266`.

## Goal

The docs describe the site as it is now, and no test checks their wording
([#266](https://github.com/drcdev/dcc-web/issues/266); `docs/complexity-review.md`, phase C, item C3).
`docs/content-model.md` loses its migration history, `docs/operations.md` loses the restore drill record and
the section that repeats the constitution, the edge protections move from `docs/setup.md` into
`docs/operations.md`, prose references to headings that move are fixed, and "Agents have no CMS account" is
said once, in `CLAUDE.md` "Content". The doc-wording unit tests are deleted. One kind of doc test stays and is
widened to every doc under `docs/`: every repository path and pnpm script a doc names exists. Whether the
rest of `docs/setup.md` is retired in this run is the one open decision below.

## [NEEDS DECISION] What happens to the rest of `docs/setup.md`

C3 says "retire the other 1,000 lines", but neither C3, D1 nor decision 5 says what the setup check points at
once the file is gone, and D1 (slim the setup check) has not landed. Today every setup-check result carries
`docs: "docs/setup.md#<id>"` (`scripts/setup-check/schemas.ts:103` requires it, `checks/shared.ts:17`
builds it, `report.ts:127` prints "See <docs>"); all 24 items' anchors are referenced, from 22 files under
`scripts/` (50 lines, including `scripts/site-check/preview.ts:62,117` and `items.ts` where-texts) and about
30 test files (55 lines). Options:

1. **Keep `docs/setup.md` in this run, minus the edge protections and its "no CMS account" paragraph; retire it
   with D1 (recommended).** D1 deletes most of the checks whose links point into the file, so re-pointing
   them now is work D1 throws away, and the file is still what `pnpm setup:check` tells Don to read. The
   setup-check tests that keep its anchors in step with the registry stay until D1. This plan's work items
   assume this option. The PR body and the C3 note in `docs/complexity-review.md` say D1 retires
   `docs/setup.md` (no D1 issue exists yet).
2. **Retire `docs/setup.md` now and drop the `docs` field from the setup check.** Adds three items after W5:
   (W7) test-first, remove `docs` from `CheckResult` in `schemas.ts`, `types.ts`, `checks/shared.ts`
   (`docsLink`) and the "See" line in `report.ts`, with `tests/unit/setup/schemas.test.ts` and
   `tests/unit/setup-check/report.test.ts`; (W8) strip the `docs/setup.md#…` pointers from the 15 check
   files, `items.ts`, `scripts/site-check/preview.ts` and the comments in `scripts/deploy/*.ts`,
   `src/lib/site-origin.ts`, `providers/fs.ts`, `checks/emdash-secrets.ts`, and the matching assertions in
   about 25 files under `tests/unit/setup-check/**` and `tests/unit/site-check/preview.test.ts:115`; (W9)
   delete the drift one-to-one describe and the docs half of the gh-keyring block in
   `tests/unit/setup/drift.test.ts`, the anchor block in `tests/unit/setup/items.test.ts`, and
   `docs/setup.md`. It still fits small, but W8 is the largest item in the run and changes the output of a
   tool D1 is about to cut down.
3. **Keep a short `docs/setup.md` holding only the 24 anchored headings with one line each.** Keeps the links
   resolving with almost no content behind them; a stub that points nowhere useful. Not recommended.

## Acceptance

Before-measurements taken on 2026-12-08/09 at `origin/main` 7f57205b.

| Measure | Before (source) | After |
|---|---|---|
| `docs/content-model.md` lines | 497 (`wc -l`) | 370 or fewer; no `## From files`, `## Lost rules`, `## Lost guarantees` heading; no "slice <n>" left (`grep -c -i 'slice [0-9]'` = 0) |
| `docs/operations.md` lines | 371 (`wc -l`) | No `## Restore drill record` and no `## Why the site is set up this way` heading; a `## Edge protections` section with the three subsections; net line count lower than 371 |
| `docs/setup.md` lines | 1,081 (`wc -l`) | Option 1: about 1,020 (lines 1027-1081 gone, intro and 983-986 shortened). Option 2: file gone |
| Unit test files that read a doc under `docs/` | 10: `setup/{docs-structure,docs-dns,drift,items}`, `site/{docs-content-structure,docs-writing-structure,docs-operations-structure,design-source,deploy-preview}`, `content-model/description` (`grep -l` for `docs/` plus `readFileSync`) | 4: the new `site/docs-named-paths.test.ts`, `content-model/description` (seed, doc and types pin), `setup/drift` and `setup/items` (option 1; 2 under option 2) |
| Lines in the five doc-wording files deleted outright | 663 (`docs-structure` 325, `docs-dns` 36, `docs-content-structure` 80, `docs-writing-structure` 131, `docs-operations-structure` 91) | 0 |
| Unit suite | 183 files, 2,692 tests, `RUN_EXIT=0` (`bash scripts/run-guarded.sh 600 pnpm run test:unit`) | Green, `RUN_EXIT=0`; the implement summary reports the new totals and the removed test titles |
| "no CMS account" outside `specs/`, `.specify/chores`, `.specify/bugs` | 5 lines: `CLAUDE.md:73`, `docs/operations.md:26`, `docs/setup.md:983`, `docs/writing.md:17`, `tests/unit/site/docs-writing-structure.test.ts:34` (plus the C3 row in `docs/complexity-review.md`, which quotes the goal) (`git grep -n -i "no CMS account"`) | 1: `CLAUDE.md` (the C3 row aside) |
| `docs/setup.md` references outside the records | 54 files, 106 lines (`git grep -c`) | Option 1: drops only by the deleted test files. Option 2: 0 |
| Prose references to removed or moved headings | `docs/operations.md:9` ("Why the site is set up this way"), `docs/content-model.md:34-35, 406, 449` ("Lost rules", "Lost guarantees"), `docs/setup.md:10-11` ("Edge protections part"), and two already wrong: `docs/content-model.md:83` and `docs/design-source.md:68` cite "Writing and publishing a …" in `docs/operations.md`, which lives in `docs/writing.md` | `git grep -nE '"(Lost rules\|Lost guarantees\|From files\|Restore drill record\|Why the site is set up this way)"\|Edge protections part'` over `docs/` and `CLAUDE.md` finds nothing; the two wrong citations name `docs/writing.md`. No `](x.md#anchor)` link existed before or after |
| Path and script check over every doc | Today's docs, probed by hand: all paths exist except `.emdash/seed.json` (written by the fixture build, `docs/testing.md:87`) and `src/content/` (named as the removed folder in the tier table, `docs/testing.md:180`); all pnpm script names exist except the prose words `pnpm being` and `pnpm version` in `docs/setup.md:19,28` | The new test passes over every `docs/**/*.md`, with those four named exemptions only |

## Scope

In:

- A new unit test over every Markdown file under `docs/`: each backticked repository path exists and each
  `pnpm <name>` names a package script (W1).
- Deleting the doc-wording tests and the doc-wording blocks of mixed files, by the mapping below (W1, W2).
- `docs/content-model.md`: remove the intro's slice history (lines 9-14), the "Lost rules" bullet (34-35), the
  per-field lost-rule numbers, the "slice <n>" phrases in the kept sections, and the three closing sections
  (364-497) (W3).
- `docs/operations.md`: remove "Why the site is set up this way" (18-34) and "Restore drill record"
  (137-214), fold the two live limits of the restore procedure into "Restoring", fix the lead (W4).
- Edge protections (setup.md 1027-1081) move into `docs/operations.md`; "no CMS account" said once (W5).
- `docs/testing.md` docs-tier sentence; `docs/complexity-review.md` C3 and B3 status notes (W6).

Out:

- `.specify/memory/constitution.md` (its lines 15 and 67 stay the rule's home; its header note "doc-wording
  tests go in phase C3" is for the next `speckit-constitution` amendment).
- `scripts/ci/changed-paths.ts` and its test: no gate change in this run (see Decisions).
- Old records under `specs/`, `.specify/chores/`, `.specify/bugs/`.
- The setup check code, under option 1.

Follow-ups (PR body):

- D1 retires `docs/setup.md` along with the checks that link into it (option 1).
- B3's docs-tier cut: the docs tier still runs `test:unit` because the new path test reads `docs/`. No unit
  test reads `.claude/skills/` after W1, so skill files could become skip-safe; the comments in
  `scripts/ci/changed-paths.ts` (lines 7-13 and the `SKILLS_PREFIX` and `isDocs` doc comments) that say
  unit tests read skills become stale and go with that change.
- `CLAUDE.md` is skip-safe, so the new test does not read it (see Decisions); B3 can add it with a tier move.
- D2: code comments citing removed doc text, `src/lib/cms/pages.ts:50` ("lost rule 9") and
  `src/lib/content/reading-path-view.ts:1` ("lost rules 26 to 28", which cites a spec record, so it stays
  valid).
- Constitution header follow-up note about C3 is cleared at the next amendment.

## Principles touched

- **I. Tests and the release gate.** Docs wording is not test-first (constitution line 34), so the doc edits
  are `no behaviour: n/a`. The widened path and script check is a test, written first and run against today's
  docs before any source test is removed. Every removed assertion is mapped below; the live guards in mixed
  files keep a named home. The gate is not changed or weakened: the docs tier keeps running `test:unit`.
- **II. Human review.** Ordinary PR from `drc-agents`, Don approves.
- **V. Content in the CMS.** The agents rule keeps its home in the constitution; `CLAUDE.md` "Content" stays
  the one plain statement agents read. Nothing about the rule changes.
- **VI. Privacy and secrets.** The "keeps the secrets out of the record" checks (no email address, no
  token-shaped value) on `docs/writing.md` and `docs/operations.md` survive in the new file.

## Decisions (judgment calls)

1. **setup.md**: open, see `[NEEDS DECISION]`; items assume option 1.
2. **The surviving check** is one new file, `tests/unit/site/docs-named-paths.test.ts`, layer unit (the
   cheapest that can read a file and stat a path). It reuses today's two regexes from
   `docs-writing-structure.test.ts:41-47,117-124` and runs them over every `docs/**/*.md`. The exemptions are
   named in the file with their reason: paths `.emdash/seed.json` (the fixture build writes it) and
   `src/content/` (the tier table names the removed folder); script words `exec`, `install`, `emdash` (today's
   skip set), `being` and `version` (prose and a pnpm built-in in `docs/setup.md`; drop them under option 2).
3. **`CLAUDE.md` is not read by the new test.** It is skip-safe in `scripts/ci/changed-paths.ts`, and a path
   is skip-safe only when no check reads it; reading it would need a tier change. Its four named paths exist
   today (probed) and W6 rechecks them by hand.
4. **Docs tier unchanged.** `docs/testing.md`'s sentence is rewritten to say the docs tier keeps `test:unit`
   because the path and script check reads `docs/`, and that making it secretlint only is B3's follow-up.
   `changed-paths.ts` is not edited (no gate change in this run; B3 owns the cut).
5. **The secrets-out-of-the-record checks** are kind (c), not wording: they move into the new file, applied to
   the same two docs as today (not widened, so no new failure mode).
6. **"No CMS account" said once**: `CLAUDE.md` "Content" (lines 72-76) stays as written and is the one
   statement. `docs/writing.md` "What agents may do" keeps its heading and becomes a two-line pointer to
   `CLAUDE.md` "Content" plus the one fact found nowhere else (EmDash's roles page does not say whether a
   Contributor can edit published content, so the site treats one as drafting new entries only). The
   `docs/operations.md` row goes with its section. `docs/setup.md` 983-986 keeps its first sentence ("The
   admin has one account: Don's, the Admin.") and the Subscriber default-role fact, and points to `CLAUDE.md`
   for agents.
7. **`CLAUDE.md`** has no baseline or pixel section at HEAD (removed with the pixel tests in B1), so that
   bullet of the issue is already met. Under option 1 nothing else in it goes stale ("the setup check reads as
   Don" stays true); W6 confirms and changes nothing unless a reference broke.
8. **Lost-rule numbers in `docs/content-model.md`.** Each "Rule lost: <rule> (<n>)." and "Rules lost: …"
   in the collection tables and notes becomes "Not checked on save: <rule>." with the number dropped, and the
   "(lost rule <n>)" parentheticals at 65, 67, 69 and 151 are dropped (each sentence already says what the
   page does). The "Lost rules" bullet at 34-35 becomes one "How to read this page" bullet: "**Not checked on
   save** names a rule the admin cannot enforce. The template copes as the notes under each table say, or
   Don keeps to it." The "That rule is not numbered below" sentence at 279 goes. Where a removed "Lost rules"
   row held the only statement of how the template copes (rows 7, 11-17, 21-29 are the ones to check), the
   implement subagent adds it in a short clause to the kept note, using the row's wording.
9. **Migration history in kept sections** ("Filled in slice 8", "since slice 9", "removed in slice 12",
   "(slice 11)") is cut down to the present fact. "Lost guarantees" goes whole (it records what the move
   lost; the live consequences are in `docs/writing.md` and `docs/operations.md`).
10. **operations.md, Why section.** Every row restates the constitution or another section, except two facts:
    previews are not edge-cached so the performance budget is judged on production, and the preview questions
    database keeps the name `dcc-web-preview` because D1 has no rename. The first moves as one sentence into
    "Known risks" or the lead; the second is already in `docs/architecture.md:75` and goes. Line 9's "(see
    'Why the site is set up this way')" becomes "(the constitution, Principle V)".
11. **operations.md, drill record.** The record goes (dates, timings, sizes, what was created). Two paragraphs
    describe limits of the procedure as it stands and move, shortened, to the end of "Restoring": what the
    media check does not cover (199-203) and what the drill did not prove (204-206). The three findings were
    fixed in `scripts/operations/restore-drill.sh` and are covered by `tests/scripts/restore-drill.test.ts`;
    they go. "Restoring" line 100 ("The drill below proved parts of it") becomes "The restore drill
    (`scripts/operations/restore-drill.sh`) proved parts of it on scratch resources on 2026-12-04."
12. **The local `content:pull` proof paragraph (205-213)** goes: its four defects are fixed and tested, and its
    one live fact, that the remote runs (production to preview) have not been done, moves as one sentence into
    "Copying content between environments".
13. **`tests/unit/site/design-source.test.ts`** keeps only its last describe (the `.reference` leakage guard)
    and is renamed `tests/unit/site/reference-leakage.test.ts` with `git mv`, since it no longer reads the
    doc.
14. **`docs/setup.md` tests under option 1.** `drift.test.ts` "registry <-> docs/setup.md one-to-one
    coverage" and `items.test.ts` "every item has a matching docs/setup.md anchor" stay: they keep the links
    the setup check prints resolving, a kind (b) check on a path a tool names. `drift.test.ts` "every
    gh-keyring manifest entry is named in docs/setup.md and lives in no committed file" stays whole.

## Coverage mapping

Kinds: (a) wording only, (b) a path or script a doc names exists, (c) guards live behaviour.

| Source file and blocks | Kind | Destination |
|---|---|---|
| `tests/unit/setup/docs-structure.test.ts`, all 4 describes ("docs/setup.md structure", "edge-case content", "contact-form part", "content management part", "main address part and live hosts runbook"; 26 blocks) | (a) | wording only: removed by #266/C3. The anchors-in-order check is held by `drift.test.ts` one-to-one and `items.test.ts` anchor block (option 1) |
| `tests/unit/setup/docs-dns.test.ts`, "docs/setup.md DNS content" (2) | (a) | removed by #266/C3 |
| `tests/unit/site/docs-content-structure.test.ts`: "docs/design-source.md content structure" (names %s, maps %s, accessibility subsection) | (a), the named paths also (b) | removed; the existence of every backticked path in `docs/design-source.md` is held by `docs-named-paths.test.ts` |
| same file: "removed sections are not named in guides" | (a) | removed by #266/C3 |
| same file: "docs/content-model.md pages guidance" (has the %s paragraph, names every reserved first segment, names the addresses Don keeps) | (a) | removed; the reserved segments themselves are held by `tests/unit/content-model/seed.test.ts` |
| `tests/unit/site/docs-writing-structure.test.ts`: "names only repository paths that exist", "names only pnpm scripts that exist" | (b) | `docs-named-paths.test.ts`, widened to every doc |
| same file: "keeps the secrets out of the record" | (c) | `docs-named-paths.test.ts`, same assertions on `docs/writing.md` |
| same file: "has the general sections…", "tells Don how to write, preview and publish a post…", "…project stories…", "…Now, a reading path or a career step…", "follows a rename, states the freeze…" | (a) | removed by #266/C3 |
| `tests/unit/site/docs-operations-structure.test.ts`: "names only pnpm scripts that exist", "names only repository paths that exist" | (b) | `docs-named-paths.test.ts` (the extra `toContain` lines for `content:pull`, `restore-drill.sh`, `backup-content.sh` are (a) and go) |
| same file: "keeps the secrets out of the record" | (c) | `docs-named-paths.test.ts`, same assertions on `docs/operations.md` |
| same file: "has each required section, in order", "explains what a publish purges…", "names the three tags…", "says a content pull is never scheduled…", "records the drill with its date and result" | (a) | removed by #266/C3 |
| `tests/unit/site/design-source.test.ts`, describe "docs/design-source.md" (exists, three headings, How to get Flux, Mapping ×5, Accessibility adjustments ×4; 12 blocks) | (a) | removed by #266/C3 |
| same file, describe ".gitignore and src/ have no .reference leakage" (2) | (c) | stays, file renamed `tests/unit/site/reference-leakage.test.ts` |
| `tests/unit/content-model/description.test.ts`: "accounts for every top-level key…From files table", "says for each key what it becomes…", "lists no project key in the From files table…", "says projects are filled…", "settles each lost rule that named slice 10…", "carries the numbered list of lost rules…" (6), and the `fileSchemas` constant | (a) | removed by #266/C3 |
| same file: "<slug>: lists each field of the seed and no other", "<slug>: appears in emdash-env.d.ts…", "%s: the problem label states the rule", "emdash-env.d.ts holds the collections…", "notices a field or a collection in the types…", "names every collection heading once…", "lists the taxonomies and the menus…", "names the collections each taxonomy is used by…" | (c) | stay (the seed, doc and types pin) |
| `tests/unit/site/deploy-preview.test.ts`, describe "docs/setup.md {#workers-builds}" (exists, names pnpm run deploy:preview, says the build command stays…; 3) | (a) | removed; the deploy commands themselves are held by the kept describes "previewDeploySteps" and "scripts/deploy/preview.ts run as a child process" |
| `tests/unit/setup/drift.test.ts`, `tests/unit/setup/items.test.ts` | (b)/(c) | unchanged under option 1 |
| `tests/unit/site-check/preview.test.ts:115` (message names `docs/setup.md#pipeline-secrets`) | (c), script output | unchanged under option 1 |

## Work items

Order: the new check first, then every wording test is gone before any doc it reads is trimmed, so each
item leaves the tree green. Each implement subagent runs the targeted Vitest files under
`bash scripts/run-guarded.sh`, then `verify:quick` under the guard, and reports the test titles it removed.

### W1: Add the path and script check over every doc, then delete four doc-wording files

- [ ] Write `tests/unit/site/docs-named-paths.test.ts` (layer: unit) per Decisions 2 and 5: one `it.each`
  per doc file under `docs/` (recursive, `.md`) for paths, one for pnpm scripts, and the two "keeps the
  secrets out of the record" blocks for `docs/writing.md` and `docs/operations.md`. Test-first: run it on
  today's docs without the exemptions and see it fail on exactly `docs/testing.md` (`.emdash/seed.json`,
  `src/content/`) and `docs/setup.md` (`being`, `version`); add the named exemptions and see it pass. Also
  make it fail for the right reason once by naming a missing path in a scratch copy (do not commit that).
- [ ] Then delete `tests/unit/site/docs-writing-structure.test.ts`, `tests/unit/site/docs-operations-structure.test.ts`,
  `tests/unit/site/docs-content-structure.test.ts` and `tests/unit/setup/docs-dns.test.ts`.
- Files: the five above. Test: new-first as described; run the new file and the unit project.

### W2: Delete the remaining doc-wording tests and blocks

- [ ] Delete `tests/unit/setup/docs-structure.test.ts`.
- [ ] `tests/unit/content-model/description.test.ts`: delete the six blocks named in the mapping (titles
  starting "accounts for every top-level key", "says for each key what it becomes", "lists no project key",
  "says projects are filled", "settles each lost rule", "carries the numbered list of lost rules"), the
  `fileSchemas` constant and its comment, and the header comment's "accounts for every setting of the file
  collections it replaces (FR-018, FR-019)". Keep every other block and helper still used; remove a helper
  only if nothing uses it after the cut (`names` and `section` are still used).
- [ ] `tests/unit/site/deploy-preview.test.ts`: delete the describe "docs/setup.md {#workers-builds}" and any
  import used only by it. Keep the other two describes.
- [ ] `tests/unit/site/design-source.test.ts`: delete the describe "docs/design-source.md" and the doc-path
  helpers it alone uses; keep ".gitignore and src/ have no .reference leakage"; `git mv` the file to
  `tests/unit/site/reference-leakage.test.ts`.
- Files: the four test files. Test: existing; removal mapped above. Run the three remaining files, then the
  unit project; report the removed titles.

### W3: Trim `docs/content-model.md` to the current model

- [ ] Remove lines 9-14's slice history (keep "The seed holds the model only…" and one sentence that all
  content is in the database and none in files), the three closing sections (`## From files`, `## Lost
  rules`, `## Lost guarantees`, 364-497), and every "slice <n>" phrase in the kept sections, per Decision 9.
- [ ] Rewrite the lost-rule citations per Decision 8 (table cells at 47, 48, 52, 97-99, 115, 169, 177,
  183-185, 217, 222-226, 230, 240-241, 255, 294, and the notes at 65, 67, 69, 151, 279; recheck with
  `grep -nE 'lost|\([0-9]+\)'`).
- [ ] Line 83: cite `docs/writing.md`, "Writing and publishing a post", not `docs/operations.md`.
- Files: `docs/content-model.md`. Test: `no behaviour: n/a (docs wording)`; run
  `tests/unit/content-model/description.test.ts` and `tests/unit/site/docs-named-paths.test.ts` (the kept
  pin reads the collection, Taxonomies and Menus sections).

### W4: Trim `docs/operations.md`

- [ ] Remove "Why the site is set up this way" (18-34) per Decision 10 and "Restore drill record" (137-214)
  per Decisions 11 and 12; rewrite the lead (3-5) without "the record of the one real restore drill"; fix
  line 9's citation and line 100's "The drill below".
- Files: `docs/operations.md`. Test: `no behaviour: n/a (docs wording)`; run `docs-named-paths.test.ts`
  (the doc still names `scripts/operations/restore-drill.sh` and `backup-content.sh` in "Backups" and
  "Restoring").

### W5: Move the edge protections and say "no CMS account" once

- [ ] Move `docs/setup.md` 1027-1081 ("# Edge protections" with "API rate-limiting rule", "HTTP DDoS
  attack alert", "Plan tier") into `docs/operations.md` as `## Edge protections` (subsections `###`), after
  "Known risks", unchanged in substance; its first paragraph drops "not setup items… `pnpm setup:check`
  does not check them" only if it no longer reads naturally, and otherwise keeps it.
- [ ] `docs/setup.md`: delete 1027-1081; intro lines 9-11 point to `docs/operations.md`, "Edge protections";
  983-986 per Decision 6.
- [ ] `docs/writing.md` "What agents may do" (15-23) per Decision 6.
- Files: `docs/setup.md`, `docs/operations.md`, `docs/writing.md`. Test: `no behaviour: n/a (docs wording)`;
  run `docs-named-paths.test.ts`, `tests/unit/setup/drift.test.ts` and `tests/unit/setup/items.test.ts`
  (the 24 anchors must still be there).

### W6: Docs tier sentence, review status and the final link check

- [ ] `docs/testing.md`: replace the sentence at 193-194 ("The docs tier stays at secretlint and `test:unit`
  until the doc-wording unit tests are deleted (#266, C3)…") per Decision 4, naming
  `tests/unit/site/docs-named-paths.test.ts`.
- [ ] `docs/complexity-review.md`: append "Done in #266: …" to the C3 row (what was removed, the surviving
  check, and that `docs/setup.md` waits for D1 under option 1), and in B3 replace "The docs-tier cut waits
  for C3 (#266)." with where it now stands.
- [ ] `docs/design-source.md:68`: the guides for pages, posts and projects are in `docs/writing.md`; fix the
  citation.
- [ ] `CLAUDE.md`: confirm per Decision 7; change only a broken reference, if any.
- [ ] Run the acceptance greps and `wc -l` and record the after-figures in the summary.
- Files: `docs/testing.md`, `docs/complexity-review.md`, `docs/design-source.md`, possibly `CLAUDE.md`.
  Test: `no behaviour: n/a (docs wording)`; run `docs-named-paths.test.ts`.

## Risks

- **A lost-rule row held the only statement of a template behaviour.** Decision 8 makes W3 check the listed
  rows and carry the cover into the kept note; review reads the diff for dropped facts.
- **The widened check fails on a doc for a reason other than the four probed.** The probe was by hand with the
  same regexes; if the test finds another miss, fix the doc if the path is stale, or add a named exemption with
  its reason; never loosen the regex.
- **Deleting a wording test that also guarded behaviour.** The mapping names each block; the implement
  subagent reports removed titles, and review checks them against the mapping (a past run lost kept tests from
  an open-ended brief).
- **Option 2 chosen late.** W7-W9 come after W5 and need W1-W6 unchanged except the exemption words and the
  W5 setup.md edits, which become a delete.
- **Gate tier.** The PR touches `tests/` and is the full tier; CI is the gate. The docs tier keeps running
  the unit tests, so no doc-reading check is skipped.

## Preview checks

None. Nothing reaches the site.
