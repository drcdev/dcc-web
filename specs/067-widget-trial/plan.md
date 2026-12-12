# Implementation Plan: The widget trial

**Branch**: `067-widget-trial` | **Date**: 2026-12-12 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/067-widget-trial/spec.md`

## Summary

E5 part 3 stage 1. One small reader, `src/lib/cms/widget-text.ts`, reads a widget area through EmDash's
`getWidgetAreaWithCacheHint(name)`. It returns the area's purge tag, plus the first content widget's text
filtered down to plain paragraphs with bold, italic and safe links, or nothing. One small component,
`src/lib/cms/WidgetText.astro`, draws that text with EmDash's own `PortableText`. Three places use the reader,
each reading where its page already makes its CMS reads:

- **The footer note** (`footer-note`) is read inside `getSiteNavigation()`, so every shell page carries its tag.
  It is drawn under the copyright line, and with no widget nothing is drawn.
- **The views note** (`views-note`) is read by the post route.
- **The Recent writing intro** (`recent-writing-intro`) is read by the catch-all route for the `home` template.

Each place falls back to the code it has today. With no areas in the database, the HTML is byte-for-byte what it
is today; only the `Cache-Tag` header gains tags. Don creates the areas and widgets in the admin. No command does
it.

## Technical Context

**Language/Version**: TypeScript (strict), Astro (current stable, already installed), Node from `.nvmrc`.

**Primary Dependencies**: EmDash 1.7.0 (`getWidgetAreaWithCacheHint` and `type WidgetArea` from `emdash`;
`PortableText` from `emdash/ui`). Tailwind for the place styles. No new package.

**Storage**: the EmDash content D1 (`_emdash_widget_areas`, `_emdash_widgets`), read only. No migration and no
model change.

**Testing**: Vitest unit and component tests (Astro container), Playwright on the seeded fixture server (4321),
axe and HTML validity on every sitemap address.

**Target Platform**: one Cloudflare Worker on Workers Free.

**Project Type**: web (Astro on Workers with EmDash inside).

**Performance Goals**: the CI performance budget is unchanged. No client JavaScript. A few bytes of CSS for the
arbitrary-variant classes.

**Constraints**: the CSP stays hash-only (no inline style); WCAG 2.2 AA; a failed read takes the route's error
path; the 500 page makes no widget read.

**Scale/Scope**: 3 areas, about 6 source files, about 12 test files.

### What the installed package does (checked in `node_modules/emdash` 1.7.0)

- `getWidgetArea(name)` (`dist/widgets-BNhhfFeu.mjs`) is request-cached and wrapped in EmDash's object cache. On
  a miss it makes **one** D1 query: areas left-joined to their widgets, filtered by name and ordered by
  `sort_order`. It returns `null` when no area has that name. A content widget whose stored `content` JSON does not
  parse comes back with no `content`; it does not throw. `getWidgetAreaWithCacheHint(name)` returns
  `{ data, cacheHint: { tags: ["emdash:widget-area:<name>"] } }`, and the tag is there even when `data` is `null`.
- `Widget` is `{ id, type: "content" | "menu" | "component", title?, content?: PortableTextBlock[], … }` and
  `WidgetArea` is `{ id, name, label, description?, widgets }`.
- `PortableText` (`emdash/ui`, `src/components/PortableText.astro`) draws a `normal` block as `<p>` (with a
  `has-text-align-*` class only when `textAlign` is set), `strong` and `em` through astro-portabletext's defaults,
  and a link through `marks/Link.astro`. That component passes `href` through `sanitizeHref` and adds
  `target="_blank"` when `markDef.blank` is set.
- Seed format: `widgetAreas: [{ name, label, description?, widgets: [{ type: "content", title?, content }] }]`.
  `stripToModel` in `scripts/operations/model-change.ts` keeps areas and empties their widgets.

## Principles touched

- **I. Tests and the Release Gate.** Every code change starts with a failing test, at one primary layer (the Work
  items below name the layer). Each existing assertion that the seeded widgets change is mapped below, never
  dropped. The gate runs in full in CI.
- **III. First-Party Before Custom.** The read is EmDash's `getWidgetAreaWithCacheHint` and the renderer is
  EmDash's `PortableText`, styled by site CSS (as `Now.astro` and `ContactPage.astro` already do with
  `[&_a]:…` classes on a wrapper). Options considered and turned down:
  - **EmDash's `WidgetArea` component.** It draws every widget type and the Title as an `h3`, which the spec rules
    out.
  - **A site block or mark renderer** to keep the `<p data-views-note>` element when a widget exists. The
    principle allows a site renderer only for a CSP or accessibility failure, and the built-in renderer fails
    neither.
  - **A custom link check in place of `sanitizeHref`.** It is not a replacement: `sanitizeHref` keeps `#…` and
    turns a bad address into a live `#` link. FR-009 asks for plain text, so the filter drops the link mark
    first. `sanitizeHref` still runs on the links that are left.

  Astro: the Astro Docs MCP was consulted for route caching. Tags from several `cache.set()` calls accumulate,
  and the existing `cacheWithShell()` already merges them. No new Astro API is used.
