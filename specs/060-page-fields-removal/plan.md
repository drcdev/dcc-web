# Implementation Plan: Page fields to built-ins, stage 3 (remove the seven old fields)

**Branch**: `060-page-fields-removal` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/060-page-fields-removal/spec.md` (stage 3 of item E2 in
`docs/complexity-review.md`; stage 1 is `specs/059-page-fields-built-ins/`, PR #287).

## Summary

The page reader stops reading `intro_name`, `intro_tagline`, the four `intro_*link*` fields and `contact_note`.
The page view loses `intro.name`, `intro.tagline`, `intro.links` and `contactNote`. The home card's heading is
always the page title, its buttons come only from the `home-buttons` menu (none when the menu gives no usable
link), and it draws no tagline line. The contact page's note is only its body (none when the body has no text).
`seed/seed.json` drops the seven field entries by hand (with the two link patterns), `emdash-env.d.ts` is
regenerated with `model-change.ts types`, `seed/fixtures.json` follows (model and page data), and the tests and
docs follow. No agent touches a deployed database: Don runs `remove-field` on the preview before approving and on
production after the deploy, as the spec's "The order of steps" sets out.

## Technical Context

**Language/Version**: TypeScript (strict), Astro current stable, Node from `.nvmrc`

**Primary Dependencies**: `emdash` (unchanged; its own `schema remove-field` through `scripts/operations/model-change.ts`,
run by Don only), `@astrojs/cloudflare`

**Storage**: D1 content database. Nothing new. The deployed model changes only by Don's `remove-field` runs.

**Testing**: Vitest (unit, component, `tests/scripts/model-change.test.ts` round trip), Playwright on the seeded
4321 fixture server (`e2e`, `a11y`)

**Target Platform**: one Cloudflare Worker on Workers Free

**Project Type**: web site (Astro on Workers, EmDash inside)

**Performance Goals**: unchanged; the home page no longer draws italic text, so it asks for no italic font file
(`fonts.spec.ts` already allows that).

**Constraints**: no admin access, no run of `model-change.ts` other than the local `types` command, no new
dependency, no full local gate without Don's go-ahead.

**Scale/Scope**: about 8 source files, 3 seed and type files, about 16 test files, 3 docs.

## Checked against the tree (origin/main 65de74ee)

- `src/lib/cms/pages.ts` `toPageView` reads the seven fields (lines 93-113); `toLink` and `paragraphs` serve only
  them. `PageView.intro` is `{ photo?, name?, tagline?, bio?, links }`; `contactNote: string[]`.
- `src/layouts/PageLayout.astro` line 28: `name: page.intro.name ?? page.title`. `HomeIntro.astro` takes
  `PageView["intro"]`, draws `intro.name` as the h1, `intro.tagline` as `p.italic`, `intro.links[0..1]`.
- `src/layouts/templates/HomePage.astro` calls `chooseHomeButtons(navigation.homeButtons, page.intro.links)`;
  `src/lib/cms/home-buttons.ts` returns the fallback when the menu gives no usable link.
- `src/layouts/templates/ContactPage.astro` draws the body when `hasBodyText`, else `page.contactNote`.
- Stubs that build a `PageView` with `intro: { links: [] }` and `contactNote: []`: `src/pages/interactive/wayfinder.astro`,
  `tests/component/templates/helpers.ts`, `tests/component/cms/home-page-failure.test.ts`,
  `tests/component/NotFound.test.ts`, `tests/unit/site/sitemap.test.ts`, `tests/component/PageLayout.test.ts`.
- `seed/seed.json` `pages` fields today: `title description path[pattern] template share_image feature_image
  intro_photo intro_name intro_tagline intro_bio intro_link_label intro_link_url[pattern] intro_second_link_label
  intro_second_link_url[pattern] contact_note content content_after`. The two link patterns are `LINK_TARGET`.
- `tests/unit/content-model/description.test.ts` holds the `docs/content-model.md` field tables equal to the seed,
  so the docs table changes in the same work item as the seed. `types.test.ts` pins `emdash-env.d.ts` byte for byte.
- Fixture pages with the seven fields: `home` (title "Home"; name, tagline, four link fields), `fixture-home-text`
  (title "Home with text"; name, a label with no address), `contact` (a two-paragraph note, **no body**),
  `contact-form` (a body with text and a note). `contact` needs a body or `/contact/` loses its note, which
  `pages-seeded.spec.ts` T13 and the `contact.spec.ts` layout tests read.
- `tests/e2e/fonts.spec.ts` checks italic files only conditionally ("only when it draws italic text"); its comment
  names the tagline. `home.spec.ts` asserts `card.locator("p.italic")` visible.
- `docs/design-source.md` rows 105-106 record the tagline's past contrast fix; left as history (out of scope).
  `docs/complexity-review.md` line 215 (the E0 inventory) is history too and stays.

## Design

### Reader and page view (FR-001)

- `PageView.intro` becomes `{ photo?: ImageValue; bio?: string }`; `contactNote` is removed from `PageView`.
  `toPageView` no longer reads the seven keys; `toLink` and `paragraphs` are deleted (no other caller; check with
  grep). TypeScript then flags every stub that still sets `links` or `contactNote`; each is updated to
  `intro: {}` with no `contactNote`.
- **FR-001 test without naming the fields (the clarify note, resolved).** The test does not name the seven fields,
  so SC-003 needs no exception. It is a unit test in `tests/unit/cms/pages.test.ts`, "reads no entry field that
  the baseline's pages collection does not list": it builds an entry whose `data` is a `Proxy` that records every
  string key read, maps it with `toPageView`, and expects every key read to be a slug of the `pages` fields in
  `seed/seed.json` or one of the non-field keys the reader needs (`id`, and whatever `toSeoPanel` reads, for
  example `seo`; the implement subagent lists them literally with a comment). Because nothing but the baseline's
  fields is read, a value in any removed field changes nothing drawn. It is seen to fail after the seed edit (W1)
  and before the reader edit (W2), because the reader still reads seven keys the seed no longer lists. The
  templates' side of FR-001 is guarded at the component layer by feeding the old view properties (`name`,
  `tagline`, `links`, `contactNote`, cast `as never`) and expecting nothing drawn from them; those are page-view
  property names, not field names.
- **Rejected:** stating the test as an SC-003 exception (a test that names the fields must be deleted again once
  nobody remembers them, and only proves the seven, not "any unknown field"); a test that only checks the shape of
  `PageView` (TypeScript already does that, and it says nothing about what the reader reads).

### Home card (FR-002, FR-003, FR-004)

- `home-buttons.ts`: `chooseHomeButtons(menu: readonly MenuLink[] | undefined): HomeButton[]` with no fallback
  argument; no usable link gives `[]`. Same rule otherwise (non-empty trimmed label, `LINK_TARGET`, first two).
- `PageLayout.astro` builds the card: `home ? { ...page.intro, name: page.title, links: chooseHomeButtons(navigation.homeButtons) } : undefined`.
  `HomePage.astro` passes `page` as it is and no longer imports `chooseHomeButtons`. The layout already has
  `navigation`, so no new prop is needed; `home-buttons.ts` is its own module, so `home-page-failure.test.ts`'s mock
  of `navigation.ts` is unaffected.
- `HomeIntro.astro` takes `intro: HomeCard` where `HomeCard = PageView["intro"] & { name: string; links: HomeButton[] }`
  (declared in `HomeIntro.astro`'s Props). The tagline line is deleted. With `links` empty the button group draws
  nothing, as today (existing "draws only the name when nothing else is set" case).
- **Rejected:** keeping a `links: []` property on `PageView.intro` (a field derived from nothing); computing the
  buttons in `HomePage.astro` and passing a new layout prop (one more prop for the same data the layout already has).

### Contact note (FR-005)

- `ContactPage.astro`: one condition, `hasBodyText(page.content)`; when true, the note slot holds the styled
  `EntryBody` as today; otherwise the form alone with the privacy sentence. The `contactNote` branch is deleted.
  `ContactForm.astro`, `allowTurnstile` and the privacy sentence are unchanged.

### Other pages and cache tags (FR-006)

No change to `navigation.ts`, `[...slug].astro` or any other template. Existing seeded GC2 tag tests (home page
carries `emdash:menu:home-buttons`; About and a default page do not) stay unchanged and must pass.

### Seed baseline, types and fixtures (FR-007 to FR-010)

- `seed/seed.json`: delete the seven field objects from `pages` by hand; nothing else changes. EmDash's seed
  fields carry no order numbers, so the round trip in `tests/scripts/model-change.test.ts` stays byte for byte;
  run it under the guard.
- `emdash-env.d.ts`: `source ~/.nvm/nvm.sh && nvm use && node scripts/operations/model-change.ts types` (local, no
  network, no token). `types.test.ts` checks it.
- `seed/fixtures.json`: the same seven field objects go from its `pages` model; the seven keys go from every page's
  `data`. `contact` gets a body of two Portable Text paragraphs, "Fixture note on the contact page." and "A second
  fixture paragraph." (copy the block shape from `contact-form`'s body), so `/contact/` keeps the same note text.
  `home` keeps title "Home", `intro_photo`, `intro_bio` and an empty body; `fixture-home-text` keeps its body and
  bio. The `home-buttons` menu is unchanged. Empty cases stay: `fixture-contact-plain` and `fixture-empty-contact`
  (no body text), `fixture-empty-home` (nothing optional). The menu-has-no-usable-link case cannot be seeded beside
  the filled one (one menu per site, stage 1 "One menu per site"), so its primary layer stays unit plus component.
- Fixture home title: **kept "Home"**, so the seeded h1 is "Home" (the title) and the seeded assertions change from
  "Fixture Name" to "Home"; `fixture-home-text`'s h1 becomes "Home with text". Changing the title to "Fixture Name"
  was rejected: it hides whether the heading is the title or the old field, and the title also feeds the sitemap
  and menus.
- `docs/content-model.md` pages table loses the seven rows in the same item, because `description.test.ts` holds
  the table equal to the seed.

### Docs (FR-013 to FR-016)

- **Don's steps live in `docs/writing.md`** (FR-016's choice): the "Moving the old home and contact fields (stage 2,
  Don only)" section is replaced by "Removing the old home and contact fields (stage 3, Don only)" with steps 2 to 6
  of the spec and the full commands from the spec's code block (real names: `pages`, the seven fields,
  `dcc-web-content`, `dcc-web-content-preview`, the branch alias
  `https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev`), the FR-017 preview refresh command, the "a
  partial run: rerun with only the fields left, the log in `.cache/operations/` names them" note, and one plain
  sentence: `intro_link_url` and `intro_second_link_url` cannot be emptied because their save rule rejects an empty
  value; that does not matter, nothing reads them, and `remove-field` deletes their values with the fields. Do not
  empty anything by hand first (FR-020). The wrong step 5 goes with the old section. The home and contact template
  bullets (line 213 and the contact bullet) say: name is the page title, buttons only from the Home buttons menu
  (none shown when it has no usable link), no tagline; contact note is the body only (none when it has no text).
  The "Add a page to a menu" paragraph stays.
- `docs/content-model.md`: pages table at 10 rows; template notes (line ~119-120): `home` uses the title as the card
  name, `intro_photo`, `intro_bio` and the `home-buttons` menu only; `contact` draws the body as the note, nothing
  when it is empty. One sentence: until Don's `remove-field` run (link to the writing.md section) the seven fields
  may still show in the admin but are not read. That sentence and the writing.md commands are the only places in
  `docs/` outside row E2 that name the fields (SC-003 exception as the spec states).
- `docs/complexity-review.md` row E2: rewrite per FR-015: stage 2 facts (menu with two links, contact body,
  home title "Don Coleman", tagline dropped, the two address fields cannot be emptied and still hold `/contact/`
  and `/writing/`); stage 3 done in #<PR> (fallbacks, tagline line and the seven fields gone from code, seed baseline
  at 10 `pages` fields, both link patterns gone); the deployed model reaches 10 fields when Don's preview and
  production `remove-field` runs are done, and his `baseline` run is the check; correct "empties the old fields";
  the saving column ends "−7" (17 to 10). Link to the writing.md section for the steps.
- `tests/e2e/fonts.spec.ts` comment (line 242) stops naming the tagline; code comments in the files that change
  stop describing fallbacks.

## Requirement coverage

| FR | Where |
|---|---|
| FR-001 | `toPageView` reads only baseline fields (Proxy unit test); `PageView` without `name`, `tagline`, `links`, `contactNote`; component tests feed old view properties and expect nothing drawn |
| FR-002 | `PageLayout.astro` `name: page.title`; `HomePage.test.ts` h1 test; seeded T11 and `home.spec.ts` h1 "Home" |
| FR-003 | `HomeIntro.astro` tagline line deleted; `HomeIntro.test.ts` "renders the bio and no tagline line" |
| FR-004 | `chooseHomeButtons(menu)` returns `[]` with no usable link; `home-buttons.test.ts`; `HomePage.test.ts` no-buttons test; seeded T11 menu buttons |
| FR-005 | `ContactPage.astro` body only; `ContactPage.test.ts`; seeded T13 on `/contact/`, `/contact-form/`, `/fixture-contact-plain/` |
| FR-006 | no change to navigation or other templates; existing GC2 tag tests and the whole seeded suite |
| FR-007 | `seed/seed.json` hand edit; `seed.test.ts` "pages"; `model-change.test.ts` round trip |
| FR-008 | `model-change.ts types`; `types.test.ts` |
| FR-009 | `seed/fixtures.json` model and data; `fixture-seed.test.ts` (model equality, pages cases, no key outside the model) |
| FR-010 | `LINK_TARGET` kept; `seed.test.ts` "DRC_DEV and HTTPS and LINK_TARGET" still asserts the rule; "pages" asserts no `pages` field carries it |
| FR-011 | test-first order in "Work items"; coverage map below |
| FR-012 | `a11y.spec.ts` sitemap scan (both themes, `/`, `/contact/`, `/contact-form/`, the empty fixture pages); `HomeIntro.test.ts` no empty element with no links; one h1 tests |
| FR-013 | `docs/content-model.md` (and `description.test.ts`) |
| FR-014 | `docs/writing.md` stage 3 section and template bullets |
| FR-015 | `docs/complexity-review.md` row E2 |
| FR-016 | Don's steps once, in `docs/writing.md`; content-model.md and row E2 link to it; PR body repeats steps 2-6 |
| FR-017 to FR-020 | Don's steps, documented (W5) and listed as `[PREVIEW-CHECK]` items; no agent task runs them |

## Work items (test-first; one primary layer each)

Order matters: W1 before W2, so the FR-001 reader test is seen to fail.

### W1: Seed baseline, types, fixtures and the field table (unit)

Files: `seed/seed.json`, `seed/fixtures.json`, `emdash-env.d.ts`, `docs/content-model.md` (pages table rows only),
`tests/unit/content-model/seed.test.ts`, `tests/unit/content-model/fixture-seed.test.ts`.
Tests first (fail on the current seed):
- `seed.test.ts` › "field rules" › **"pages"** (changed): `pages` field slugs equal, in order, `title description
  path template share_image feature_image intro_photo intro_bio content content_after`; no `pages` field's
  `validation.pattern` equals `LINK_TARGET.source`; `intro_photo` and `intro_bio` not required; template options
  and content types as today. The two `pattern(... "intro_*link_url")` lines and the seven-name required loop go.
- `fixture-seed.test.ts` › **"holds the home page with every intro field and an empty body, and a second home page
  with a body and partial intro"** becomes "holds the home page with a photo, a bio and an empty body, and a second
  home page with a body": `home` has `intro_photo` and `intro_bio`, empty body; `fixture-home-text` has body text.
- `fixture-seed.test.ts` › **"holds the contact pages: one with a two-paragraph note, one with none"** becomes
  "holds the contact pages: `contact` with a two-paragraph body, `contact-form` with body text, and one with none".
- `fixture-seed.test.ts` new: "sets no page field the fixture model does not list" (every key of every page's
  `data` is a `pages` field slug of the fixture model; name-free).
Then edit the two JSON files, run `types`, update the content-model.md table, and run under the guard:
`seed.test.ts`, `fixture-seed.test.ts`, `types.test.ts`, `description.test.ts`, `tests/scripts/model-change.test.ts`.
- [ ] W1

### W2: Reader, layout, card and templates (unit + component)

Files: `src/lib/cms/pages.ts`, `src/lib/cms/home-buttons.ts`, `src/layouts/PageLayout.astro`,
`src/components/page/HomeIntro.astro`, `src/layouts/templates/HomePage.astro`,
`src/layouts/templates/ContactPage.astro`, `src/pages/interactive/wayfinder.astro`, and the tests and stubs below.
Tests first, each seen to fail:
- `tests/unit/cms/pages.test.ts` new **"reads no entry field that the baseline's pages collection does not list"**
  (Proxy, see Design).
- `pages.test.ts` › **"fills every PageView field from a default-template entry"** (changed): `intro: {}` and
  `expect(view).not.toHaveProperty("contactNote")`.
- `pages.test.ts` › **"carries each filled intro field and leaves an empty one out (lost rule 7)"** (changed): only
  `intro_photo` and `intro_bio`; `full.intro` equals `{ photo, bio }`; sparse (`intro_bio: ""`) gives `intro` `{}`.
- `tests/unit/cms/home-buttons.test.ts`: every call drops the fallback argument; **"returns the fallback unchanged
  when the menu is undefined, empty or has no usable link"** becomes "returns no buttons when the menu is
  undefined, empty or has no usable link" (`[]` each time).
- `tests/component/templates/HomePage.test.ts`: `intro` const is `{ photo, bio }`;
  **"draws the home-buttons menu in the card instead of intro.links when it has usable links"** becomes "draws the
  home-buttons menu in the card" (old-label lines go);
  **"draws intro.links when homeButtons is absent or empty"** becomes "draws no card buttons when homeButtons is
  absent, empty or has no usable link, even if the page view carries old links" (page `intro` with
  `links: [...]` cast `as never`; the card section has no link but GitHub and LinkedIn);
  **"draws the intro name as the one h1, then the two buttons"** becomes "draws the page title as the one h1, even if
  the page view carries an old name" (`intro.name: "Old name"` cast `as never`; h1 is the title).
- `tests/component/templates/ContactPage.test.ts`: **"draws the page body in the note area instead of the contact
  note when the body has text"** becomes "draws the page body in the note area";
  **"falls back to the contact note when the body has no text"** becomes "draws no note when the body has no text,
  even if the page view carries an old note" (`contactNote` cast `as never`; no `data-contact-note`, no note `<p>`);
  "draws one h1", "draws the contact form once" and "owns the privacy sentence…" draw from the body case instead
  of `withNote`.
- `tests/component/HomeIntro.test.ts`: `intro` const loses `tagline`; **"renders the tagline and the bio"** becomes
  "renders the bio and no tagline line, even if one is passed" (draw with `tagline` cast `as never`: the text is
  absent and no `p` carries `italic`); **"draws only the name when nothing else is set: no photo, tagline, bio or
  button"** and **"is photo, name, tagline, bio, GitHub, LinkedIn, main, second call to action"** drop the tagline
  from title and order.
- Stubs (type fixes, no assertion change): `tests/component/templates/helpers.ts`,
  `tests/component/cms/home-page-failure.test.ts`, `tests/component/NotFound.test.ts`,
  `tests/unit/site/sitemap.test.ts`, `tests/component/PageLayout.test.ts` ("replaces the title heading with the card
  and keeps one <h1>" and "lets the panel title replace the home page's site-name title…" use `intro: { photo, bio }`
  and `intro: {}`).
Then the source changes in Design. Run the changed files, then `pnpm run verify:quick`, under the guard.
- [ ] W2

### W3: Seeded-site assertions (e2e)

Files: `tests/e2e/pages-seeded.spec.ts`, `tests/e2e/home.spec.ts`, `tests/e2e/fonts.spec.ts` (comment only).
These follow the fixture data W1 changed; the behaviours' failing-first tests are W2's component tests (the seeded
layer is a second layer kept from stage 1: it proves the real fixture page, the menu and the tags together).
- `pages-seeded.spec.ts` › **"T11 draws the intro card with the stored name, tagline, bio, photo and two buttons,
  and no body"** becomes "T11 draws the intro card with the page title, bio, photo and two buttons, and no body": h1
  "Home"; the tagline line goes; the gone-list keeps "Fixture draft button", "Protocol-relative button", "A third
  button" (the two old-field labels go: no fixture holds them).
- `pages-seeded.spec.ts` › **"T11 a button with a label and no address is left out, and the body shows only when it
  has text"** becomes "T11 the body shows only when it has text": h1 "Home with text"; the "A button with no
  address" line goes.
- `pages-seeded.spec.ts` › **"T13 a contact page with body text and a note field draws the body as the note, and not
  the note field"** becomes "T13 a contact page draws its body as the note"; the
  `not.toContainText("Fixture note for the layout tests")` line goes.
- `pages-seeded.spec.ts` › "T13 draws each note paragraph as one <p>, then the form and the privacy sentence linking
  /privacy-policy/" stays unchanged; it now reads the `contact` body.
- `home.spec.ts` › **"shows the card with one h1 equal to the name and no Subscribe"** becomes "shows the card with
  one h1 equal to the page title and no Subscribe": h1 "Home"; the `p.italic` line goes.
Run `pages-seeded.spec.ts`, `home.spec.ts`, `contact.spec.ts` and `fonts.spec.ts` on the seeded server under the
guard (siblings may hold port 4321; if so, say so and leave it to CI).
- [ ] W3

### W4: Docs and row E2 (`no behaviour: n/a (documentation)`)

Files: `docs/writing.md`, `docs/content-model.md` (template notes and the one "still in the admin" sentence),
`docs/complexity-review.md` row E2, as in Design. Then run the docs tier check
`bash scripts/run-guarded.sh 600 bash -c 'pnpm run lint:secrets && pnpm run test:unit'` (doc-wording tests such as
`docs-named-paths.test.ts` and `description.test.ts`). Check SC-003 with
`git grep -nE 'intro_name|intro_tagline|intro_link_label|intro_link_url|intro_second_link|contact_note' -- src tests seed emdash-env.d.ts docs`:
hits only in `docs/writing.md`'s stage 3 section, the one `docs/content-model.md` sentence, and
`docs/complexity-review.md` (row E2 and the E0 inventory line 215, history).
- [ ] W4

### W5: Don's steps (not agent work) [PREVIEW-CHECK]

Listed in `tasks.md` as unticked `[PREVIEW-CHECK]` items and repeated in the PR body, with the full commands from the
spec: step 2 (preview holds stage 2; `/` shows two buttons, `/contact/` shows the note on
`https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev`; if not, make the two stage 2 edits in the preview admin, or refresh with
`content:pull --to preview --reset --preview-url <alias>` plus the follow-up steps it prints; the reset wipes every open preview's content), step 3 (Time Travel bookmark, preview `remove-field`, look again), step 4 (after merge, look at
production), step 5 (backup, production `remove-field`, look again), step 6 (backup, `baseline`, expect no diff;
a diff is a follow-up issue).
- [ ] W5 [PREVIEW-CHECK]

## Coverage map (removed or changed assertions)

| Removed or changed | Behaviour | Now guarded by |
|---|---|---|
| `pages.test.ts` "keeps an intro link only as a complete label-plus-address pair, 0 to 2, in order (lost rule 7)" (**removed**) | old-field buttons: gone. Remaining rule (label and address required, at most two, in order) | `home-buttons.test.ts` "takes two usable links in order", "leaves out an empty or blank label", "leaves out an address that is not one slash or https…", "ignores a third usable link" |
| `pages.test.ts` "splits contact_note on blank lines into plain-text paragraphs; markup stays text (T13)" (**removed**) | plain-text note: gone. The note is the body | `ContactPage.test.ts` "draws the page body in the note area"; seeded T13 |
| `pages.test.ts` intro name and tagline in "carries each filled intro field…" | gone; photo and bio kept in the same test | same test, two fields |
| `ContactPage.test.ts` "draws each note paragraph as one <p> and shows markup as text" (**removed**) | plain-text escaping of the note: gone; the body is drawn by EmDash's renderer | `ContactPage.test.ts` "draws the page body in the note area"; seeded CSP and T9 rich-body tests |
| `ContactPage.test.ts` "falls back to the contact note…" | fallback gone; empty body draws no note | its replacement and "draws no note paragraph and no empty note when there is no note" |
| `HomePage.test.ts` "draws intro.links when homeButtons is absent or empty" | fallback gone; no buttons | its replacement; `home-buttons.test.ts` "returns no buttons…" |
| `HomePage.test.ts` "draws the intro name as the one h1, then the two buttons" | h1 is the title; button order | its replacement; "draws the home-buttons menu in the card" (order) |
| `home-buttons.test.ts` fallback test | fallback gone | "returns no buttons…" |
| `HomeIntro.test.ts` tagline assertions | tagline gone | "renders the bio and no tagline line, even if one is passed" |
| `seed.test.ts` two pattern lines and seven-name loop | two link fields gone; `LINK_TARGET` rule kept | "pages" (exact 10 slugs, no field carries the pattern); "DRC_DEV and HTTPS and LINK_TARGET" |
| `fixture-seed.test.ts` home and contact cases | old fields gone from fixtures | the two changed tests and "sets no page field the fixture model does not list" |
| `pages-seeded.spec.ts` T11 name, tagline, label-no-address lines; T13 "not the note field" line | h1 is the title; tagline gone; old-field rule gone; body-beats-note gone | T11 h1 "Home"; `HomeIntro.test.ts`; `home-buttons.test.ts`; T13 body tests |
| `home.spec.ts` h1 "Fixture Name" and `p.italic` | h1 is the title; tagline gone | same test with "Home"; `HomeIntro.test.ts` |

## Principles touched

- **I. Tests and the release gate.** Every behaviour change starts with a failing test at its cheapest layer: unit
  for the reader and the button choice, component for the card and the two templates; the seeded e2e assertions
  follow the fixture data (second layer, reason given in W3). Every removed assertion is mapped above. No check is
  weakened; the full gate needs Don's go-ahead and CI is the gate.
- **II. Human review.** No agent signs in to the admin, edits content or runs `remove-field`/`baseline`; Don runs
  every deployed-database step (W5). The PR opens from `drc-agents` with auto-merge armed.
- **III. First-party before custom.** The buttons stay on EmDash's built-in menus and the note on the page body drawn
  by EmDash's renderers; the model change uses EmDash's own `schema remove-field` through the committed script, and
  `types` uses EmDash's own generator. No Astro choice is made (components lose props only), so the Astro Docs MCP
  was not needed.
- **IV. Architecture.** No route, binding, endpoint or migration changes; cache tags unchanged.
- **V. Content in the CMS, code in Git.** The baseline is updated by pull request so the model change shows as a
  diff; Don changes the deployed model, preview first, removals last after the code no longer reads the fields.
  Templates leave out an empty new place (no buttons, no note) and draw the rest.
- **VIII. Cost.** Nothing new: $0 a month.
- **IX. Accessible.** The card keeps one h1 and draws no empty button group; the a11y scan covers `/`, `/contact/`,
  `/contact-form/` and the empty fixture pages in both themes.

## Project Structure

```text
specs/060-page-fields-removal/
├── spec.md
├── plan.md
└── tasks.md              (next phase)

