---
description: "Task list for 066 site settings from the CMS"
---

# Tasks: Site settings from the CMS

**Input**: `specs/066-site-settings-from-cms/plan.md` and `spec.md` (E5 part 2, stage 1)

**Tests**: Constitution Principle I. Each code task has a test task written first and seen to fail, naming its one
primary layer. Docs tasks have none. Each phase is sized for one fresh subagent and ends with the suite green.

**Rules for every phase**: Follow `CLAUDE.md` Local toolchain. Run only the targeted checks the phase names, under
`bash scripts/run-guarded.sh <seconds> ...`, then `pnpm run verify:quick` under the guard. Whole-suite Playwright runs
stay with the orchestrator. Agents never sign in to the admin. There is no apply command or script for the settings
values, and no task adds one. Do not edit `seed/seed.json`.

**User stories** (spec.md): US1 Don changes name and links in the admin (P1); US2 nothing changes while values are
missing (P1); US3 default share image from the media library (P2); US4 the 500 page still draws when the read fails (P2).

## Phase 1: Reader, fixture seed and helper (inert; nothing draws the settings yet)

**Purpose**: The settings reader, the navigation change and the fixture values. No page output changes in this phase,
so the seeded e2e suite stays green. Files: `src/lib/cms/site-settings.ts`, `src/lib/cms/navigation.ts`,
`src/lib/cms/media.ts`, `src/lib/cms/share-image.ts`, `seed/fixtures.json`, `tests/e2e/fixture-seed.setup.ts`,
`tests/helpers/fixture-settings.ts`.

**Targeted checks**: `tests/unit/cms/site-settings.test.ts`, `tests/unit/cms/navigation.test.ts`,
`tests/unit/cms/share-image.test.ts`, `tests/unit/content-model/fixture-seed.test.ts`, then `verify:quick`.

### Tests first (seen to fail)

- [x] T001 [P] [US1] [layer: unit] Create `tests/unit/cms/site-settings.test.ts` for `resolveSiteSettings`: per-setting fallback; trimming; empty value falls back; one leading `@` dropped; `https://` value used as given; plain username percent-encoded into `https://github.com/<u>` and `https://www.linkedin.com/in/<u>`; malformed values (spaces, slash, `http://`, `github.com/x`) still give a safe `https://` link on the network's host; other four networks ignored; image kept only with a `/_emdash/api/media/file/` url and both sizes; alt falls back to the resolved name; `undefined` input equals `codeSiteSettings` (FR-002, FR-004, FR-005, FR-006, FR-012)
- [x] T002 [P] [US1] [layer: unit] In the same file, `readSiteSettings` with `emdash` mocked: returns the resolved view and EmDash's `emdash:settings` tag; a rejected read rejects (FR-001, FR-009)
- [x] T003 [P] [US3] [layer: unit] In the same file, `defaultShareImage` with `astro:assets` mocked: CMS image sized through `getImage` with the shared transform and absolute address; otherwise the code pair `site.defaultImage` / `site.defaultImageAlt` (FR-006)
- [x] T004 [P] [US1] [layer: unit] Extend `tests/unit/cms/navigation.test.ts`: the `emdash` mock gains `getSiteSettingsWithCacheHint`; new cases for `navigation.site` set, tag `emdash:settings`, exactly one settings read, rejection on a failed settings read. Changed assertions, same guards: "GM4" compares `{ header, footer }` only (both menus still empty lists, nothing else in them); the two exact tag lists ("returns the cache hint with both menu tags and the pages tag (GC2)" and "a default call reads no home-buttons and tags exactly the three") gain `"emdash:settings"` and stay exact equality (FR-001, FR-008, FR-009, FR-014)
- [x] T005 [P] [US2] [layer: unit] Extend `tests/unit/content-model/fixture-seed.test.ts`: `seed/fixtures.json` holds `settings` whose title, tagline, GitHub and LinkedIn differ from the code values; `seed/seed.json` has no `settings` key (FR-011)
- [x] T006 [P] [US3] [layer: unit] Confirm `tests/unit/cms/share-image.test.ts` cases keep passing unchanged after T009 (run it; add a `shareImageTransform` case: 1200 px wide JPEG, height `round(1200 * h / w)`)