- **IV. Architecture.** No new server-side group and no new endpoint. Pages stay rendered on request and served
  from the edge cache, and a cached view reads no database. A save in the admin purges
  `emdash:widget-area:<name>`, and the route lifetime still bounds a missed purge.
- **V. Content in the CMS, Code in Git.** Widget areas are authored content (the principle lists them). A template
  leaves out what it cannot use: unknown blocks, unsafe links, menu and component widgets. A failed read throws to
  the error page. The model baseline (`seed/seed.json`) is not changed (Decision 6).
- **VII. Access and Security.** Content security policy: classes only, no inline style or script. A widget's link
  is drawn only for `https:`, `http:`, `mailto:` or a site path, and never opens a new tab.
- **VIII. Cost Ceiling.** Expected monthly cost: **$0**. The added D1 reads are under "Cost and reads per
  request".
- **IX. Accessible, Fast and Private.** Contrast follows from the colours each place already uses. Links are
  underlined (not told apart by colour alone) and get the global `a:focus-visible` ring. A widget adds no heading
  or landmark. The axe scan of every sitemap address covers the home page, a post and every page's footer with the
  fixture widgets in place.

No principle is broken. No amendment is needed.

## Design and decisions

### Decision 1: one reader, `src/lib/cms/widget-text.ts`

```ts
export const widgetAreas = { footerNote: "footer-note", viewsNote: "views-note", recentWritingIntro: "recent-writing-intro" } as const;
/** Drawable paragraphs: at least one block, already filtered (Decision 2). */
export type WidgetText = readonly WidgetParagraph[];
/** Pure. The first content widget, in the area's order, with drawable text after the filter; else undefined. */
export function widgetTextOf(area: WidgetArea | null | undefined): WidgetText | undefined;
/** The one read. Throws when the read fails. The tag is returned even when the area is missing. */
export async function readWidgetText(name: string): Promise<{ text?: WidgetText; cacheHint: { tags: string[] } }>;
```

**What "empty" means.** Each of these gives `undefined`, and the place draws its code fallback:

- no area with that name (`null`);
- an area with no widgets;
- only menu or component widgets;
- a content widget with no `content`, or `content` that is not an array;
- a content widget whose blocks all drop out, or whose kept text is only whitespace.

**Several widgets.** The first `type: "content"` widget in the admin's order that has drawable text is drawn. The
rest are ignored. A widget's `title` is never drawn.

A failed read throws (FR-007), as `readSiteSettings` does.

### Decision 2: the filter rule (FR-008, FR-009)

- **Blocks kept.** `_type: "block"` with `style` missing or `"normal"`, and no `listItem`. Everything else is
  dropped: `h1` to `h6`, `blockquote`, list items, `image`, `table`, `code`, embeds and unknown types. Each kept
  block is rebuilt as `{ _type: "block", _key, style: "normal", markDefs, children }`. That drops `textAlign` and
  any other key, so the `<p>` carries no class.
- **Children kept.** Only `_type: "span"` with string `text`. Other inline objects are dropped.
- **Marks kept.** `strong` and `em`, and the key of a link `markDef` whose address passes the check below. Any
  other mark (`underline`, `strike-through`, `code`, `superscript`, `subscript`, an unsafe link) is removed, and
  its text stays as plain text.
- **Link check.** Trim the address, then keep it only if it matches `/^(https:\/\/|http:\/\/|mailto:)/i`, or
  `/^\/(?![\/\\])/` (a single `/`, so `//host` and `/\host` are refused).
  - Refused: `javascript:`, `data:`, `#…`, `tel:` and relative addresses.
  - A kept link is rebuilt as `{ _type: "link", _key, href }`. That drops `blank` and `title`, so the link opens
    in the same tab (FR-009).
