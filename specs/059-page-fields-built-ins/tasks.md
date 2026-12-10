# Tasks: Page fields to built-ins, stage 1

**Input**: `specs/059-page-fields-built-ins/spec.md` and `plan.md` (item E2 of `docs/complexity-review.md`).

**Scope**: stage 1 only. No admin steps, no model change or `scripts/operations/model-change.ts` run, no field removed, no full `pnpm run verify` (the orchestrator runs the gate after asking Don).

**Tests**: per constitution Principle I and the project tasks template: test tasks come first, are seen to fail, and name one primary layer. Docs tasks carry none. Run targeted tests under `bash scripts/run-guarded.sh <seconds> <cmd...>`, then `pnpm run verify:quick` under the guard at the end of each code phase.

**Format**: `- [ ] T### [P?] [US#] [layer: x] Description with file path`

## Phase 1: Home buttons from the home-buttons menu (US1, FR-001 to FR-007, FR-018)

**Goal**: the home template reads the `home-buttons` menu first and falls back to the four `intro_*link*` fields.

**Independent test**: the unit and component tests below pass; `verify:quick` is green; every other route reads and tags exactly what it did.

- [x] T001 [US1] [layer: unit] Extend `tests/unit/cms/navigation.test.ts`: default call reads no `home-buttons` and its cache tags are exactly today's three; with `{ homeButtons: true }` it returns resolved links (page ref follows the page's path, draft page left out, custom address kept, children flattened), adds `emdash:menu:home-buttons` to the hint, returns `[]` plus the tag for `data: null`, and throws when the `home-buttons` read rejects. Run it and see it fail.
- [x] T002 [P] [US1] [layer: unit] Create `tests/unit/cms/home-buttons.test.ts` for `chooseHomeButtons(menu, fallback)`: two usable links in order; empty or blank label left out; `//x`, `/\x`, `http://x`, `mailto:x`, `writing/` left out and the next usable link takes the place; a third usable link ignored; `undefined` menu, `[]` or no usable link returns the fallback unchanged (including `[]`). See it fail.
- [x] T003 [US1] [layer: component] Extend `tests/component/templates/HomePage.test.ts`: with `navigation.homeButtons` holding links, the card draws them (first main, second secondary) and not `intro.links`; with `homeButtons` absent or `[]` it draws `intro.links` as today. See it fail. Check `tests/component/cms/home-page-failure.test.ts` still mocks only `getSiteNavigation`.
- [x] T004 [US1] Implement the `homeButtons` option in `src/lib/cms/navigation.ts` (`getSiteNavigation(options = {})`; third `getMenuWithCacheHint("home-buttons")` in the same `Promise.all`; same `linksOf` and page map; `SiteNavigation.homeButtons?: MenuLink[]`; tag added whether or not the menu exists; failed read throws). Update the "both menus" comment. T001 passes.
- [x] T005 [P] [US1] Create `src/lib/cms/home-buttons.ts` exporting `chooseHomeButtons` using `LINK_TARGET` from `src/lib/content-model.ts` (own module, not in `navigation.ts`). T002 passes.
- [x] T006 [US1] Wire it: `src/pages/[...slug].astro` calls `getSiteNavigation({ homeButtons: read.page.template === "home" })` (update the comment); `src/layouts/templates/HomePage.astro` passes `{ ...page, intro: { ...page.intro, links: chooseHomeButtons(navigation.homeButtons, page.intro.links) } }` to `PageLayout`. `HomeIntro.astro` and `PageLayout.astro` stay unchanged. T003 passes.
- [x] T007 [US1] Run the targeted files (`tests/unit/cms/navigation.test.ts`, `tests/unit/cms/home-buttons.test.ts`, `tests/component/templates/HomePage.test.ts`, `tests/component/cms/home-page-failure.test.ts`, `tests/unit/cms/pages.test.ts`, `tests/component/templates/HomeIntro.test.ts`) and then `pnpm run verify:quick`, both under the guard.

