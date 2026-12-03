# Review: fixture seed, seeded test server and content migration scripts

Chore `fixture-seed-migration-tools`, branch `chore/fixture-seed-migration-tools`, issue #219 (roadmap
slice 6). Reviewed 2026-12-03 against `origin/main...HEAD` (57 files, commits `06a4ae74` to
`3ed7b4d9`), read-only apart from this file. The review subagent could not write this file (the
harness returns a subagent's findings as text), so the orchestrator saved its report here unchanged.

## Verdict

The branch does what the plan asks and nothing a visitor can see. W1 to W8 are all present. Each new
test sits at the layer the plan names, and the three mutations I tried (in W3, W2 and W5) each turned a
test red. None of the guard tests changed: `no-content-reads`, `seed.test.ts` and
`no-real-content-in-tests`. The two pins that changed in `config-files.test.ts` guard as much as
before, or more. `seed/seed.json`, `astro.config.mjs`, `wrangler.jsonc`, `public/`, `src/styles/`,
`.github/` and `.claude/` are untouched. The only new file under `src/` is `BlockTable.astro`, and only
the fixture probe page imports it. I re-ran the W4 local dry run and got W4's counts exactly. It wrote
29 drafts, none published, and a second run created and uploaded nothing. The writer's interface
cannot publish, update or delete, and `--dev-bypass` refused a non-loopback URL. The fixture build
stays inside criterion 8. I found no CRITICAL or HIGH issues and eight LOW ones: four are docs or
comments that are stale or wrong, two are guards worth tightening, one is about how test-first evidence
is recorded, and one is a merge-conflict risk with slice 7. None of them should hold the gate.

## Findings

No **CRITICAL** findings. No **HIGH** findings.

**LOW**

1. **A stale and garbled sentence about the fixture site's Wrangler config.** At `docs/testing.md:41-44`
   it still says "the fixture site has no `wrangler.jsonc`", but the builder now writes one
   (`CONTENT_DB`, `MEDIA`, `nodejs_compat`). The edit also left a broken sentence: "copies
   `tests/fixtures/server/header-probe.astro`, the one server-rendered pages, which exist only there
   (...)". The comment at `playwright.config.ts:45` has the same stale claim ("no `wrangler.jsonc`
   there"). The conclusion still holds, because the generated file has no `assets` block and so no
   `not_found_handling`, but the reason given is wrong. *Close:* say the fixture root's
   `wrangler.jsonc` declares only the two stores and the flag, with no `assets` rules, and fix the
   sentence so it names both copied pages.
2. **Seed counts written as if they described the file-based fixture site.** `docs/testing.md:214-217`
   says the 4322 site "is built from fixture content only: 17 posts in the seed … loaded from
   `seed/fixtures.json`". The file-based pages on 4322, which the existing specs count, still come
   from the 16 file posts. The 17 seeded entries are served only through EmDash: just
   `/built-in-blocks/` reads them today. *Close:* keep the 16 file posts and the 5 projects as the
   file-based site's contents, and describe the seed's contents in a separate sentence.
3. **The `tsconfig.json` exclusion turns off type-checking for more than it needs to.** At
   `tsconfig.json:9`, `"tests/fixtures/server"` takes `header-probe.astro` out of `astro check` as
   well. That page was checked before; it has no imports and builds in place. The new
   `built-in-blocks.astro` is type-checked nowhere: its relative imports resolve only after the
   builder copies it to `src/pages`, so an error would show up only in the fixture build. *Close:*
   exclude only `tests/fixtures/server/built-in-blocks.astro`, and record in the PR body that the
   gate's fixture build is the probe page's only check.
4. **The footer-year freeze can now be skipped without anyone noticing.** At
   `tests/e2e/visual.spec.ts:44`, `open()` freezes the year only when the page has a `<footer>`.
   Before, `freezeFooterYear` threw on any visual page without one. Now a shell page that lost its
   footer goes through `open()` silently, and its fixture element shots would not catch the loss; only
   the footer's own subject from `/` would. Each page is loaded with `page.goto`, which waits for load,
   so the footer is never skipped because of a race. *Close:* turn the skip into a per-subject flag
   (for example `shell: false`) set only on the `built-in-blocks` subject, so every other subject
   still fails when its footer is missing.
5. **The `--dev-bypass` loopback refusal has no unit test.** The check at
   `scripts/migrate-content/cli.ts:98-101` sits inside `main()`, which no test reaches. I checked it by
   hand (`EMDASH_URL=http://example.com … --dev-bypass` exits 1 with the refusal), but a later edit
   could drop it and the gate would not notice. *Close:* move the URL check into an exported pure
   function and test it in `write.test.ts` beside `parseCliArgs`, covering `localhost`, `127.0.0.1`,
   `[::1]` and one public host.
6. **Most work items have no recorded failing run.** Every commit body is empty. The plan records a
   failing run only for W1 (where the only failure was a missing module) and for the two W4 defects
   ("2 failed, then 14 passed"). It records none for W2, W3 or W5 to W7. Principle I asks for each test
   to be seen to fail first. My three mutations show these tests can fail, but they do not show the
   tests failed before the code was written. *Close:* the orchestrator copies the implement
   subagents' first failing run for each item into the PR body.
7. **A roadmap claim about port collisions no longer holds, and the line is unwrapped.**
   `docs/emdash-roadmap.md:952-954` still says the single server "also ends the port collisions
   between parallel worktrees". The server that survives is on the fixed port 4322, so sibling
   worktrees still collide on that one port. The edited line also runs past the file's wrap width.
   *Close:* reword it to say one port is left to collide on, not two, and rewrap the line.
8. **The roadmap is edited outside the sections the plan named, against a parallel slice.**
   `docs/emdash-roadmap.md:213` (the summary list near the top) changes "the fixture-site builder" to
   "the file-based fixture builder". W8 names the slice 6, slice 11 and "Test simplification"
   sections, and the plan's Principle XI note says slice 7 (#220) may edit the same file. The change is
   correct, but it is one more place a merge with slice 7 can conflict. *Close:* nothing needed unless
   the merge conflicts; if it does, keep both edits.

### Implementers' deviations, judged

| Deviation | Judgment |
|---|---|
| `nodejs_compat` in the fixture-root Wrangler config | Justified. EmDash's runtime needs it under workerd, as the repository's own config already sets it. It is pinned by `fixture-site-content.test.ts` (the mutation that removed it went red) and documented. In scope. |
| Fixture images committed under `tests/fixtures/seed/media/` and copied whole | Justified. All 22 files are referenced by the seed, and every reference has a file (I checked both directions). The images are small; 8 are copies of a 3.9 KB `sample.png`. Copying the whole folder has the same effect as copying "the images the seed references". In scope. |
| `tsconfig.json` excludes `tests/fixtures/server` | Needed for the new page, but broader than it has to be (LOW 3). |
| `open()` freezes the footer year only when a footer exists | Works, but weakens a check a little (LOW 4). |
| A page-local caption colour rule on the probe page | Within W7, which allows the smallest page-local rule for axe. It is not in `src/styles/`, and the roadmap tells slice 8 to carry the value over. |
| "CI validates the committed seed" met by a unit test calling `validateSeed` | This is the plan's judgment call 1, and it holds: the unit test requires zero warnings, which the CLI's `--validate` does not check. The roadmap line is reworded. |
| Two writer defects fixed during the W4 dry run | In scope (W3 and W4). Each was fixed test-first with a recorded red run, and each has a test in `write.test.ts` (`{ term }` answer; `content_after` stays blocks). |

## Per work item

| Item | Done as planned? | Tests present, at the planned layer? |
|---|---|---|
| W1 Body converter | Yes | Yes: unit, `tests/unit/migrate-content/body.test.ts` (10 cases, including `every-part.mdx` and `<Figure>`) |
| W2 Entry mapping | Yes. The `writing` and `projects` landing files are skipped and reported for slice 9 | Yes: unit, `entries.test.ts`, content root built from `tests/fixtures/`. A mutation sending topics to `tag` went red |
| W3 Writer and CLI | Yes. The interface has no publish, update, schedule or delete | Yes: unit, `write.test.ts`, with an in-memory fake and CLI parsing. A mutation that disabled the slug skip went red. The loopback refusal is untested (LOW 5) |
| W4 Local dry run | Yes. Re-run in this review with the same counts (see Measurement) | n/a, as the plan says |
| W5 Seed and fixture build | Yes | Yes: unit, `content-model/fixture-seed.test.ts` (validateSeed, model equality, conformance, the three blocks) and `site/fixture-site-content.test.ts` (bundle copy, two bindings, media files). A mutation removing `nodejs_compat` went red |
| W6 Seeded server and setup project | Yes | Yes: unit over config in `config-files.test.ts` (fresh state, env file, dependencies, single match, coverage pin). The "posts the seed" case only checks that strings are present in the setup file; every Playwright run exercises the setup file itself |
| W7 Blocks page, table renderer, checks | Yes. The visual header count went from 66 to 70; there are 8 new baselines | Yes: component `BlockTable.test.ts`; e2e `built-in-blocks.spec.ts` (in `FIXTURE_SITE_SPECS`, `sections` project); a11y and visual as second layers, with the reason written in each spec. I did not run the Playwright checks (they are left to the gate) |
| W8 Docs | Yes, with the stale or inaccurate lines in LOW 1, 2 and 7 | `docs-content-structure.test.ts` and `description.test.ts` pass |

### Checks that must not be weakened

- **4322 command pin** (`config-files.test.ts:444`). The old test required the command to start with
  `pnpm run build:fixtures && `. That line is now a contains check, but the new case at `:452-460`
  anchors the whole start: `^rm -rf \.cache\/fixture-state && pnpm run build:fixtures && `. It also
  requires `rm -rf` to come before `wrangler dev`. Together the two cases are stricter than the old
  pin.
- **Project coverage pin** (`:551-566`). A project is left out of "declared" only if *every* other
  project lists it in `dependencies`. If one project drops `fixture-seed`, the setup project counts as
  declared again and the pin fails, because no script flags it. The new case at `:462-473` fails as
  well. The pin still guards what it guarded.
- `tests/unit/site/no-content-reads.test.ts`, `tests/unit/content-model/seed.test.ts` and
  `tests/unit/content/no-real-content-in-tests.test.ts` have no diff. `BlockTable.astro` imports
  nothing from EmDash, so the N1 scan still passes.
- No skill or `_shared/*.md` file changed. `.claude/skills/_shared/visual-baselines.md` states no
  subject count, so nothing there is stale.

## Measurement

Every run was in the foreground, one at a time, under the guard. No run was killed.

| Measurement | Before (plan) | After (this review) | Command |
|---|---|---|---|
| Fixture build | 11 s, 3.3 GB peak | 13 s wall (including the guard and pnpm start-up), `RUN_PEAK_MB=3381`, `RUN_EXIT=0` | `RUN_TRACE=1 bash scripts/run-guarded.sh 300 pnpm run build:fixtures` |
| Named unit and component tests | n/a | 12 files, 385 passed, peak 1391 MB, `RUN_EXIT=0` | `bash scripts/run-guarded.sh 400 pnpm exec vitest run --project unit tests/unit/migrate-content/ tests/unit/content-model/ tests/unit/site/config-files.test.ts tests/unit/site/fixture-site-content.test.ts tests/unit/site/no-content-reads.test.ts tests/unit/content/no-real-content-in-tests.test.ts tests/unit/site/docs-content-structure.test.ts tests/component/portable-text/BlockTable.test.ts` |
| Mutation spot-check (three temporary edits, reverted) | n/a | 3 of 3 caught (`write.ts` slug skip, `entries.ts` category to tag, `build-fixture-site.ts` `nodejs_compat`), `RUN_EXIT=1`; tree clean afterwards | the same Vitest command, on three files |
| W4 dry run, repeated | Run 1: posts 5 (13 uploads, 6 terms); the rest 24 (11 uploads, 11 terms); run 2: 0 created, 29 skipped | Identical. Posts run 1: created 5, uploaded 13, terms 6. Posts run 2: created 0, skipped 5. All collections: created 24, skipped 5, uploaded 11, terms 11. Full re-run: created 0, skipped 29, uploaded 0, terms 0. The local D1 holds 29 entries, all `draft`. Report kinds match W4 (pages: nav 7, component 9, inline-html 3, draft 1, visible 1; projects: story-visuals 6) | `astro dev --port 4330` (guarded start; it detaches itself, then `astro dev stop`), setup with `includeContent:false`, then `node scripts/migrate-content/cli.ts --dev-bypass [...]` under `run-guarded.sh 300`, with `EMDASH_TOKEN` and `EMDASH_HEADERS` unset |
| Non-loopback refusal | n/a | `EMDASH_URL=http://example.com … --dev-bypass` exits 1 with the refusal message | as above |

Dry-run hygiene: the worktree's existing `.wrangler/` (only a `deploy` folder) was moved aside first.
Afterwards the server was stopped, nothing was listening on 4330, the dry-run `.wrangler/` was deleted
and the original was put back. No token was used or printed. Real content stayed local in a gitignored
`.cache/migrate-content/report.json`.

Note: started from the guard, `astro dev` detached itself (`ASTRO_PREVIEW_BACKGROUND=1`), so while it
ran (about 1.5 GB RSS) the memory guard was not watching it. Future reviews should know this.

The CI `e2e` time (criterion 8, at most +1 min over 10 min 7 s) comes from the pull request's run.

## Acceptance criteria

1. **Met.** `seed/fixtures.json` passes `validateSeed` with no errors or warnings, and the conformance
   test passes. It holds 17 posts (13 generated plus `text-only`, `long-title`, `every-part` and
   `built-in-blocks`), 5 projects, the `sections` and `contact-form` pages, 3 career steps, 2 reading
   paths, 1 Now entry, and exactly one code block with a file name, one table and one captioned
   image.
2. **Met.** `seed/seed.json` has no diff and `seed.test.ts` passes.
3. **Left to the gate.** The 4322 server on a fresh D1 and the setup project reaching
   `seedComplete: true` are proven only by a Playwright run.
4. **Left to the gate.** CSP, `'unsafe-inline'`, axe and the visual checks on `/built-in-blocks/`. The
   8 baselines are committed.
5. **Met for the files; budget and API left to the gate.**
   `git diff --stat origin/main...HEAD -- tests/e2e/visual.spec.ts-snapshots` lists only the 8 added
   `built-in-blocks-*` files (4 darwin, 4 linux).
6. **Met by reasoning; not measured.** I did not run the plan's two-build comparison (it is not on
   this review's allowed list). From the diff: nothing that reaches a production route changed. The
   only `src/` file is `BlockTable.astro`, which nothing under `src/` imports. There is no
   `.emdash/seed.json` at the repository root, and `package.json` has no `emdash.seed`, so the
   production bundle still resolves `seed/seed.json`. `astro.config.mjs`, `wrangler.jsonc`, `public/`,
   `src/styles/`, `package.json` and the lockfile are unchanged, and the `tsconfig.json` change affects
   type-checking only. If Don wants the byte-level proof, the orchestrator can run the two guarded
   `pnpm run build`s.
7. **Met.** The migration unit tests pass, and the repeated W4 dry run wrote drafts only, with a
   second run creating and uploading nothing.
8. **Met for the build** (13 s and 3381 MB against limits of 15 s and 3.6 GB). Setup time and the
   CI `e2e` time are left to the gate and the pull request's run.
9. **Partly met.** `no-content-reads` and `no-real-content-in-tests` pass. `lint` and `typecheck` are
   left to the gate.

## Follow-ups for the PR body

- The LOW items above: 1, 2 and 7 (docs), 3 (narrow the tsconfig exclusion), 4 (make the footer skip
  an explicit flag), 5 (unit-test the loopback refusal) and 6 (cite each item's failing run).
- Slice 8: write the real block CSS for code, table and image in both themes, including the caption
  colour now set on the probe page (`--emdash-caption-color: #b9b6c9` in dark), and then refresh the
  four `built-in-blocks` baselines (a diff that is expected). Put `BlockTable` on the real routes and
  extend it for link marks and stacked marks; today it handles only one of `code`, `strong` or `em` per
  span. Repair the Wayfinder components and `<SelfAssessment />` by hand.
- Slice 9: write the `header` and `footer` menus from the reported `nav` lines; handle the skipped
  `writing` and `projects` landing files.
- Slice 10: project-story specifics (Options table ticks and bold, SVG diagrams through the `diagram`
  field; the scripts report SVGs and `story-visuals`).
- Slices 8 to 11, each: (1) move its specs from 4321 onto the seeded fixture entries on 4322; (2) Don
  runs `node scripts/migrate-content/cli.ts --collection <name>` against production with his own
  token and checks the drafts (agents never do; decision 14); (3) the switch-over deletes that
  collection's file fixtures from the builder.
- Slice 11: retire the 4321 real-content server and the file copying in the builder; the 4322 seeded
  build stays.
- Slice 12: delete `scripts/migrate-content/`.
- Before Don's first production run, re-run the W4 procedure on the EmDash version current at the
  time (the scripts rely on client internals and upload dedupe). A new category label is title-cased
  from its slug ("Agentic Ai"); Don can fix it in the admin.

## After the review (2026-12-03)

- LOW 1 closed: `docs/testing.md` and the `playwright.config.ts` comment now say the fixture root's `wrangler.jsonc` declares only `CONTENT_DB`, `MEDIA` and `nodejs_compat` with no `assets` rules, and name both copied pages.
- LOW 2 closed: the file-based site is described as 16 posts and 5 projects; the seed's contents (17 posts, 5 projects, 2 pages, 3 career steps, 2 reading paths, 1 Now entry) are a separate sentence.
- LOW 3 closed: `tsconfig.json` excludes only `built-in-blocks.astro`; `pnpm run typecheck` passes, so `header-probe.astro` is checked again.
- LOW 4 closed: `open()` takes a `footer` option (default true) and only the `built-in-blocks` subject sets `footer: false`; no baseline changed.
- LOW 5 closed: `isLoopbackUrl` is exported from `cli.ts` and unit-tested (localhost, 127.0.0.1, [::1], example.com), test first (red on the public-host case with a stub); `main()` still refuses a non-loopback URL.
- LOW 7 closed: `docs/emdash-roadmap.md` now says one fixed port (4322) is left to collide on instead of two, rewrapped.
- LOW 6 and 8 go to the PR body.