- **Empty blocks.** A block whose joined span text is only whitespace is dropped.

The unit tests are in `tests/unit/cms/widget-text.test.ts` (W1). No component test restates the filter.

### Decision 3: how each place draws (FR-003, FR-005, FR-006, FR-012)

`src/lib/cms/WidgetText.astro` takes `{ text: WidgetText }` and renders `<PortableText value={text} />` with no
wrapper of its own. It lives in `src/lib/cms/` because only that directory may import EmDash. Each caller wraps
it in the element of its place. Each wrapper's classes repeat that place's current typography, and the link
classes copy the links already in that place.

| Place | With no widget (unchanged) | With a widget |
|---|---|---|
| Views note (`ViewsNote.astro`) | `<p data-views-note class="m-0 mt-4 text-sm italic text-dusk-600 dark:text-dusk-300">` + code text | `<div data-views-note class="mt-4 text-sm italic text-dusk-600 dark:text-dusk-300 [&_p]:m-0 [&_p+p]:mt-2 [&_a]:underline [&_a]:underline-offset-4 hover:[&_a]:text-rust-700 dark:hover:[&_a]:text-rust-400">` + paragraphs |
| Recent writing intro (`RecentWriting.astro`) | today's term-built `<p class="mb-4 mt-0">` and its rules | `<div data-recent-writing-intro class="mb-4 [&_p]:m-0 [&_p+p]:mt-2 [&_a]:underline [&_a]:underline-offset-4 hover:[&_a]:text-rust-700 dark:hover:[&_a]:text-rust-400">` + paragraphs, whatever the terms |
| Footer note (`SiteFooter.astro`) | nothing | after the copyright row: `<div data-footer-note class="mt-2 px-2 text-center text-sm text-mauve-600 sm:text-left dark:text-mauve-400 [&_p]:m-0 [&_p+p]:mt-1 [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-dusk-900 dark:hover:[&_a]:text-white">` + paragraphs |

**Why a wrapper.** The views note with a widget is a `div` holding EmDash's `<p>` elements, not today's single
`<p>`. A `<p>` cannot hold the `<p>` elements EmDash draws, and a site renderer is ruled out (Principle III). The
marker attribute, the place and the look stay the same: italic caption, colour and size. The footer note goes
after the copyright row, inside the same `max-w-screen-lg` container. On small screens it is centred below the
icons; from `sm` it lines up under the copyright line. The copyright line is unchanged.

**How the text reaches each component.** Props, no `Astro.locals`:

- `SiteNavigation.footerNote?: WidgetText` → BaseLayout → `SiteFooter note`.
- Post route `viewsNote` → `PostLayout viewsNote` → `PostFooter viewsNote` → `AuthorCard viewsNote` →
  `ViewsNote text`.
- Catch-all `sections.recentIntro` → `HomePage recentIntro` → `RecentWriting intro`.

Every new prop is optional, so a component test that renders without it draws today's output.

### Decision 4: where each read happens (FR-004 to FR-007, FR-010, FR-011)

- **Footer note.** `getSiteNavigation(options)` gains `footerNote?: boolean` (default `true`). When true it adds
  `readWidgetText("footer-note")` to its `Promise.all`, sets `navigation.footerNote`, and adds
  `emdash:widget-area:footer-note` to its tags. Every route that tags with the shell's tags carries the new tag
  with no route edit: the post, project, writing listings, Wayfinder, catch-all and 404 routes. The 500 page calls
  `getSiteNavigation({ footerNote: false })`, so it makes no widget read at all (FR-010). Its catch path is
  unchanged.
- **Views note.** `src/pages/writing/[slug].astro` adds `readWidgetText("views-note")` to its existing
  `Promise.all`. A failure is handled by the same `answerReadFailure`. Its tag joins the shell tags passed to
  `cacheWithShell`, which already happens only when the response is not a preview (FR-011). A preview draws the
  live widget text and stays untagged.
- **Recent writing intro.** In `src/pages/[...slug].astro`, the `home` branch adds
  `readWidgetText("recent-writing-intro")` to its `Promise.all`, pushes its hint into `hints`, and sets
  `sections.recentIntro`. The `about` and default branches do not read it (FR-006).

