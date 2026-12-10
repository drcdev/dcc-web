# Implementation Plan: Page fields to built-ins, stage 1

**Branch**: `059-page-fields-built-ins` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/059-page-fields-built-ins/spec.md` (item E2 of `docs/complexity-review.md`).

## Summary

The home template reads its two buttons from a third EmDash menu, `home-buttons`, and falls back to the four
`intro_*link*` fields when that menu is missing or yields no usable link. The contact template draws the page's own
body in the note area beside the form, and falls back to `contact_note` when the body holds no text. The tagline
and the card name need no new code (the tagline's new place is the bio; `intro_name` already falls back to the
title). No field is removed, no model change is made and no agent touches the admin. This PR is **stage 1** of E2,
as #286 was for E1: once it is live, Don creates the menu and moves the values (stage 2, preview first), and a later
run removes the seven fields (stage 3, Don runs `scripts/operations/model-change.ts remove-field`, preview first).

## Delivery (decided, not a fork)

1. **This PR: stage 1.** FR-001 to FR-018. It must be merged and live before Don's stage 2.
2. **Stop: Don's stage 2, in the admin, preview then production.** Create the menu `home-buttons` (label "Home
   buttons") and add the two buttons; move the contact note into the contact page's body and empty `contact_note`;
   set the home page's title to the name on the card and empty `intro_name`; move the tagline wording into
   `intro_bio` (or drop it) and empty `intro_tagline`; empty the four `intro_*link*` fields. Each step is safe on its
   own because the code reads the new place first.
3. **Later `/change` run: stage 3.** Don runs `remove-field` for `pages` `intro_name intro_tagline intro_link_label
   intro_link_url intro_second_link_label intro_second_link_url contact_note` on the preview database, then the PR
   removes the fallbacks, the tagline line on the card, the old-field unit tests and fixture values, and regenerates
   the baseline and types; Don then runs it on production. Pages go from 17 fields to 10 (8 once E3 removes
   `description` and `share_image`).

## Technical Context

**Language/Version**: TypeScript (strict), Astro current stable, Node from `.nvmrc`

**Primary Dependencies**: `emdash` 1.7.0 (`getMenuWithCacheHint`, `getEmDashCollection`, `emdash/ui`
`PortableText` through `src/lib/cms/EntryBody.astro`), `@astrojs/cloudflare`

**Storage**: D1 content database; EmDash's own menu tables. No new storage.

**Testing**: Vitest (unit, component), Playwright on the seeded 4321 fixture server (`e2e`, `a11y`)

**Target Platform**: one Cloudflare Worker on Workers Free

**Project Type**: web site (Astro on Workers, EmDash inside)

**Performance Goals**: a cached view reads no database (unchanged). An uncached home render adds one menu query,
made in the same `Promise.all` as the header and footer menus and the page list, so no extra round trip.
Performance budget unchanged.

**Constraints**: no model change, no admin access, no new dependency; D1 queries per invocation stay far under 50.

**Scale/Scope**: production has one home page and one contact page; the fixture site has three home pages
(`home`, `fixture-home-text`, `fixture-empty-home`) and four contact pages (`contact`, `contact-form`,
`fixture-contact-plain`, `fixture-empty-contact`).

## Checked against the tree (origin/main 8a8ac26e)

- `src/lib/cms/navigation.ts` `getSiteNavigation()` reads `header` and `footer` with `getMenuWithCacheHint` and the
  published page list in one `Promise.all`, maps `/pages/<slug>` items to the page's `path`, drops unpublished pages,
  keeps custom addresses, flattens children, and throws on a failed read. Its cache hint is the two menu tags and
  `pages`. Callers: `[...slug].astro`, the listings, project and post routes, `404.astro`, `500.astro`,
  `interactive/wayfinder.astro`, `post-listing.ts`.
- EmDash 1.7.0 `getMenuWithCacheHint(name)` returns `{ data: null, cacheHint: { tags: ["emdash:menu:<name>"] } }`
  for a menu that does not exist (`getMenu` returns null; `node_modules/emdash/dist/menus-*.mjs`), so a missing menu
  is not an error. The admin purges `emdash:menu:<name>` on menu **create**, update, delete, item change and reorder
  (`astro/routes/api/menus/index.mjs`, `_name_.mjs`, `_name_/items.mjs`, `_name_/reorder.mjs`). So tagging the home
  page with `emdash:menu:home-buttons` before the menu exists is enough: Don creating it purges the home page.
- `src/lib/cms/pages.ts` `toPageView` builds `intro.links` from the four fields (both halves must hold text) and
  `contactNote` from `contact_note`; `hasBodyText(body)` already says whether a body holds a text block.
- `PageLayout.astro` draws `HomeIntro` with `page.intro` (name falls back to `page.title`, FR-012 already true).
  `HomeIntro.astro` draws `intro.links[0]` as the main action and `[1]` as the secondary one.
- `ContactPage.astro` passes the note paragraphs into `ContactForm`'s `note` slot, which sits in
  `[data-contact-note-body]` under the h2 "Before you write", inside a `not-prose` wrapper; with no slot the form is
  drawn alone. The template never draws `page.content`.
- `LINK_TARGET` in `src/lib/content-model.ts` (`/^(\/(?![/\\])|https:\/\/)/`) is the exact rule the two
  `intro_*link_url` patterns enforce in `seed/seed.json`.
- The fixture seed already holds the contact cases: `/contact/` has a note and no body (fallback), `/contact-form/`
  has both a body with text and a note (the body wins after this change), `/fixture-contact-plain/` and
  `/fixture-empty-contact/` have neither. It holds the tagline cases: `home` has `intro_tagline`,
  `fixture-home-text` has none. No new fixture page is needed.
- `seed/seed.json` lists two menus, `footer` and `header`, by name (EmDash's export order), both empty;
  `tests/unit/content-model/seed.test.ts` pins `["footer", "header"]`, and `tests/scripts/model-change.test.ts`
  seeds `seed/seed.json` into a scratch database and compares EmDash's own export with the committed file byte for
  byte, so the new menu entry must be written exactly as EmDash exports it.
- `tests/e2e/templates.ts` derives `FIXTURE_HOME_BUTTON` and `FIXTURE_HOME_SECOND_BUTTON` from the fixture home
  page's `intro_link_url` fields; `home.spec.ts` and `shell.spec.ts` use them, and `pages-seeded.spec.ts` T11 names
  the old labels.
- `tests/component/cms/home-page-failure.test.ts` mocks `navigation.ts` with only `getSiteNavigation`, so any new
  helper the home template imports must live in its own module.

## Design

### Home buttons (FR-001 to FR-007)

- **Reader.** `getSiteNavigation(options: { homeButtons?: boolean } = {})`. With `homeButtons: true` it also reads
  `getMenuWithCacheHint("home-buttons")` in the same `Promise.all`, resolves its items with the same `linksOf` and
  page map (FR-002), returns them as `navigation.homeButtons`, and adds `emdash:menu:home-buttons` (plus the
  hint's own tags) to the cache hint whether or not the menu exists (FR-006). Without the option nothing changes:
  same three reads, same tags, no `homeButtons` key (FR-007). A failed read throws as today, so the route answers
  the error page; `data: null` is an empty list, not a failure.
  `SiteNavigation` gains `homeButtons?: MenuLink[]` (optional, so every existing caller and fixture compiles).
- **Caller.** `[...slug].astro` calls `getSiteNavigation({ homeButtons: read.page.template === "home" })`. The tag
  reaches the response through the existing `cacheWithShell(..., navigationRead.cacheHint)`. A preview of a home
  page reads the menu too and stays untagged and unstored, as today.
- **Choice.** A new pure module `src/lib/cms/home-buttons.ts` exports
  `chooseHomeButtons(menu: readonly MenuLink[] | undefined, fallback: PageView["intro"]["links"])`: from the menu,
  keep links whose trimmed label is non-empty and whose `href` matches `LINK_TARGET` (FR-003), take the first two
  (FR-004); if none is left, return `fallback` unchanged (FR-005). Returns `{ label, href }[]`.
  Its own module because `home-page-failure.test.ts` mocks `navigation.ts` whole.
- **Drawing.** `HomePage.astro` passes `{ ...page, intro: { ...page.intro, links: chooseHomeButtons(navigation.homeButtons, page.intro.links) } }`
  to `PageLayout`. `HomeIntro.astro` and `PageLayout.astro` are unchanged, so the buttons keep their markup, styles,
  accessible names, 44 px targets and contrast (FR-018).
- **Rejected:** reading the menu in every route (adds a query and a tag to every page for one template; FR-007);
  a separate `getHomeButtons()` with its own page-list read (a second identical `pages` query per uncached home
  render); reading the menu inside `HomeIntro` (a component that reads the CMS after the response is tagged breaks
  the "read before drawing" rule, G7); drawing every menu link (the card's design has two, and the old fields had two);
  validating at save time (EmDash menus have no per-menu validation, so the reader keeps the rule, Principle V).

### Contact note from the body (FR-008 to FR-010)

- `ContactPage.astro`: when `hasBodyText(page.content)` is true, the `note` slot holds
  a wrapper div around `<EntryBody content={page.content} />` and
  `contactNote` is not drawn (FR-008); otherwise today's paragraphs, or no slot when there are none (FR-009). The
  wrapper styles the body with explicit utilities (underlined links, list markers, an h3 size) and not `prose`,
  because `ContactForm` wraps everything in `not-prose` and Typography styles no children of a `.prose` nested inside it. The form, the privacy sentence (default slot),
  `allowTurnstile(Astro.csp)` and `ContactForm.astro` itself are unchanged (FR-010).
- A body with only a picture or other non-text blocks counts as empty (it is what `hasBodyText` already decides for
  the home body), so the note is drawn. FR-008 says "holds text", so this is within the spec; the docs say so.
- Heading order: the note area sits under the h2 "Before you write", so an h2 in the body is still a valid order
  (h1, h2, h2). `docs/writing.md` advises heading 3 or none inside the contact body.
- **Rejected:** drawing the body under the form or in the `ContentCard` default slot (the spec puts it where the
  note is, beside the form); a new `ContactNote` component (the slot and `EntryBody` already do it).

### Tagline and name (FR-011, FR-012)

No code change. The existing `intro_tagline` line and the `intro_name` to `title` fallback stay. No site-settings
read and no purge are added (Don's clarify answer). The fixture cases already exist and are already asserted
(`pages-seeded.spec.ts` T11 and the `fixture-home-text` test; `PageLayout.test.ts` for the name fallback).

### Seed baseline and fixtures (FR-013, FR-015)

- `seed/seed.json`: add `{ "id": "menu:home-buttons", "name": "home-buttons", "label": "Home buttons", "items": [] }`
  after `header`, in the exact form EmDash's `export-seed` writes (the byte-for-byte test in
  `tests/scripts/model-change.test.ts` is the check). This is a baseline edit of a menu (content), not a model
  change: no field, collection or rule changes, and the seed is applied to no live database.
- `seed/fixtures.json`: add the `home-buttons` menu, label "Home buttons", with, in order:
  1. page `pages:work-with-me`, label "Work with me" (usable; follows the page's path `/work-with-me/`);
  2. page `pages:fixture-draft-page`, label "Fixture draft button" (left out: a draft);
  3. custom `//example.org/`, label "Protocol-relative button" (left out by FR-003);
  4. custom `/projects/`, label "See the projects" (usable, second button);
  5. page `pages:technology`, label "A third button" (usable but ignored: only two show).
  Labels and addresses differ from the old fields on `home` ("Read the writing" `/writing/`, "Get in touch"
  `/contact/`), so the seeded test proves the source. If EmDash's seed refuses item 3, drop it and rely on the
  unit test for that rule; note it in the implement summary.