### Implementation

- [x] T007 [US1] Create `src/lib/cms/site-settings.ts`: `SiteSettingsView`, pure `resolveSiteSettings`, `codeSiteSettings`, `readSiteSettings` (built on EmDash `getSiteSettingsWithCacheHint()`), `defaultShareImage(view, origin)` per plan Decisions 3 to 5
- [x] T008 [US1] Edit `src/lib/cms/navigation.ts`: add the settings read to the existing `Promise.all`, return `navigation.site` (`site?: SiteSettingsView` in `SiteNavigation`), add `emdash:settings` to `cacheHint.tags` (plan Decision 1, 2)
- [x] T009 [P] [US3] Add pure `shareImageTransform(source, width, height)` to `src/lib/cms/media.ts` and make `readPanelImage` in `src/lib/cms/share-image.ts` use it, with no behaviour change (plan Decision 5)
- [x] T010 [US2] Add the `settings` key to `seed/fixtures.json` (title `dcc-web fixtures`, tagline `Fixture tagline: the default description of the fixture site.`, social github `@dcc-fixtures`, linkedin `https://www.linkedin.com/in/dcc-fixtures-li/`); edit `tests/e2e/fixture-seed.setup.ts` to post `title` and `tagline` read from that key (same title as today's setup value)
- [x] T011 [US2] Create `tests/helpers/fixture-settings.ts` exporting `FIXTURE_SITE` with `name` and `description` read from the seed and `github` (`https://github.com/dcc-fixtures`) and `linkedin` (`https://www.linkedin.com/in/dcc-fixtures-li/`) as literals

**Checkpoint**: unit tests green; no rendered page changed.

---

## Phase 2: Shell components take values as props (inert; defaults are today's code values)

**Purpose**: Leaf components accept the settings as optional props whose defaults are the code values, so every
existing render is unchanged. Nothing passes the props yet. Files: `src/components/Seo.astro`,
`src/components/SiteHeader.astro`, `src/components/SiteFooter.astro`, `src/components/page/HomeIntro.astro`,
`src/components/sections/ContactForm.astro`.

**Targeted checks**: `tests/component/HomeIntro.test.ts`, `tests/component/sections/ContactForm.test.ts`, and the
existing component test files that render Seo, SiteHeader and SiteFooter (find them with grep; run them unchanged),
then `verify:quick`.

- [x] T012 [P] [US1] [layer: component] Add cases to `tests/component/HomeIntro.test.ts`: a `social` prop draws those links; omitted draws the code links (FR-005, FR-012)
- [x] T013 [P] [US1] [layer: component] Add cases to `tests/component/sections/ContactForm.test.ts`: a `social` prop draws those links; omitted draws the code links (FR-005, FR-012)
- [x] T014 [P] [US1] [layer: component] Add cases for `Seo`, `SiteHeader` and `SiteFooter` props (`siteName`, `defaultDescription`, `social`; fixed link names, icons and order) in their existing component test files, or a new `tests/component/SiteShellProps.test.ts` if none exists (FR-003, FR-004, FR-005, FR-013)
- [x] T015 [P] [US1] Implement the optional props with code defaults: `Seo.astro` (`siteName?`, `defaultDescription?`), `SiteHeader.astro` (`siteName?`), `SiteFooter.astro` (`siteName?`, `social?`), `HomeIntro.astro` (`social?`), `ContactForm.astro` (`social?`) per plan Decision 6; labels, icons and order stay in code

**Checkpoint**: component tests green; HTML of every page unchanged.

---

## Phase 3: Wire the settings into the layouts, the 500 page and the seeded e2e (the switch)

**Purpose**: The site starts reading the settings. The 500 page, the layouts, the moved seeded expectations and the
new seeded checks land together so no phase ends with seeded tests red. Files: `src/layouts/BaseLayout.astro`,
`src/layouts/PageLayout.astro`, `src/layouts/templates/ContactPage.astro`, `src/pages/500.astro`, and the e2e files
below.

**Targeted checks**: `tests/component/BaseLayout.test.ts`, `tests/component/ServerError.test.ts`, then the specific
spec files changed, one at a time under the guard, on the seeded server only if the machine is not busy (otherwise
leave them to the orchestrator): `tests/e2e/shell.spec.ts`, `tests/e2e/seo-seeded.spec.ts`,
`tests/e2e/pages-seeded.spec.ts`, `tests/e2e/chrome-seeded.spec.ts`. Then `verify:quick`. The orchestrator runs the
whole seeded Playwright suite.

### Tests first (seen to fail)

- [ ] T016 [P] [US1] [layer: component] Add cases to `tests/component/BaseLayout.test.ts`: header name, footer name and copyright, document title (home alone, suffix elsewhere), share title, `og:site_name`, meta and `og:description` from the tagline, footer social links with fixed names, from a settings view; no `site` draws today's values (FR-003 to FR-005, FR-012, FR-013)
- [ ] T017 [P] [US3] [layer: component] In the same file: a view with a usable media image gives `og:image` = the sized `/_image` address and `og:image:alt` = the picture's alt; a page that passes its own `image`/`imageAlt` keeps it (FR-006, FR-007)
- [ ] T018 [P] [US4] [layer: component] Add a case to `tests/component/ServerError.test.ts`: the 500 page with a rejected settings read draws "Don Coleman", the `drcdev` links and the code description, and answers 500 (FR-010)
- [ ] T019 [P] [US1] [layer: e2e (seeded 4321; a real EmDash is the only place the real `getSiteSettingsWithCacheHint` shape and the setup call's effect show)] In `tests/e2e/chrome-seeded.spec.ts` add a "site settings" describe: header and footer name, a title suffix, `og:site_name`, the tagline as default description, the two social addresses in the footer, home card and contact page, and `og:image` still `og-default.png` (FR-003 to FR-006, SC-002); add `emdash:settings` to the "menu cache tags (GC2)" loop's list (FR-008, SC-003)
- [ ] T020 [US1] [layer: e2e (seeded 4321)] Move the expected values to `FIXTURE_SITE` from `tests/helpers/fixture-settings.ts`; each assertion keeps its element and comparison, and only the expected value changes:
  - `tests/e2e/shell.spec.ts`: `siteName` (l. 55), name link focus (l. 157), social table (l. 221 to 222), copyright line (l. 261), LinkedIn tab stop (l. 325, 327)
  - `tests/e2e/seo-seeded.spec.ts`: `og:site_name` (l. 72, 111)
  - `tests/e2e/pages-seeded.spec.ts`: meta and `og:description` of the page with no description (l. 84, 86) expect the fixture tagline (FR-004); the `og-default.png` check (l. 88) stays as is
  - `tests/e2e/a11y.spec.ts`: `SUFFIX` (l. 557, 930)
  - `tests/e2e/blog-cards-seeded.spec.ts` (l. 113); `tests/e2e/blog-seeded.spec.ts` (l. 154, 190, 222, 408, 493, 523): title suffixes
  - `tests/e2e/analytics.spec.ts` (l. 114), `tests/e2e/menu.spec.ts` (l. 114), `tests/e2e/theme.spec.ts` (l. 96): header name link
  - Not moved: the contact consent label "I agree that Don Coleman" (`contact.spec.ts`, `a11y.spec.ts` l. 387)
  - After the move, grep `tests/e2e` for `Don Coleman` and `drcdev`; every remaining hit must be the consent label or an issue link. Line numbers are from the plan and may have drifted; find them by the text.

### Implementation

- [ ] T021 [US1] Edit `src/layouts/BaseLayout.astro`: resolve `navigation.site` (or `codeSiteSettings`), pass name, description and social to Seo, SiteHeader and SiteFooter; when the page passed no `image`, use `defaultShareImage` and pass `image` and `imageAlt` as a pair (plan Decisions 5, 6)
- [ ] T022 [P] [US1] Edit `src/layouts/PageLayout.astro` to pass `navigation.site?.social` to `HomeIntro`, and `src/layouts/templates/ContactPage.astro` to pass it to `ContactForm`
- [ ] T023 [US4] Edit `src/pages/500.astro`: the catch sets `{ header: [], footer: [], site: codeSiteSettings }`; comment that stage 2 must keep `codeSiteSettings` and this catch (plan Decision 7)

**Checkpoint**: component and targeted seeded specs green; every moved assertion passes against the fixture values.

---

## Phase 4: Docs (no behaviour: n/a, docs; no test tasks)

**Purpose**: Document the settings. Files: `docs/content-model.md`, `docs/writing.md`, `docs/architecture.md`,
`docs/complexity-review.md`. **Targeted checks**: `pnpm run lint:secrets` and `pnpm run test:unit` under the guard.

- [ ] T024 [P] Add a "Site settings" section to `docs/content-model.md` (the four settings read, admin screen and field for each, per-setting code fallback, the username rule, the image rule with stored size and alt copied when picked, the `emdash:settings` purge); "What stays in code" names the 500 page fallback, Open Graph locale, contact email and consent wording
- [ ] T025 [P] Add "Changing the site name, tagline, social links or share image" to `docs/writing.md` (screens, field labels, usernames with a full `https://` address also working and a leading `@` dropped, upload the picture with alt text before picking it, a save shows on the next visit)
- [ ] T026 [P] Edit `docs/architecture.md` Pages paragraph: every shell page carries `emdash:settings` with the menu tags; the 500 page draws code values when the read fails
- [ ] T027 [P] Edit the E5 row of `docs/complexity-review.md`: part 2 stage 1 done in this pull request (spec 066); open: stage 2 (remove the code fallbacks except the 500 page's, and `copyrightName`) and part 3, the widget trial

---

## Phase 5: Don-run checks (stay unticked; agents never sign in to the admin)

**Purpose**: Don's steps from the plan's Operator steps. No command or script applies the values.

- [ ] T028 [PREVIEW-CHECK] Before approving the PR, on the production admin (Settings, General, Site Identity): check **Site Title** reads `Don Coleman` and **Tagline** reads the wording wanted as the default description (today's code value is `Writing, projects and consulting from Don Coleman.`); correct and **Save Settings** if wrong (plan Operator step 0)
- [ ] T029 [PREVIEW-CHECK] In the preview admin, then the production admin, enter the values by hand: Settings, General: Site Title `Don Coleman`, Tagline as confirmed, Save; Settings, Social Links: GitHub `drcdev`, LinkedIn `drcdev`, others empty, Save; Media: upload `public/og-default.png`, set Alt text `Don Coleman`, save; Settings, SEO: Default Social Image, Select Image, pick it, Title Separator empty, Save (plan Operator steps 1 to 4)
- [ ] T030 [PREVIEW-CHECK] On the preview after T029: header and footer read "Don Coleman"; the footer, home card and contact page link to `https://github.com/drcdev` and `https://www.linkedin.com/in/drcdev`; the contact page's `og:image` (view source) is a `/_image?...` address of the uploaded picture and `og:image:alt` is `Don Coleman`

---

## Dependencies

Phase 1 then 2 then 3 (3 needs 1's reader and fixture values and 2's props), then 4. Phase 5 is Don's, after the PR is open. Within a phase, tests (marked `[P]`) come before implementation. Coverage: US1 T001, T004, T012 to T016, T019, T020; US2 T005, T010, T011; US3 T003, T006, T017; US4 T018, T023.