The read throws, so a failure takes each route's existing error path (FR-007).

### Decision 5: fixture widgets and the expected values (FR-013)

`seed/fixtures.json` `widgetAreas` holds the three areas, with the names, labels and descriptions from the spec's
operator steps. Each area has one content widget whose text differs from the code text:

- **`views-note`**: an `h2` block, `Left-out heading in the views note` (dropped), then one normal paragraph,
  `Fixture views note: the opinions here belong to the fixture author.` It has no link, so the author card still
  has 3 links.
- **`recent-writing-intro`**: one paragraph made of these spans:
  - `Fixture intro: `
  - **bold** `Drift & Convergence fixtures`
  - `, read `
  - a link to `/writing/drift/`, text `the Drift series`
  - ` or `
  - a link to `javascript:alert(1)`, text `this unsafe link` (drawn as text)
  - `.`

  Then a bullet list item, `Left-out list item` (dropped).
- **`footer-note`**: one paragraph, `Fixture footer note, drawn on ` + *italic* `every page` + `.`. It has no link,
  so the footer link lists and the tab-stop walk are unchanged.

The expected drawn values are literals in `FIXTURE_WIDGETS`, a new export of `tests/helpers/fixture-settings.ts`
(beside `FIXTURE_SITE`). They are never computed from the seed.

### Decision 6: `seed/seed.json` is left unchanged (deviation from FR-014, as the orchestrator allowed)

Adding the three empty areas to `seed/seed.json` is **unnecessary**:

- Nothing applies `seed/seed.json` to a deployed database.
- The fallback is the same whether an area is missing or empty.
- No check compares the baseline with production.
- Once Don has created the areas on production, his next `baseline` run writes them (widgets emptied by
  `stripToModel`) as an ordinary model diff. That is the same as part 1's sections, and it is noted in
  `docs/operations.md`.

Without it, the fixture-seed check that "everything but content equals `seed/seed.json`" has to treat
`widgetAreas` as content, as Principle V does. Its `withoutTerms` mapping sets `widgetAreas: undefined`. That
check now ignores area shells, which before compared `[]` with `[]`. Two other checks cover the ground:

- `seed.test.ts` line 74 still holds that the model seed carries no widgets.
- A new fixture-seed row (W2) holds the fixture's three areas.

The comparison also keeps passing after Don's baseline adds the areas, which a name-and-label comparison would
not if a description differed. FR-014's intent, a baseline that matches production, is met by that later baseline
run.

### Cost and reads per request (Principle VIII)

- **Cached view** (the normal case): 0 reads.
- **Cache miss**:
  - every shell page, including the 404 page: +1 D1 query (`footer-note`);
  - a post: +2 (`footer-note`, `views-note`);
  - the home page: +2 (`footer-note`, `recent-writing-intro`).
- **The 500 page**: +0.

Each query is one indexed join returning at most a few rows. That is far inside the D1 free daily rows and well
under the Workers Free subrequest and CPU figures. Monthly cost: **$0**.

### Deploy safety (User Story 1, SC-001)

With no areas in the database, `readWidgetText` returns no text. The views note, the intro and the footer then
render exactly today's markup: the same elements, classes and text, and no added element. The only difference is
the `Cache-Tag` header:

- every shell page gains `emdash:widget-area:footer-note`;
- a post page also gains `emdash:widget-area:views-note`;
- the home page also gains `emdash:widget-area:recent-writing-intro`.

The output is not byte-for-byte today's in two cases, and both are by design:

- once a widget exists (the wrapper `div` above);
- when a read fails, the page answers the error page, as a failed menu read already does.

## Tests and existing assertions that change

### Existing assertions the change touches (each with its mapping)

