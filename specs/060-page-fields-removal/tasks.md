---

description: "Task list for removing the seven old page fields (E2 stage 3)"
---

# Tasks: Page fields to built-ins, stage 3 (remove the seven old fields)

**Input**: `specs/060-page-fields-removal/plan.md` (work items W1 to W5, coverage map) and `spec.md`

**Tests**: Principle I. Each code or behaviour-changing task is preceded by test tasks that are written first and seen to fail. Each test task names its one layer. Docs tasks have no test task (`no behaviour: n/a (documentation)`).

**Organization**: One phase per plan work item, in the plan's order. Phases 1 to 4 are each done by one fresh subagent. Phase 5 is Don's, never an agent's.

## Format: `[ID] [P?] Description`

- **[layer: ...]** names a test task's one primary layer.
- Run every Vitest, Playwright, `astro build` and `verify:quick` call as `bash scripts/run-guarded.sh <seconds> <cmd...>` (CLAUDE.md, Local toolchain). Read the `RUN_EXIT=` line. Keep only pass/fail and failing test names.

## Rules for every task

- No task signs in to the EmDash admin, runs `remove-field`, or runs a full `pnpm run verify`. The orchestrator runs the gate after asking Don.
- The only permitted use of `scripts/operations/model-change.ts` is the local `types` subcommand (T009). `remove-field`, `baseline` with a deployed target, and anything taking `--to` are Don's.
- Every test title below is exact. Do not change a test not listed here ("and similar" is not a task). After a phase, `git diff` the test files and check that no test title outside this list was removed or renamed.

---

## Phase 1: W1 Seed, types, fixtures and the field table

**Purpose**: The seed baseline and fixtures lose the seven fields (`pages` goes to 10 fields).

**Expected `pnpm run verify:quick` at the end of this phase**: green. The reader still reads the seven keys from plain objects, and no unit test seeds from `seed/seed.json` into the reader. The reader test that is meant to fail first is added in Phase 2. Seeded Playwright specs are NOT in `verify:quick`; they are expected red after this phase (`pages-seeded.spec.ts` T11 and T13 and `home.spec.ts` h1, because the fixture data changed) until Phase 3. Do not run or fix them here. If `verify:quick` is red in any test outside the files listed in this phase, report it and stop; do not fix it.