src/lib/cms/pages.ts, src/lib/cms/home-buttons.ts
src/layouts/PageLayout.astro, src/components/page/HomeIntro.astro
src/layouts/templates/HomePage.astro, src/layouts/templates/ContactPage.astro
src/pages/interactive/wayfinder.astro
seed/seed.json, seed/fixtures.json, emdash-env.d.ts
tests/unit/cms/pages.test.ts, tests/unit/cms/home-buttons.test.ts
tests/unit/content-model/seed.test.ts, tests/unit/content-model/fixture-seed.test.ts
tests/unit/site/sitemap.test.ts
tests/component/HomeIntro.test.ts, tests/component/PageLayout.test.ts, tests/component/NotFound.test.ts
tests/component/templates/HomePage.test.ts, ContactPage.test.ts, helpers.ts
tests/component/cms/home-page-failure.test.ts
tests/e2e/pages-seeded.spec.ts, tests/e2e/home.spec.ts, tests/e2e/fonts.spec.ts
docs/writing.md, docs/content-model.md, docs/complexity-review.md
```

## Validation scenarios

1. Seeded `/`: one h1 "Home" (the title), bio and photo, no tagline line, buttons "Work with me" (main) and "See the
   projects"; `Cache-Tag` still has `emdash:menu:home-buttons`.
2. Seeded `/fixture-home-text/`: h1 "Home with text", the body between card and Now.
3. Seeded `/contact/`: the two body paragraphs in `[data-contact-note-body]`, the form, the privacy sentence.
   `/contact-form/`: its body as the note. `/fixture-contact-plain/`: form only, no note.
4. Component: an empty, missing or unusable `home-buttons` menu draws no card buttons; old `name`, `tagline`,
   `links`, `contactNote` on a page view draw nothing.
5. Unit: `toPageView` reads no key outside the baseline's `pages` fields; `seed.json` `pages` has the 10 fields;
   round trip byte for byte; `emdash-env.d.ts` byte for byte.
6. Don, preview (before approving): branch preview `/` shows two buttons, `/contact/` the note; after the preview
   `remove-field`, unchanged.
7. Don, production (after deploy): `/` and `/contact/` as before; after backup and `remove-field`, unchanged; second
   backup and `baseline` show no diff.

## Contract notes

- `PageView`: `intro` is `{ photo?, bio? }`; `contactNote` is gone. The home card's `name` is `page.title` and its
  `links` come from `chooseHomeButtons(navigation.homeButtons)` in `PageLayout.astro`.
- `chooseHomeButtons(menu)`: one argument; `[]` when nothing is usable.
- Model baseline: `pages` has 10 fields; no field carries `LINK_TARGET`; `LINK_TARGET` stays exported for the menu.
- Cache tags, routes and the contact form's markup and CSP are unchanged.

## Decisions (judgment calls)

1. FR-001 test phrased without naming the fields (Proxy over the entry data checked against the seed's `pages`
   slugs); no SC-003 exception for tests.
2. Don's steps documented once, in `docs/writing.md` (replacing the stage 2 section); content-model.md and row E2
   link to it.
3. Fixture home title stays "Home"; seeded h1 assertions change to the title.
4. The card is built in `PageLayout.astro` from `page.title` and the menu; no new prop.
5. `contact` fixture page gets a two-paragraph body with the old note text, so `/contact/` layout tests keep a note.
6. `docs/design-source.md` tagline rows and the E0 inventory line in `docs/complexity-review.md` stay as history.

## Risks

- **Round trip.** If EmDash's export orders or formats fields differently after the hand edit, `model-change.test.ts`
  fails; then regenerate the `pages` block from EmDash's export of a scratch database (as the test does) rather than
  adjusting the test.
- **Production drift.** Don's `baseline` run may show drift unrelated to this change (E0 open item W6); it goes to a
  follow-up issue.
- **Preview database state** is unknown; step 2 catches a preview without stage 2 before anything is removed.
- **Port 4321 shared with sibling worktrees** may make local W3 runs fail with connection errors; CI is then the gate.
- **E3** will touch the same seed block and docs later; no sibling is known on these files now.