| File | Assertion today | Why it changes | Where the coverage lives after |
|---|---|---|---|
| `tests/unit/cms/navigation.test.ts` | `vi.mock("emdash", …)` without `getWidgetAreaWithCacheHint` | `navigation.ts` now imports `widget-text.ts` | Same file: add the export to the mock (returns `{ data: null, cacheHint: { tags: ["emdash:widget-area:footer-note"] } }`) |
| same, lines 100 and 152 | exact sorted tag list `[footer, header, settings, pages]` | gains the footer-note tag | Same assertions, with `"emdash:widget-area:footer-note"` added to the expected list |
| `tests/unit/cms/not-found.test.ts` | `emdash` mock without the export | calls `getSiteNavigation` for real | Add the export to its mock; assertions unchanged |
| `tests/component/cms/home-page-failure.test.ts` | home and about draw with readers stubbed | the home branch now calls `readWidgetText` (not stubbed, so it would fail for the wrong reason) | Mock `src/lib/cms/widget-text.ts` (no text, its tag); add a row where the intro read throws → 500 (FR-007) |
| `tests/e2e/projects-seeded.spec.ts` `idTagsOf` | filters `projects, posts, pages, emdash:settings, emdash:menu:*, astro-*` | a new shell tag would count as an entry id | Add `!tag.startsWith("emdash:widget-area:")` to the filter |
| `tests/e2e/blog-seeded.spec.ts:332` (F11) | `[data-author-card] p:not([data-views-note])` has 2 | the fixture views note is a `div` holding a `p` | `[data-author-card] p:not([data-views-note], [data-views-note] p)` has 2 (the author lines); same intent |
| `tests/e2e/fonts.spec.ts:63` | `[data-views-note]` drawn in Inter-Italic | CDP reads the node's own text, now in a child `p` | Query `[data-views-note] p` (the fixture path); the fallback element's italic class is held by `ViewsNote.test.ts` |
| `tests/e2e/posts-seeded.spec.ts:66` | post footer contains `The views in this post are my own` | the fixture now draws the widget | Expect `FIXTURE_WIDGETS.viewsNote`; the code text is held by `ViewsNote.test.ts` (component, no widget) |
| `tests/e2e/home.spec.ts:243` (US5) | the home intro links "Convergence notes" and "Drift" | the fixture widget replaces the term-built intro | The term-built sentence and its rules stay in `RecentWriting.test.ts` (lines 38, 62, 78, 87, 93; component, no widget). The e2e test is rewritten to assert the widget's link `/writing/drift/` and bold text from `FIXTURE_WIDGETS` |
| `tests/e2e/blog-seeded.spec.ts:509` | the home intro names Convergence with the term's label | same | Term naming stays in `RecentWriting.test.ts` line 62. Wiring of terms into the home route stays proved by "the home page's Recent writing shows markers" (`blog-seeded.spec.ts` line 439). This test is removed (its subject is now the fallback only) |
| `tests/unit/content-model/fixture-seed.test.ts:84` | everything but content and terms equals `seed/seed.json` | the fixture gains areas, the model does not | `widgetAreas: undefined` in `withoutTerms` (Decision 6), plus a new FR-013 row |

Checked and unaffected:

- `chrome-seeded.spec.ts` uses `toContain` for tags; its robots row has no content tag.
- `pages-seeded.spec.ts` GC2 uses `toContain` and `not.toContain`; GC6 allows hyphens.
- `blog-forced-colors.spec.ts` reads the note's own colour (the wrapper carries it) and expects 3 card links
  (the fixture adds none).
- `shell.spec.ts` checks tab stops (the fixture footer note has no link; the intro link is `/writing/…`, which it
  already filters) and the copyright line (`toContainText`).
- Other unit files that mock `emdash` never import `navigation.ts`.
- Component tests that render layouts mock `getSiteNavigation` or pass `navigation` without `footerNote`.

### New tests (written first, seen to fail)