**Checkpoint**: tree green; home draws the menu when it has usable links, else the old fields.

---

## Phase 2: Contact note from the page body (US2, FR-008 to FR-010)

**Goal**: the contact template draws the page body in the note area, falling back to `contact_note`.

**Independent test**: component tests pass; `verify:quick` is green.

- [ ] T008 [US2] [layer: component] Extend `tests/component/templates/ContactPage.test.ts`: a body with text draws inside `[data-contact-note-body]` and the `contactNote` paragraphs do not; a body of empty or non-text blocks draws the note; neither draws no note section (existing case kept). See it fail.
- [ ] T009 [US2] Implement in `src/layouts/templates/ContactPage.astro`: when `hasBodyText(page.content)` the `note` slot holds `<div class="prose prose-accent dark:prose-invert max-w-none"><EntryBody content={page.content} /></div>` and `contactNote` is not drawn; otherwise today's paragraphs, or no slot. `ContactForm.astro`, the privacy sentence and `allowTurnstile(Astro.csp)` stay untouched. T008 passes.
- [ ] T010 [US2] Run `tests/component/templates/ContactPage.test.ts`, `tests/component/templates/PageLayout.test.ts` and `pnpm run verify:quick`, under the guard.

**Checkpoint**: tree green; contact draws the body first.

---

## Phase 3: Seed baseline, fixtures and the seeded Playwright assertions (US1, US2, US3, FR-011 to FR-015)

**Goal**: the baseline and fixture seeds carry the `home-buttons` menu; the seeded site proves the menu, the body, the cache tags and the unchanged tagline.

**Independent test**: the seed unit tests, `tests/scripts/model-change.test.ts` and the targeted Playwright specs pass.