- [X] T001 [layer: unit] In `tests/unit/content-model/seed.test.ts`, change `field rules` > **"pages"**: `pages` field slugs equal, in order, `title description path template share_image feature_image intro_photo intro_bio content content_after`; no `pages` field's `validation.pattern` equals `LINK_TARGET.source`; `intro_photo` and `intro_bio` not required; template options and content types as today. The two `pattern(... "intro_*link_url")` lines and the seven-name required loop go. Leave "DRC_DEV and HTTPS and LINK_TARGET" as it is.
- [X] T002 [layer: unit] In `tests/unit/content-model/fixture-seed.test.ts`, rename and change **"holds the home page with every intro field and an empty body, and a second home page with a body and partial intro"** to "holds the home page with a photo, a bio and an empty body, and a second home page with a body": `home` has `intro_photo` and `intro_bio` and an empty body; `fixture-home-text` has body text.
- [X] T003 [layer: unit] In the same file, rename and change **"holds the contact pages: one with a two-paragraph note, one with none"** to "holds the contact pages: `contact` with a two-paragraph body, `contact-form` with body text, and one with none".
- [X] T004 [layer: unit] In the same file, add "sets no page field the fixture model does not list": every key of every page's `data` is a `pages` field slug of the fixture model (name-free; it does not name the seven fields).
- [X] T005 Run `seed.test.ts` and `fixture-seed.test.ts` under the guard and see T001 to T004 fail on the current seed and fixtures (the model-equality test in `fixture-seed.test.ts` may also fail; note it).
- [X] T006 Edit `seed/seed.json` by hand: delete the seven field objects (`intro_name`, `intro_tagline`, `intro_link_label`, `intro_link_url`, `intro_second_link_label`, `intro_second_link_url`, `contact_note`) from `pages`. Nothing else changes.
- [X] T007 Edit `seed/fixtures.json`: remove the same seven field objects from its `pages` model and the seven keys from every page's `data`. Give `contact` a body of two Portable Text paragraphs, "Fixture note on the contact page." and "A second fixture paragraph." (copy the block shape from `contact-form`'s body). `home` keeps title "Home", `intro_photo`, `intro_bio` and an empty body; `fixture-home-text` keeps its body and bio; the `home-buttons` menu, `fixture-contact-plain`, `fixture-empty-contact` and `fixture-empty-home` are unchanged apart from the removed keys.
- [X] T008 Confirm from the source of `scripts/operations/model-change.ts` (the `types` entry in `commands` and `typesCommand`) that `types` reads and writes local files only and contacts no deployed database. If it does anything else, skip T009 and report.
- [X] T009 Only after T008: run `source ~/.nvm/nvm.sh && nvm use && node scripts/operations/model-change.ts types` from the repository root to regenerate `emdash-env.d.ts` from the seed. No other subcommand, no `--to`.
- [X] T010 In `docs/content-model.md`, remove the seven rows from the `pages` table (10 rows remain), in the same task, because `tests/unit/content-model/description.test.ts` holds the table equal to the seed. Do not touch the template notes or add the "still in the admin" sentence here (Phase 4). `no behaviour: n/a (documentation); description.test.ts guards it`.
- [X] T011 Run under the guard: `seed.test.ts`, `fixture-seed.test.ts`, `types.test.ts`, `description.test.ts` and `tests/scripts/model-change.test.ts` (the round trip must stay byte for byte; if it fails, regenerate the `pages` block from EmDash's export of a scratch database as the test does, never adjust the test). Then `bash scripts/run-guarded.sh 900 pnpm run verify:quick` and report the result.

**Checkpoint**: seed, fixtures, types and field table agree; `verify:quick` green.

---

## Phase 2: W2 Reader, layout, card and templates

**Purpose**: The reader, card and templates stop using the seven fields; the home card heading is the page title; buttons come only from the menu; no tagline; the contact note is the body.

**Expected `pnpm run verify:quick` at the end of this phase**: green (unit and component layers, typecheck, lint and build). **Between T012 and the source edits (T022 onward) it is red by design**: the tests listed in T012 to T021 must be seen to fail first. Do not fix them early, and do not stop because of them. The exact tests expected red after the test tasks and before the source edits are: `pages.test.ts` "reads no entry field that the baseline's pages collection does not list", "fills every PageView field from a default-template entry", "carries each filled intro field and leaves an empty one out (lost rule 7)"; `home-buttons.test.ts` "returns no buttons when the menu is undefined, empty or has no usable link"; `HomePage.test.ts` "draws the home-buttons menu in the card", "draws no card buttons when homeButtons is absent, empty or has no usable link, even if the page view carries old links", "draws the page title as the one h1, even if the page view carries an old name"; `ContactPage.test.ts` "draws the page body in the note area", "draws no note when the body has no text, even if the page view carries an old note"; `HomeIntro.test.ts` "renders the bio and no tagline line, even if one is passed". Playwright specs stay red until Phase 3 and are not run here.

- [X] T012 [layer: unit] `tests/unit/cms/pages.test.ts`: add **"reads no entry field that the baseline's pages collection does not list"**. Build an entry whose `data` is a `Proxy` recording every string key read, map it with `toPageView`, and expect every key read to be a slug of the `pages` fields in `seed/seed.json` or one of the non-field keys the reader needs (`id`, and whatever `toSeoPanel` reads, for example `seo`; list them literally with a comment). The test does not name the seven fields. It must fail now, because the reader still reads seven keys the seed no longer lists.
- [X] T013 [layer: unit] Same file: change **"fills every PageView field from a default-template entry"**: expect `intro: {}` and `expect(view).not.toHaveProperty("contactNote")`.
- [X] T014 [layer: unit] Same file: change **"carries each filled intro field and leaves an empty one out (lost rule 7)"**: only `intro_photo` and `intro_bio`; `full.intro` equals `{ photo, bio }`; the sparse case (`intro_bio: ""`) gives `intro` equal to `{}`.
- [X] T015 [layer: unit] Same file: remove **"keeps an intro link only as a complete label-plus-address pair, 0 to 2, in order (lost rule 7)"** and **"splits contact_note on blank lines into plain-text paragraphs; markup stays text (T13)"**. Before removing, confirm their coverage exists (coverage map): `home-buttons.test.ts` "takes two usable links in order", "leaves out an empty or blank label", "leaves out an address that is not one slash or https…", "ignores a third usable link", and `ContactPage.test.ts` "draws the page body in the note area". Run both files after.
- [X] T016 [layer: unit] `tests/unit/cms/home-buttons.test.ts`: every call drops the fallback argument; change **"returns the fallback unchanged when the menu is undefined, empty or has no usable link"** to "returns no buttons when the menu is undefined, empty or has no usable link" (expects `[]` each time).
- [X] T017 [layer: component] `tests/component/templates/HomePage.test.ts`: the `intro` const is `{ photo, bio }`. Change **"draws the home-buttons menu in the card instead of intro.links when it has usable links"** to "draws the home-buttons menu in the card" (the old-label lines go). Change **"draws intro.links when homeButtons is absent or empty"** to "draws no card buttons when homeButtons is absent, empty or has no usable link, even if the page view carries old links" (page `intro` carries `links: [...]` cast `as never`; the card section has no link but GitHub and LinkedIn). Change **"draws the intro name as the one h1, then the two buttons"** to "draws the page title as the one h1, even if the page view carries an old name" (`intro.name: "Old name"` cast `as never`; the h1 is the title).
- [X] T018 [layer: component] `tests/component/templates/ContactPage.test.ts`: change **"draws the page body in the note area instead of the contact note when the body has text"** to "draws the page body in the note area"; change **"falls back to the contact note when the body has no text"** to "draws no note when the body has no text, even if the page view carries an old note" (`contactNote` cast `as never`; no `data-contact-note`, no note `<p>`); remove **"draws each note paragraph as one <p> and shows markup as text"** (covered by "draws the page body in the note area" and the seeded CSP and T9 rich-body tests; confirm both exist before removing); make "draws one h1", "draws the contact form once" and "owns the privacy sentence…" draw from the body case instead of `withNote`. "draws no note paragraph and no empty note when there is no note" stays.
- [X] T019 [layer: component] `tests/component/HomeIntro.test.ts`: the `intro` const loses `tagline`. Change **"renders the tagline and the bio"** to "renders the bio and no tagline line, even if one is passed" (draw with `tagline` cast `as never`: the text is absent and no `p` carries `italic`). In **"draws only the name when nothing else is set: no photo, tagline, bio or button"** and **"is photo, name, tagline, bio, GitHub, LinkedIn, main, second call to action"** drop the tagline from the title and the order.
- [X] T020 [layer: component] Stubs, type fixes only with no assertion change: `tests/component/templates/helpers.ts`, `tests/component/cms/home-page-failure.test.ts`, `tests/component/NotFound.test.ts`, `tests/unit/site/sitemap.test.ts` each use `intro: {}` and no `contactNote`; `tests/component/PageLayout.test.ts` tests **"replaces the title heading with the card and keeps one <h1>"** and **"lets the panel title replace the home page's site-name title…"** use `intro: { photo, bio }` and `intro: {}`. (This is a type-fix task: the tests keep passing; typecheck is what fails until T022.)
- [X] T021 Run the test files of T012 to T019 under the guard and record that exactly the tests listed in this phase's header fail (see the phase note), and that none of the others do.
- [X] T022 [P] `src/lib/cms/pages.ts`: `PageView.intro` becomes `{ photo?: ImageValue; bio?: string }`; remove `contactNote` from `PageView`; `toPageView` stops reading the seven keys; delete `toLink` and `paragraphs` after `grep` shows no other caller.
- [X] T023 [P] `src/lib/cms/home-buttons.ts`: `chooseHomeButtons(menu: readonly MenuLink[] | undefined): HomeButton[]`, no fallback argument; no usable link gives `[]`; the other rules unchanged (non-empty trimmed label, `LINK_TARGET`, first two).
- [X] T024 `src/layouts/PageLayout.astro`: build the card as `home ? { ...page.intro, name: page.title, links: chooseHomeButtons(navigation.homeButtons) } : undefined`; no new prop.
- [X] T025 `src/components/page/HomeIntro.astro`: `intro: HomeCard` where `HomeCard = PageView["intro"] & { name: string; links: HomeButton[] }`, declared in the component's Props; delete the tagline line; with `links` empty the button group draws nothing.
- [X] T026 `src/layouts/templates/HomePage.astro`: pass `page` as it is; no `chooseHomeButtons` import. `src/layouts/templates/ContactPage.astro`: one condition, `hasBodyText(page.content)`; true draws the styled `EntryBody` in the note slot as today, otherwise the form alone with the privacy sentence; delete the `contactNote` branch. `ContactForm.astro`, `allowTurnstile` and the privacy sentence are unchanged.
- [X] T027 `src/pages/interactive/wayfinder.astro`: its `PageView` stub uses `intro: {}` and no `contactNote`. Update code comments in the files changed in this phase so none describes a fallback.
- [X] T028 Run the changed test files, then `bash scripts/run-guarded.sh 900 pnpm run verify:quick`; both green. Check that the existing seeded GC2 cache-tag tests are untouched (no edit to `navigation.ts` or `[...slug].astro`).

**Checkpoint**: unit, component, typecheck, lint and build are green. Seeded e2e is still red until Phase 3.

---

## Phase 3: W3 Seeded-site assertions

**Purpose**: The seeded Playwright assertions follow the fixture data from Phase 1. The behaviours' failing-first tests are Phase 2's component tests; the seeded layer is a second layer kept from stage 1 because it proves the real fixture page, the menu and the cache tags together.

**Expected `pnpm run verify:quick` at the end of this phase**: green (these files are not in `verify:quick`; no source or unit file changes). The seeded specs below are expected green on the 4321 fixture server; before T029 they are red on the h1 and removed lines. If a sibling worktree holds port 4321 and the run fails with connection errors, say so and leave it to CI.

- [X] T029 [layer: e2e] `tests/e2e/pages-seeded.spec.ts`: change **"T11 draws the intro card with the stored name, tagline, bio, photo and two buttons, and no body"** to "T11 draws the intro card with the page title, bio, photo and two buttons, and no body": h1 "Home"; the tagline line goes; the gone-list keeps "Fixture draft button", "Protocol-relative button" and "A third button" (the two old-field labels go).
- [X] T030 [layer: e2e] Same file: change **"T11 a button with a label and no address is left out, and the body shows only when it has text"** to "T11 the body shows only when it has text": h1 "Home with text"; the "A button with no address" line goes.
- [X] T031 [layer: e2e] Same file: change **"T13 a contact page with body text and a note field draws the body as the note, and not the note field"** to "T13 a contact page draws its body as the note"; the `not.toContainText("Fixture note for the layout tests")` line goes. **"T13 draws each note paragraph as one <p>, then the form and the privacy sentence linking /privacy-policy/"** stays unchanged and must pass (it now reads the `contact` body).
- [X] T032 [layer: e2e] `tests/e2e/home.spec.ts`: change **"shows the card with one h1 equal to the name and no Subscribe"** to "shows the card with one h1 equal to the page title and no Subscribe": h1 "Home"; the `p.italic` assertion goes.
- [X] T033 `tests/e2e/fonts.spec.ts`: the comment near line 242 stops naming the tagline; no code change. `no behaviour: n/a (comment)`.
- [X] T034 Run `pages-seeded.spec.ts`, `home.spec.ts`, `contact.spec.ts` and `fonts.spec.ts` on the seeded server under `scripts/run-guarded.sh` with an explicit time limit, and confirm green, including the existing GC2 cache-tag tests (home carries `emdash:menu:home-buttons`; About and a default page do not). Then run `bash scripts/run-guarded.sh 900 pnpm run verify:quick` and confirm green. Do not run the `a11y` project or the full gate (the orchestrator runs it after asking Don).

**Checkpoint**: seeded assertions match the fixtures; `verify:quick` green.

---

## Phase 4: W4 Docs and row E2

**Purpose**: Docs describe stage 3 and give Don's steps once. `no behaviour: n/a (documentation)`; no test task. Doc-wording tests are run to confirm.

**Expected `pnpm run verify:quick` at the end of this phase**: green.

- [X] T035 `docs/writing.md`: replace the section "Moving the old home and contact fields (stage 2, Don only)" with "Removing the old home and contact fields (stage 3, Don only)": steps 2 to 6 of the spec's "The order of steps" and the full commands from the spec's code block (collection `pages`, the seven fields, `dcc-web-content`, `dcc-web-content-preview`, the alias `https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev`), the preview refresh command `content:pull --to preview --reset` for a preview without stage 2, and the note that after a partial run Don reruns with only the fields left (the log in `.cache/operations/` names them). Add one plain sentence: `intro_link_url` and `intro_second_link_url` cannot be emptied because their save rule rejects an empty value; that does not matter, nothing reads them, and `remove-field` deletes their values with the fields. Tell Don not to empty anything by hand first. The wrong step 5 goes with the old section. The home and contact template bullets (line ~213 and the contact bullet) say: the name is the page title, buttons only from the Home buttons menu (none shown when it has no usable link), no tagline; the contact note is the body only (none when it has no text). Keep the "Add a page to a menu" paragraph.
- [X] T036 `docs/content-model.md`: template notes (~lines 119-120): `home` uses the title as the card name, `intro_photo`, `intro_bio` and the `home-buttons` menu only; `contact` draws the body as the note, nothing when it is empty. Add one sentence: until Don's `remove-field` run (link to the `docs/writing.md` section) the seven fields may still show in the admin but are not read. This sentence and the `writing.md` commands are the only places in `docs/` outside row E2 that name the fields.
- [X] T037 `docs/complexity-review.md` row E2: rewrite per FR-015: stage 2 facts (menu with two links, contact body, home title "Don Coleman", tagline dropped, the two address fields cannot be emptied and still hold `/contact/` and `/writing/`); stage 3 done in #<PR> (leave the `#<PR>` placeholder for the orchestrator to fill; fallbacks, tagline line and the seven fields gone from code, seed baseline at 10 `pages` fields, both link patterns gone); the deployed model reaches 10 fields when Don's preview and production `remove-field` runs are done, and his `baseline` run is the check; correct "empties the old fields"; the saving column ends "−7" (17 to 10); link to the `docs/writing.md` section. Leave the E0 inventory line (~215) and `docs/design-source.md` rows 105-106 as history.
- [X] T038 Run `bash scripts/run-guarded.sh 600 bash -c 'pnpm run lint:secrets && pnpm run test:unit'` (covers `docs-named-paths.test.ts` and `description.test.ts`), then `bash scripts/run-guarded.sh 900 pnpm run verify:quick`; both green.
- [X] T039 Check SC-003: `git grep -nE 'intro_name|intro_tagline|intro_link_label|intro_link_url|intro_second_link|contact_note' -- src tests seed emdash-env.d.ts docs`. Hits only in `docs/writing.md`'s stage 3 section, the one `docs/content-model.md` sentence, and `docs/complexity-review.md` (row E2 and the E0 inventory line). Anything else is a defect: fix it (it is in this feature's scope).