| Behaviour | Layer | File |
|---|---|---|
| Filter rule, empty rules, first-content-widget rule, link check, Title never kept | unit (primary) | `tests/unit/cms/widget-text.test.ts` |
| `readWidgetText` calls `getWidgetAreaWithCacheHint(name)`, returns the tag with or without an area, rethrows | unit | same |
| `getSiteNavigation` returns `footerNote`, adds its tag, makes no widget read with `{ footerNote: false }`, rejects when the widget read fails | unit | `tests/unit/cms/navigation.test.ts` |
| The fixture holds the three areas, each with one content widget whose text differs from code, covering a link, bold or italic and a left-out block | unit | `tests/unit/content-model/fixture-seed.test.ts` |
| `ViewsNote` with text: `div[data-views-note]` with the caption classes, paragraphs and link drawn, no heading; without: today's `p` | component | `tests/component/post/ViewsNote.test.ts` |
| `PostLayout viewsNote` reaches the author card (wiring through PostFooter and AuthorCard) | component | `tests/component/post/PostLayout.test.ts` |
| `RecentWriting` with intro: widget text replaces the sentence, with or without terms; still nothing with no posts | component | `tests/component/sections/RecentWriting.test.ts` |
| `HomePage recentIntro` reaches RecentWriting | component | `tests/component/templates/HomePage.test.ts` |
| `SiteFooter` with note: `data-footer-note` after the copyright line, inside `<footer>`, no heading; without: no element | component | `tests/component/SiteFooter.test.ts` |
| BaseLayout passes `navigation.footerNote` to the footer | component | `tests/component/BaseLayout.test.ts` |
| 500 page calls `getSiteNavigation({ footerNote: false })` and draws no footer note | component | `tests/component/ServerError.test.ts` |
| Post route: a failed views-note read answers 500, not cached; a good read tags `emdash:widget-area:views-note` | component | new `tests/component/cms/post-route-failure.test.ts` (mirrors `home-page-failure.test.ts`; the seeded server cannot make its database fail) |
| On the running site: the post draws `FIXTURE_WIDGETS.viewsNote` and not the left-out heading; the home intro draws the bold text and the `/writing/drift/` link, shows "this unsafe link" as text with no `a`, and leaves out the list item; the footer note shows on a page and on the 404 page; the tags `emdash:widget-area:*` are on the post, the home page and a shell page, and the intro tag is not on `/about/` | e2e, seeded (second layer: only the running site shows a seeded read and its response tags) | new `tests/e2e/widgets-seeded.spec.ts` |

The accessibility, CSP and HTML-validity checks (`a11y.spec.ts`, `html-validity.spec.ts`) already scan the
home page, the fixture posts and every page's footer, with the fixture widgets in place (SC-006). They need no
edit.

## Work items

Each item is sized for one subagent. Order: W1 → W2 → W6 → (W3, W4, W5 in any order) → W7.

### W1: the reader and its renderer

- [ ] Write `tests/unit/cms/widget-text.test.ts` (unit, primary) and see it fail. Then write
  `src/lib/cms/widget-text.ts` (Decisions 1 and 2) and `src/lib/cms/WidgetText.astro`.

### W2: fixture widgets and expected values

- [ ] Add the FR-013 row to `tests/unit/content-model/fixture-seed.test.ts` (unit) and see it fail. Then add
  the three areas to `seed/fixtures.json` (Decision 5; keep the canonical shape, tabs) and set
  `widgetAreas: undefined` in `withoutTerms` (Decision 6). Add `FIXTURE_WIDGETS` to
  `tests/helpers/fixture-settings.ts`.

### W3: the footer note

- [ ] Tests first:
  - navigation unit rows and the mock fix in `navigation.test.ts` and `not-found.test.ts`;
  - `SiteFooter.test.ts`, `BaseLayout.test.ts` and `ServerError.test.ts` rows (component).

  Then make the changes:
  - `src/lib/cms/navigation.ts`: `footerNote` option and field, plus the tag.
  - `src/layouts/BaseLayout.astro`: pass the note through.
  - `src/components/SiteFooter.astro`: the `note` prop and the wrapper.
  - `src/pages/500.astro`: call with `{ footerNote: false }`.
  - `tests/e2e/projects-seeded.spec.ts`: add the `idTagsOf` filter.

### W4: the views note

- [ ] Tests first: `ViewsNote.test.ts` and `PostLayout.test.ts` rows, and the new
  `tests/component/cms/post-route-failure.test.ts`. Then make the changes:
  - `src/pages/writing/[slug].astro`;
  - the `viewsNote` prop through `PostLayout.astro`, `PostFooter.astro` and `AuthorCard.astro`;
  - `ViewsNote.astro`.

  Remap `blog-seeded.spec.ts:332`, `fonts.spec.ts:63` and `posts-seeded.spec.ts:66` as in the table.

### W5: the Recent writing intro

- [ ] Tests first: `RecentWriting.test.ts` and `HomePage.test.ts` rows, and the `home-page-failure.test.ts` mock
  and failure row. Then make the changes:
  - `src/pages/[...slug].astro`, home branch;
  - `src/layouts/templates/HomePage.astro`;
  - `src/components/sections/RecentWriting.astro`.

  Rewrite `home.spec.ts:243` to the widget and remove `blog-seeded.spec.ts:509` (mapping in the table).