- [ ] T011 [US1] [layer: unit] Update `tests/unit/content-model/seed.test.ts` to expect menus `["footer", "header", "home-buttons"]`, all empty, and `tests/unit/content-model/fixture-seed.test.ts` to expect the `home-buttons` items (in order: page `pages:work-with-me` "Work with me"; page `pages:fixture-draft-page` "Fixture draft button"; custom `//example.org/` "Protocol-relative button"; custom `/projects/` "See the projects"; page `pages:technology` "A third button") and the same menu names and labels as the baseline. See them fail. Field counts and patterns stay unchanged (FR-014).
- [ ] T012 [US1] [layer: e2e] Update `tests/e2e/pages-seeded.spec.ts` and `tests/e2e/templates.ts`: T11 on `/` draws "Work with me" to `/work-with-me/` as the main action and "See the projects" to `/projects/` as the second, and none of "Read the writing", "Get in touch", "Fixture draft button", "Protocol-relative button", "A third button"; the cache-tag test adds `emdash:menu:home-buttons` on `/` and checks it is absent on `/about/` and a default page; T13 adds `/contact-form/` drawing its body text in `[data-contact-note-body]` and not "Fixture note for the layout tests", while `/contact/` keeps its note (fallback) and `/fixture-contact-plain/` draws the form only; keep the tagline checks (`home` draws it, `fixture-home-text` does not) and the "button with no address" assertion. In `templates.ts` derive `FIXTURE_HOME_BUTTON` and `FIXTURE_HOME_SECOND_BUTTON` from the fixture `home-buttons` menu (first two usable items, page refs resolved to the page's `path`). No assertion is removed; the old-button-label ones change to the menu's, their old-field behaviour stays covered by `tests/unit/cms/pages.test.ts` and `HomeIntro.test.ts`. See the new assertions fail. Reason for e2e: a page, a menu and cache tags are proved on the seeded server (`docs/testing.md`).
- [ ] T013 [US1] Add `{ "id": "menu:home-buttons", "name": "home-buttons", "label": "Home buttons", "items": [] }` after `header` in `seed/seed.json`, in the exact form EmDash's export writes. No field, collection or rule changes.
- [ ] T014 [US1] Add the `home-buttons` menu to `seed/fixtures.json` with the five items listed in T011, in that order. If EmDash's seed refuses the `//example.org/` item, drop it, rely on the `chooseHomeButtons` unit test for that rule, and say so in the summary.
- [ ] T015 [US1] Run `tests/unit/content-model/seed.test.ts`, `tests/unit/content-model/fixture-seed.test.ts` and `tests/scripts/model-change.test.ts` (byte-for-byte export check) under the guard; fix JSON form until green.
- [ ] T016 [US1] Run the Playwright specs that touch the changed paths on the seeded server under the guard: `pages-seeded.spec.ts`, `home.spec.ts`, `shell.spec.ts`, `contact.spec.ts`, plus the `a11y` project for `/`, `/contact/` and `/contact-form/` in both themes and the CSP scan of `/contact-form/` (FR-010, FR-018). Check ports 4321/4322 are free first; if a sibling holds them, report and leave the run to CI. Then `pnpm run verify:quick` under the guard. Do not run the full `verify`.

**Checkpoint**: tree green; fixtures and the seeded site prove stage 1.

---

## Phase 4: Docs and row E2 (FR-016, FR-017)

**Goal**: the docs describe the third menu, the contact body and the fallback state; row E2 records stage 1. No behaviour: n/a (documentation), so no test tasks.

- [ ] T017 [P] Update `docs/content-model.md`: the intro says three menus; the Menus table gains `home-buttons` ("the home card's buttons; only the first two usable links show; a link must start with one slash or `https://`; read only by the home template"); the seven old fields' rows (`intro_name`, `intro_tagline`, `intro_link_label`, `intro_link_url`, `intro_second_link_label`, `intro_second_link_url`, `contact_note`) say "read only as the fallback until stage 3" and name the new place; the template notes say `contact` draws the body, falling back to `contact_note`.
- [ ] T018 [P] Update `docs/writing.md`: Home and Contact template bullets; "Add a page to a menu" (third menu, no draft, first two usable links, address rule); the tagline goes in the bio; the contact body takes heading 3 or none, and a body of only pictures counts as empty; "two menus" becomes three where it means the current menus (the slice 9 history sentence and the restore check stay as written).
- [ ] T019 [P] Update `docs/operations.md` "Pages and menus" cache paragraph: the home page also carries `emdash:menu:home-buttons`.
- [ ] T020 Update `docs/complexity-review.md` row E2 in E1's form: stage 1 done in #<PR number, leave the placeholder the orchestrator fills>; what it does; the corrections (17 to 10 for E2's minus 7, since `description` and `share_image` moved to E3; the menu reader must keep the address rule; the cache tag is on the home page only; the tagline line stays as a fallback; "or site settings" settled as the bio); left to do: stage 2 (Don, admin, preview first) and stage 3 (`remove-field`, Don, preview first; minus 7 realised then).
- [ ] T021 Run `bash scripts/run-guarded.sh 600 bash -c 'pnpm run lint:secrets && pnpm run test:unit'` (the docs tier) and confirm `git status --porcelain` shows only intended files.
- [ ] T022 [PREVIEW-CHECK] Don checks the preview home page and contact page look as before (no menu yet, the old fields drive both). Leave unticked and list in the summary.

---

## Dependencies and order

- Phase 1 before 3 (the fixtures feed the home template); Phase 2 is independent of Phase 1 but runs after it so each phase leaves the tree green; Phase 3 needs 1 and 2; Phase 4 last.
- Within a phase: test tasks first and seen to fail, then implementation.
- Parallel: T002 and T005 (own files); T017 to T019 (different files).

## Implementation strategy

MVP is Phase 1 (US1). US3 (name and tagline) needs no code: its existing assertions are kept in T012. Each phase is one fresh subagent; each ends green on `verify:quick`. The orchestrator runs the full gate after asking Don.