**Checkpoint**: docs, tests and records agree; `verify:quick` green.

---

## Phase 5: W5 Don's steps (not agent work) [PREVIEW-CHECK]

**Purpose**: Don's steps on the deployed databases, from `docs/writing.md` and the spec's "The order of steps". No agent does these; they stay unticked and go in the PR body under the preview-check heading. They do not hold back auto-merge. Expected `verify:quick`: not applicable.

- [ ] T040 [PREVIEW-CHECK] (Don, before approving, step 2) Make sure the shared preview database holds stage 2. If not, either make the two stage 2 edits in the preview admin (the `home-buttons` menu and the Contact body; wipes nothing), or refresh from production with `pnpm content:pull --to preview --reset --preview-url https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev`, then the follow-up steps it prints (finish admin setup, new `EMDASH_PREVIEW_TOKEN`, the printed pull); the reset empties the shared preview database for every open preview until the pull finishes. Open `/` and `/contact/` on `https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev`; the two buttons and the contact note must show, drawn by the new code.
- [ ] T041 [PREVIEW-CHECK] (Don, before approving, step 3) Record the preview undo point (`pnpm exec wrangler d1 time-travel info dcc-web-content-preview --env-file /dev/null`), run `node scripts/operations/model-change.ts remove-field --to preview --preview-url <the alias above> pages intro_name intro_tagline intro_link_label intro_link_url intro_second_link_label intro_second_link_url contact_note`, and open `/` and `/contact/` on the preview again; nothing should change.
- [ ] T042 [PREVIEW-CHECK] (Don, after approval and the deploy, step 4) Open `https://www.doncoleman.ca/` and `/contact/`; they look as they do today.
- [ ] T043 [PREVIEW-CHECK] (Don, after the deploy, step 5) Run `bash scripts/operations/backup-content.sh`, then `node scripts/operations/model-change.ts remove-field --to production pages <the seven fields>` (typing `dcc-web-content` at the prompt), then open `/` and `/contact/` again; nothing should change. A partial run is rerun with only the fields left.
- [ ] T044 [PREVIEW-CHECK] (Don, after step 5, step 6) Take a second backup, run `node scripts/operations/model-change.ts baseline ~/Backups/dcc-web/<the UTC stamp the backup printed>`; it should show no change to `seed/seed.json` or `emdash-env.d.ts`. A difference is model drift and goes into a follow-up issue.

---

## Dependencies

- Phase 1 before Phase 2 (the FR-001 reader test is seen to fail only after the seed edit); Phase 2 before Phase 3 (the seeded run needs the new reader and templates); Phase 4 after Phase 3; Phase 5 after the PR opens.
- Inside a phase, test tasks come first and are seen to fail; T022 and T023 touch different files and may run together.

## Implementation strategy

One fresh subagent per phase 1 to 4, each ending on green `verify:quick` and a commit. The orchestrator asks Don before the full gate.