### W6: the seeded spec

- [ ] Write `tests/e2e/widgets-seeded.spec.ts` (e2e, seeded) against `FIXTURE_WIDGETS`, after W2 and before W3
  to W5. Run it once: it fails, because the fixture holds the widgets but no code draws them yet. It turns green
  as W3 to W5 land. The orchestrator may leave the full run to the gate if sibling worktrees hold the ports.

### W7: docs

- [ ] `no behaviour: n/a (docs)`. Update:
  - `docs/content-model.md`: a "Widget areas" section with the three areas, what each draws, the filter rule and
    the fallbacks.
  - `docs/writing.md`: a section "Editing the footer note, the views note or the Recent writing intro", with the
    admin steps, what the site leaves out, and that a renamed series needs the intro widget edited too. Add a
    line in "Editing a topic's name and description".
  - `docs/architecture.md`: the three reads and the `emdash:widget-area:*` tags beside `emdash:settings`.
  - `docs/testing.md`: the fixture areas and `FIXTURE_WIDGETS`.
  - `docs/operations.md`: one line, that the first `baseline` after Don creates the areas adds them to
    `seed/seed.json`.
  - The E5 row in `docs/complexity-review.md`: part 3 stage 1 done in this PR. Still open:
    - the fallback-removal stages of part 2 and part 3 (the views note's and the intro's code text);
    - the 500 page's code values, which stay for good;
    - decision 2's "revisit when EmDash lets a site register its own component widget".

## Requirement coverage

| FR | Where |
|---|---|
| FR-001 | Decision 1, W1 |
| FR-002 | Decision 1 (empty, several widgets, Title), W1 |
| FR-003 | Decision 3 (footer row), W3 |
| FR-004 | Decision 4 (shell read), W3 |
| FR-005 | Decisions 3 and 4, W4 |
| FR-006 | Decisions 3 and 4, W5 |
| FR-007 | Decision 4; W3 (navigation rejects), W4 (post-route failure), W5 (home-page failure) |
| FR-008 | Decision 2, W1 |
| FR-009 | Decision 2 (link check, `blank` dropped), W1 |
| FR-010 | Decision 4 (`footerNote: false`), W3 |
| FR-011 | Decision 4 (preview untagged), existing preview specs |
| FR-012 | Principle IX notes, Decision 3 classes, existing axe/CSP/HTML scans |
| FR-013 | Decision 5, W2 |
| FR-014 | Decision 6: deliberately not done; replaced by Don's later baseline run |
| FR-015 | Scope: no command; Don's steps only |
| FR-016 | W7 |

## Don's steps (in the EmDash admin; preview first, then production)

Agents never sign in to the admin. No command or script is involved. Each value below is today's text, so
creating a widget changes nothing a visitor sees. A widget's Title is a label for the admin only and is never
drawn.

**On the preview** (`https://<alias>-dcc-web.drc-dev.workers.dev/_emdash/`, behind Access), after this PR's preview
deploy is up:

1. In the admin sidebar open **Widgets**. Press **Add Widget Area**. In the **Create Widget Area** dialog, fill in
   the fields and press **Create**. Do this three times:
   - **Name** `views-note`, **Label** `Views note`, **Description** `The note under every post, in the author card.`
   - **Name** `recent-writing-intro`, **Label** `Recent writing intro`, **Description**
     `The line under the Recent writing heading on the home page.`
   - **Name** `footer-note`, **Label** `Footer note`, **Description** `A short note in the site footer.`
2. Drag **Content Block** from **Available Widgets** into the **Views note** area. Expand the widget and fill in:
   - **Title**: `Views note`
   - **Content**: `The views in this post are my own and do not represent any employer or client.` (one
     paragraph, plain text, no formatting)

   Press **Save**.
3. Drag **Content Block** from **Available Widgets** into the **Recent writing intro** area. Expand it and fill in
   **Title** `Recent writing intro`. In **Content**, type this as one paragraph:
   `This is Drift & Convergence, in two series: Convergence for leading through complexity and Drift for following curiosity.`
   Then format it:
   - Select the words `Drift & Convergence` (after "This is") and choose **Bold** in the formatting menu.
   - Select the word `Convergence` after "two series: " and choose **Add link**. Enter the address
     `/writing/convergence/`.
   - Select the word `Drift` after "and " and choose **Add link**. Enter the address `/writing/drift/`.
   - Do not tick any "open in new tab" option.

   Press **Save**. If the live home page shows different series names, copy its wording exactly.