- **One menu per site.** The fixture site holds one `home-buttons` menu, so every fixture home page draws the menu's
  buttons; the "menu missing or unusable, old fields used" case cannot be seeded beside the filled case. Its primary
  layer is the unit test of `chooseHomeButtons` plus the reader's unit test for a missing menu (the cheapest layers
  that observe it, docs/testing.md "Where a test goes"); the old-field rules themselves stay in
  `tests/unit/cms/pages.test.ts`. This is the one place FR-015 is met below the seeded layer; a fixture-only route
  that deletes the menu mid-run was rejected because parallel Playwright workers share the database.

### Docs and the row (FR-016, FR-017)

- `docs/content-model.md`: the Menus table gains `home-buttons` ("the home card's buttons; only the first two usable
  links show; a link must start with one slash or `https://`; read only by the home template"); the seven old fields'
  rows say "read only as the fallback until stage 3" and name the new place; the template notes say `contact` draws
  the body (falling back to `contact_note`); the intro paragraph says three menus.
- `docs/writing.md`: Home and Contact template bullets, "Add a page to a menu" (third menu, no draft, first two
  usable links, address rule), the tagline goes in the bio, the contact body takes heading 3 or none, "two menus"
  becomes three where it means the current menus (the slice 9 history sentence and the restore check stay as written,
  because they describe what was moved and restored then).
- `docs/operations.md` "Pages and menus" cache paragraph: the home page also carries `emdash:menu:home-buttons`.
- Code comments that say "both menus" or "two menus" in `navigation.ts`, `[...slug].astro` and `PageLayout.astro`
  are updated where the file changes; others are left alone (scope).
- `docs/complexity-review.md` row E2, in E1's form: stage 1 done in #<PR>; what it does; the row's corrections
  ("17 to 8" is 17 to 10 for E2's −7, and 8 counted E1's `description` and `share_image`, now folded into E3; the
  row did not say the menu reader must keep the address rule, that the menu needs a cache tag on the home page only,
  or that the tagline line stays as a fallback; "or site settings" was settled as the bio); left to do: stage 2
  (Don, admin, preview first), stage 3 (`remove-field`, Don, preview first; −7 realised then).

## Requirement coverage

| FR | Where |
|---|---|
| FR-001 | `getSiteNavigation({ homeButtons })`, called with `true` only for the home template in `[...slug].astro` |
| FR-002 | the same `linksOf` and page map as header and footer |
| FR-003 | `chooseHomeButtons`, `LINK_TARGET` and a non-empty trimmed label |
| FR-004 | `chooseHomeButtons` takes the first two; `HomePage.astro` replaces `intro.links` |
| FR-005 | `chooseHomeButtons` returns the old-field links when the menu gives none |
| FR-006 | `emdash:menu:home-buttons` in the hint always when requested; a missing menu is `[]`; a failed read throws |
| FR-007 | default call unchanged; seeded tag test on About and a default page |
| FR-008, FR-009 | `ContactPage.astro` with `hasBodyText` |
| FR-010 | `ContactForm.astro` and the CSP hook untouched; seeded CSP and a11y scan of `/contact/` and `/contact-form/` |
| FR-011, FR-012 | no change; existing tests kept |
| FR-013 | `seed/seed.json`, `seed/fixtures.json`, `docs/content-model.md` and the seed tests |
| FR-014 | no field or rule touched; `seed.test.ts` field counts and patterns unchanged |
| FR-015 | fixtures above; missing-menu case at unit layer (see "One menu per site") |
| FR-016 | `docs/content-model.md`, `docs/writing.md` |
| FR-017 | `docs/complexity-review.md` row E2 |
| FR-018 | markup of the buttons unchanged; sitemap a11y scan covers `/`, `/contact/`, `/contact-form/` in both themes |

## Work and tests (test-first; one primary layer each)

1. **Reader** (unit, `tests/unit/cms/navigation.test.ts`, first): default call reads no `home-buttons` and its tags
   are exactly the three of today; with `homeButtons: true` it returns resolved links (page path followed, draft page
   left out, custom kept, children flat), adds `emdash:menu:home-buttons`, returns `[]` with the tag for a missing
   menu (`data: null`), and throws when the `home-buttons` read rejects. Then `src/lib/cms/navigation.ts`.
2. **Choice** (unit, new `tests/unit/cms/home-buttons.test.ts`, first): two usable links in order; empty or blank
   label left out; `//x`, `/\x`, `http://x`, `mailto:x`, `writing/` left out and the next usable link takes the
   place; a third usable link ignored; no menu or no usable link returns the fallback unchanged (including `[]`).
   Then `src/lib/cms/home-buttons.ts`.
3. **Home template** (component, `tests/component/templates/HomePage.test.ts`, first): with
   `navigation.homeButtons` holding links, the card draws them (first main, second secondary) and not the
   `intro.links`; with `homeButtons` absent or `[]`, it draws `intro.links` as today. Then `HomePage.astro` and the
   `[...slug].astro` call.
4. **Contact template** (component, `tests/component/templates/ContactPage.test.ts`, first): a body with text draws
   inside `[data-contact-note-body]` and the note paragraphs do not; a body of empty blocks draws the note; neither
   draws no note section (existing). Then `ContactPage.astro`.
5. **Seeds** (unit, first): `seed.test.ts` expects menus `["footer", "header", "home-buttons"]`, all empty;
   `fixture-seed.test.ts` expects the `home-buttons` items above and the same menu names and labels as the baseline.
   Then the two JSON files; run `tests/scripts/model-change.test.ts` (byte-for-byte export) under the guard.
6. **Seeded site** (e2e, `pages-seeded.spec.ts`, first): T11 on `/` draws "Work with me" to `/work-with-me/` as the
   main action and "See the projects" to `/projects/` as the second, and none of "Read the writing", "Get in touch",
   "Fixture draft button", "Protocol-relative button", "A third button"; the tag test adds
   `emdash:menu:home-buttons` on `/` and checks it is absent on `/about/` and a default page; T13 adds `/contact-form/`
   drawing its body text in `[data-contact-note-body]` and not "Fixture note for the layout tests"; `/contact/` keeps
   its note (fallback). Update `tests/e2e/templates.ts` so `FIXTURE_HOME_BUTTON` and `FIXTURE_HOME_SECOND_BUTTON` come
   from the fixture `home-buttons` menu (the first two usable items, page refs resolved to the page's `path`), which
   keeps `home.spec.ts` (click, layout, contrast) and `shell.spec.ts` meaningful. The `fixture-home-text` "button with
   no address" assertion stays; its rule's primary layer is `pages.test.ts`.
7. **Docs and row**: `no behaviour: n/a (documentation)`.

No assertion is removed. Assertions that named the old button labels on the seeded site are changed to the menu's,
because the seeded site now draws the menu; the old-field behaviour keeps its unit coverage in `pages.test.ts`
(`intro.links` from the four fields) and component coverage in `HomeIntro.test.ts`.

## Principles touched

- **I. Tests and the release gate.** Each behaviour is test-first at one layer: unit for the reader and the choice,
  component for the two templates, seeded e2e for the page, menu and cache tags (docs/testing.md "Where a test
  goes": a page and a menu are proved on the seeded server). The missing-menu case stays at unit, reason given above.
  The full gate needs Don's go-ahead.
- **II. Human review.** No agent signs in to the admin, creates the menu or moves a value; stage 2 is Don's.
- **III. First-party before custom.** The buttons use EmDash's built-in menus (label, address, order, page links
  that follow the path) and its own `getMenuWithCacheHint`; the contact body uses EmDash's `PortableText` through
  the existing `EntryBody`. Astro: named slots as documented (Astro Docs MCP consulted, "Named Slots"); no new Astro
  feature. The one custom piece, `chooseHomeButtons`, exists because EmDash menus check no address on save and the
  card draws two.
- **IV. Architecture.** Still one route, rendered on request and cached at the edge; a cached view reads no
  database; the new menu's tag is on the home page so saving or creating the menu purges it, and the lifetime still
  corrects a missed purge. No new server-side group or endpoint.
- **V. Content in the CMS.** The menu and the body are content Don writes. No model change: the baseline gains an
  empty menu (content, not model), and no field or rule changes. The template leaves out a menu link it cannot use
  and falls back rather than failing; a body is drawn by EmDash's renderers, beside the form, never inside it.
- **VII. Access and security.** The contact page keeps its hash-based CSP and Turnstile sources; the body uses the
  same renderers that pass the CSP on every other page, checked by the seeded CSP scan of `/contact-form/`.
- **VIII. Cost.** Nothing new: $0 a month. One extra D1 query per uncached home render.
- **IX. Accessible, fast and private.** Button markup is unchanged; the contact body keeps a valid heading order
  under the note's h2; the sitemap a11y scan covers `/`, `/contact/` and `/contact-form/` in both themes.

## Project Structure

```text
specs/059-page-fields-built-ins/
├── spec.md
├── plan.md
└── tasks.md              (next phase)

src/lib/cms/navigation.ts            option `homeButtons`, third menu, tag
src/lib/cms/home-buttons.ts          new: chooseHomeButtons
src/pages/[...slug].astro            passes the option for the home template
src/layouts/templates/HomePage.astro replaces intro.links
src/layouts/templates/ContactPage.astro body first, note as fallback
seed/seed.json, seed/fixtures.json   the menu
tests/unit/cms/navigation.test.ts, tests/unit/cms/home-buttons.test.ts (new)
tests/component/templates/HomePage.test.ts, ContactPage.test.ts
tests/unit/content-model/seed.test.ts, fixture-seed.test.ts
tests/e2e/pages-seeded.spec.ts, tests/e2e/templates.ts
docs/content-model.md, docs/writing.md, docs/operations.md, docs/complexity-review.md
```

## Validation scenarios

1. Seeded `/`: buttons "Work with me" (`/work-with-me/`, main) and "See the projects" (`/projects/`, secondary); no old
   labels, no draft, protocol-relative or third link; `Cache-Tag` includes `emdash:menu:home-buttons`.
2. Seeded `/about/` and a default page: no `emdash:menu:home-buttons` tag; header and footer unchanged.
3. Seeded `/contact-form/`: its body text sits in the note area; the old note does not show; the form and privacy
   sentence are there; no CSP violation.
4. Seeded `/contact/`: the old two-paragraph note (fallback). `/fixture-contact-plain/`: form only.
5. Seeded `/` and `/fixture-home-text/`: tagline drawn on the first, not on the second (unchanged).
6. Unit: a missing `home-buttons` menu gives `[]` and the old fields are drawn; a failed read throws.
7. After deploy, with no admin change (SC-001): production and preview `/` and `/contact/` look as before.

## Preview checks (Don, after stage 1 is on the preview)

- [PREVIEW-CHECK] The preview home page and contact page look as before (no menu yet; the old fields drive both).
- Stage 2 checks are Don's own, after he fills the menu and the body on the preview: the home buttons come from the
  menu, and the contact note from the body, with no deploy, within about a minute of saving.

## Risks

- **Baseline drift.** If `model-change.ts baseline` is run from a backup taken before Don creates the menu, the
  export drops `home-buttons` and `seed.test.ts` fails. That is the intended alarm; the fix is to create the menu
  first (stage 2), or keep the line by hand in that PR.
- **Production differs from the baseline** by the one menu until Don creates it; nothing reads the baseline at run
  time, so this has no effect on the site.
- **EmDash seed format** for a custom menu item with `//example.org/` may be refused; fallback noted above.
- **Contact body styling.** `prose` inside the note column could change spacing; the existing contact layout tests
  (spec 052 geometry in `contact.spec.ts`) run on `/contact/`, which keeps the note, and `/contact-form/` is covered
  by the a11y scan. Don sees the body's look only after stage 2.
- **Parallel siblings.** None known on these files; E3 will touch `seed/seed.json` and the pages docs later.