4. Leave the **Footer note** area empty. The footer draws no note until it holds a widget. When you have wording,
   drag **Content Block** into it, enter **Title** `Footer note` and **Content** your wording (one short
   paragraph), and press **Save**.

**[PREVIEW-CHECK]** On the preview, after steps 1 to 4:

- A post's author card ends with the italic caption
  `The views in this post are my own and do not represent any employer or client.`
- The home page's Recent writing line reads as it does on production today: "Drift & Convergence" in bold,
  "Convergence" and "Drift" underlined links to the two series pages.
- The footer shows no note under the copyright line.
- Change one word in the Views note widget and press **Save**. The next visit to a post shows the change. Change
  it back and press **Save**.

**On production** (`https://www.doncoleman.ca/_emdash/`), after this PR has merged and deployed: repeat steps 1
to 4 exactly. Then open a post and the home page and check that they read as before.

## Validation scenarios (for the PR body)

1. **No widgets.** Draw a post, the home page and any page. The three places are unchanged: the component tests
   with no prop, and the production site before Don's steps. Only `Cache-Tag` gains
   `emdash:widget-area:footer-note` (every shell page), `…:views-note` (posts) and `…:recent-writing-intro`
   (home).
2. **Seeded widgets.** On the fixture server, the post shows the fixture views note and not the left-out heading.
   The home intro shows the fixture bold text and its `/writing/drift/` link, shows "this unsafe link" as plain
   text, and leaves out the list item. Every page, and the 404 page, shows the fixture footer note.
3. **Purge.** Each page that draws a widget carries `emdash:widget-area:<name>`, so an admin save purges it.
4. **Failure.** A failed widget read answers the error page, with status 500 and no cache. The 500 page makes no
   widget read and draws no footer note.

## Contract notes (for the PR body)

- **New reader.** `readWidgetText(name)` and the pure `widgetTextOf(area)`, in `src/lib/cms/widget-text.ts`. It
  returns filtered paragraphs or `undefined`, plus `{ tags: ["emdash:widget-area:<name>"] }`.
- **`getSiteNavigation(options)`.** It gains `footerNote?: boolean` (default `true`), and its result gains
  `navigation.footerNote?`. Its tag list gains `emdash:widget-area:footer-note`.
- **New optional props.**
  - `SiteFooter note`, `ViewsNote text`;
  - `viewsNote` on `AuthorCard`, `PostFooter` and `PostLayout`;
  - `RecentWriting intro`, `HomePage recentIntro`.
- **Markers.** `data-views-note` is unchanged, on a `div` when a widget is drawn. New: `data-footer-note` and
  `data-recent-writing-intro`, present only with a widget.
- **Model.** No model or `seed/seed.json` change.

## Risks

- **The admin's widget editor may store a different link shape.** For example, a link without `_type: "link"`,
  or an `href` with spaces. The filter would then draw the text unlinked: safe, but not what Don meant. The
  preview check in step 3 catches it before production, and W1's tests use the shape EmDash's converters write.
- **The visible change in step 3.** If Don's typed intro differs from the live text, the home page changes when
  he saves. That is by design, and the preview shows it first.
- **Parallel sibling worktrees.** The full Playwright gate may need CI when siblings hold ports 4321 and 4322.

## Project Structure

```text
specs/067-widget-trial/
├── spec.md
└── plan.md        # this file (research, data model, contracts and quickstart folded in)

src/lib/cms/widget-text.ts            (new)
src/lib/cms/WidgetText.astro          (new)
src/lib/cms/navigation.ts
src/layouts/BaseLayout.astro
src/layouts/PostLayout.astro
src/layouts/templates/HomePage.astro
src/components/SiteFooter.astro
src/components/post/{PostFooter,AuthorCard,ViewsNote}.astro
src/components/sections/RecentWriting.astro
src/pages/{500.astro,[...slug].astro,writing/[slug].astro}
seed/fixtures.json
tests/helpers/fixture-settings.ts
tests/unit/cms/widget-text.test.ts    (new)
tests/component/cms/post-route-failure.test.ts (new)
tests/e2e/widgets-seeded.spec.ts      (new)
```
