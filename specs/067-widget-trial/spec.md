# Feature Specification: The widget trial

**Feature Branch**: `067-widget-trial`

**Created**: 2026-12-12

**Status**: Draft

**Input**: User description: "E5 part 3 stage 1, the widget trial: three rich-text widgets read from the CMS with code
fallbacks." Source: the E5 row of `docs/complexity-review.md` ("Then the small widget trial from decision 2, read in
`src/lib/cms` so the page is tagged for purge") and its Decisions table, row 2: "A small trial. Three rich-text
widgets: a footer note, the views note under posts and the Recent writing intro. Now stays a collection. Revisit when
EmDash lets a site register its own component widget."

## Scope

This is part 3 of 3 of item E5 in the simplification plan (`docs/complexity-review.md`), and stage 1 of that part.
Part 1 (starter sections) merged as PR #296 and part 2 stage 1 (site settings from the CMS) as PR #301.

- **In scope (stage 1)**: exactly the three rich-text widgets of decision 2. The site reads each from its own EmDash
  widget area first and falls back to today's text in code, so nothing a visitor sees changes on deploy and nothing
  depends on when Don creates the widgets. Pages that draw a widget are tagged so a saved widget change purges them.
  The fixture content seeds the three areas so the reads are tested. The docs and the E5 row say what was done and
  what is left.
- **Out of scope**:
  - Stage 2: removing the code fallbacks once Don has created the widgets. A later pull request.
  - Anything else as a widget. Now stays a collection. No menu widget, no component widget, no other text.
  - Any apply command, script or seed-apply step that writes widget areas or widgets into the preview or production
    content database. Don creates them in the admin himself (Operator steps below). A command for part 1's sections
    was built and removed as too much machinery; the same holds here.
  - EmDash's built-in `WidgetArea` renderer (it draws every widget type and a fixed `h3` title, and the review found
    it fits this site less well; see Assumptions).
  - Any change to the content model's collections or fields, and any constitution change (none is needed, see
    "What the tree shows today").
  - The fallback-removal stage of part 2 (still open from PR #301).

## Clarifications

### Session 2026-12-12

- Q: Which footer text is the "footer note": a new note line, or the copyright line itself? → A: A new short note
  line below the copyright line. With no widget it draws nothing; the copyright line stays in code with its live year
  and the settings' site name; Don creates the `footer-note` area empty until he has wording.
- Q: The Recent writing intro is built today from the series Category terms; a widget holds fixed text. Should the
  widget replace the intro? → A: Yes. Once the widget exists its fixed text shows and no longer follows the series
  terms; Don edits the widget when a series is renamed or removed; the later stage removes the automatic sentence from
  code.
- 2026-12-12: FR-014 is superseded by plan Decision 6. The three areas are not added to `seed/seed.json`, because
  nothing applies the seed to a live database and a missing area falls back exactly as an empty one does; Don's first
  `baseline` run after he creates the areas brings them in.
- 2026-12-12: Plan Decision 3's renderer choice (EmDash's `PortableText`) is superseded. EmDash's `PortableText`
  brings a bare `fs` import (postcss, through its sanitizer) into every page's server chunk and trips the
  production-build guard, which allows it only in the post body renderer. `WidgetText.astro` draws the
  already-filtered paragraphs itself with plain markup (`<p>`, `<strong>`, `<em>`, `<a href>`), and `widgetTextOf`
  now also refuses an address holding any control character or whitespace.

## What the tree shows today

Checked against `origin/main` at `04187436` on 2026-12-12, with EmDash 1.7.0 and `@emdash-cms/admin` 1.7.0 installed.

- **The footer note.** The site footer (`src/components/SiteFooter.astro`) holds no note today. Its text is the site
  name linked home, the footer menu links, one line `© {year} {site name}. All rights reserved.` (line 51; the year is
  the request year and the name comes from the site settings since PR #301), the theme switch and two social icon
  links. "The footer note" of decision 2 is a new short note line that does not exist yet, below the copyright line
  (FR-003).
- **The views note under posts.** `src/components/post/ViewsNote.astro` draws `blog.viewsNote` from
  `src/config/blog.ts` (line 27) as one italic caption paragraph marked `data-views-note`, inside the author card at the
  end of every post (`AuthorCard.astro`, drawn by `PostFooter.astro` in `PostLayout.astro`). Exact text, plain, no
  links or markup: `The views in this post are my own and do not represent any employer or client.`
- **The Recent writing intro.** `src/components/sections/RecentWriting.astro` (lines 36 to 46), on the home page under
  the "Recent writing" heading, draws one paragraph built in code from the series Category terms. With both terms
  present it reads: `This is **Drift & Convergence**, in two series: [Convergence](/writing/convergence/) for leading
  through complexity and [Drift](/writing/drift/) for following curiosity.` It is marked up: "Drift & Convergence" is
  bold, and each series name is a link to its series page, its wording taken from the Category term's name. A series
  with no term is left out with its clause ("in one series"), and with neither term the paragraph is not drawn. The
  section itself is drawn only when there is at least one visible post.
- **EmDash widgets (1.7.0).** A widget area is a named row in the content database holding ordered widgets of three
  types: content (Portable Text), menu and component. Areas are not registered in code: the admin's **Widgets** screen
  has an **Add Widget Area** button (dialog fields **Name**, lowercase letters, numbers and hyphens; **Label**;
  **Description**), and a widget is added by dragging **Content Block** ("Rich text content") from **Available
  Widgets** into the area, then expanding it to edit **Title** and **Content** (a minimal rich-text editor: selecting
  text shows a formatting menu with **Add link**, **Bold**, **Italic** and more) and pressing **Save**. EmDash's docs
  (docs.emdashcms.com, Widgets guide) describe the same steps. No command is needed.
- **Read API.** `getWidgetArea(name)` returns the area with its widgets in order, or `null` when no area has that name;
  it is cached per request and in EmDash's object cache. `getWidgetAreaWithCacheHint(name)` returns
  `{ data, cacheHint: { tags: ["emdash:widget-area:<name>"] } }`, the same shape as the menu and settings readers
  `src/lib/cms` already uses. A content widget's `content` is its Portable Text array; its `title` is optional.
- **Purge.** Every admin write to an area or its widgets (create area, add, edit, delete and reorder a widget) clears
  EmDash's widget object cache and invalidates the route cache tag `emdash:widget-area:<name>`. A widget has no draft,
  preview or revision history: a save is live at once.
- **How the earlier reads are joined.** `getSiteNavigation()` (`src/lib/cms/navigation.ts`) is the shell read: one
  call per request reads the header and footer menus, the published pages' paths and the site settings
  (`readSiteSettings()` in `src/lib/cms/site-settings.ts`), and returns every tag the shell needs; every public route
  calls it before drawing and passes its tags to `cacheWithShell()`. A failed read throws and the route answers its
  error page (`answerReadFailure`). The post route (`src/pages/writing/[slug].astro`) and the page route
  (`src/pages/[...slug].astro`, which reads the home sections' data up front when the template is `home`) make their
  page-specific reads in the same `try` before anything is drawn. The 500 page (`src/pages/500.astro`) calls
  `getSiteNavigation()` in a `try` and draws `codeSiteSettings` and empty menus when it fails.
- **Rich text.** `src/lib/cms/EntryBody.astro` draws a body with EmDash's `PortableText` (`emdash/ui`) and the site's
  own table renderer. Nothing filters blocks today.
- **Fixture seed.** `seed/fixtures.json` and `seed/seed.json` both hold `"widgetAreas": []`. EmDash's seed format holds
  `widgetAreas: [{ name, label, description?, widgets: [{ type: "content", title?, content: [Portable Text] }] }]`,
  applied on a fresh database only. The `baseline` routine (`scripts/operations/model-change.ts`) keeps areas and
  empties their widgets, so once Don creates the areas on production a baseline run lists them in `seed/seed.json`.
  `tests/helpers/fixture-settings.ts` holds part 2's expected fixture values as literals.
- **Constitution 6.1.0** already allows this: Principle V lists "widget areas" among the authored content that lives
  in EmDash. No amendment is needed.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Nothing changes on deploy (Priority: P1)

The code ships before Don has created any widget. Every page looks and reads exactly as it does today: the post views
note, the Recent writing intro and the footer are unchanged.

**Why this priority**: The staged approach depends on it. Deploying must be safe whatever is in the admin.

**Independent Test**: Draw a post page, the home page and any page against a content database with no widget areas,
and compare the three places with today's output.

**Acceptance Scenarios**:

1. **Given** no `views-note` area exists, **When** a visitor opens a post, **Then** the author card ends with the
   caption `The views in this post are my own and do not represent any employer or client.`
2. **Given** no `recent-writing-intro` area exists and both series terms exist, **When** a visitor opens the home page,
   **Then** the intro under "Recent writing" is today's sentence with "Drift & Convergence" in bold and links to
   `/writing/convergence/` and `/writing/drift/`, and it follows today's rules when a series term is missing.
3. **Given** no `footer-note` area exists, **When** a visitor opens any page, **Then** the footer is today's footer.

---

### User Story 2 - Don edits the three texts in the admin (Priority: P1)

Don opens the admin's Widgets screen, edits the content widget in one of the three areas and saves. The next visit to
an affected page shows his new text, with its bold, italic and links, without a deploy.

**Why this priority**: It is the point of the trial: short site text that Don can change himself.

**Independent Test**: With seeded widget text that differs from the code text, the post page, the home page and the
footer each draw the seeded text, and each page carries the area's purge tag.

**Acceptance Scenarios**:

1. **Given** the `views-note` area holds a content widget with text, **When** a visitor opens any post, **Then** the
   author card's caption is that text, in the caption's style, and still marked as the views note.
2. **Given** the `recent-writing-intro` area holds a content widget with a link and bold text, **When** a visitor opens
   the home page and there is at least one visible post, **Then** that text replaces the code intro, with the link and
   bold drawn, whether or not the series terms exist.
3. **Given** the `footer-note` area holds a content widget with text, **When** a visitor opens any public page drawn
   with the site footer (except the 500 page), **Then** the footer shows that note.
4. **Given** a page was cached with a widget's text, **When** Don saves a change to a widget in that area, **Then**
   the cached page is purged (it carries the tag `emdash:widget-area:<area name>`) and the next visit draws the new
   text.

---

### User Story 3 - A widget cannot break the layout (Priority: P2)

The admin's editor allows headings, lists, images, tables and other blocks. The three places are a caption, an intro
line and a footer note, so the site draws only what fits there and leaves out the rest, and the page still renders.

**Why this priority**: Content is live on save with no check before it is live (Principle V); a template must not fail
or break its layout on content it cannot use.

**Independent Test**: A seeded widget holding a paragraph with a link and emphasis plus a heading, a list and an image
draws only the paragraph, with its link and emphasis.

**Acceptance Scenarios**:

1. **Given** a widget holds a heading and a paragraph, **When** the page is drawn, **Then** only the paragraph appears.
2. **Given** a widget holds only blocks the site leaves out (for example one image), **When** the page is drawn,
   **Then** the place draws the code fallback, as if the area were empty.
3. **Given** a widget's link points at a `javascript:` address, **When** the page is drawn, **Then** the link text
   appears as plain text and no link is drawn.

---

### User Story 4 - The error page does not depend on the widgets (Priority: P2)

When the content database cannot be read, the 500 page still draws, with the footer's code values (decision 3).

**Why this priority**: The 500 page keeps code values for good; adding the footer note must not add a CMS dependency
there.

**Independent Test**: Draw the 500 page with every CMS read failing, and with a seeded footer note present.

**Acceptance Scenarios**:

1. **Given** the CMS read fails, **When** the 500 page is drawn, **Then** it draws, with the code footer.
2. **Given** a footer note widget exists, **When** the 500 page is drawn, **Then** its footer draws no footer note
   (the code value), not the widget.

### Edge Cases

- **Missing area** (`getWidgetArea` returns nothing): the code fallback is drawn.
- **Empty area, or a content widget with no content**: the code fallback is drawn.
- **Text that is only spaces**, or only blocks the site leaves out: treated as empty; the code fallback is drawn.
- **Several widgets in one area**: the first content widget in the admin's order that has drawable text is drawn;
  the others, and any menu or component widget, are ignored.
- **A widget's Title**: never drawn on a public page (Don may use it as a label in the admin).
- **A failed read** of a widget area: it throws, and the route answers its existing error page, as the menu and
  settings reads do; it never draws a page with the fallback in place of a failed read.
- **The Recent writing section with no visible posts**: the section, intro included, is still not drawn.
- **Draft previews** of posts and pages: they draw the live widget text (widgets have no drafts). A preview is never
  cached or tagged, as today.
- **Several paragraphs** in one widget: each is drawn in the style of the place (caption, intro or note).
- **The 404 page**: drawn with the shell like any page, so it shows the footer note when one exists.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The site MUST read three widget areas by these names: `footer-note`, `views-note` and
  `recent-writing-intro`, each through EmDash's first-party widget reader with its cache hint, in `src/lib/cms` (the
  one place that may import EmDash).
- **FR-002**: For each area, the site MUST draw the first content widget, in the area's order, that has drawable text
  after the rule in FR-008, and MUST draw the code fallback when the area is missing, empty, or holds no such widget.
  Menu and component widgets and a widget's Title MUST NOT be drawn.
- **FR-003**: The footer note MUST be drawn in the site footer of every public page drawn with the shell, except the
  500 page. It is a new short note line in the footer, below the copyright line. Its code fallback is no note: with
  no drawable widget nothing is drawn (no empty element), so the footer is today's footer. The copyright line
  `© {year} {site name}. All rights reserved.` stays in code, with the request year and the settings' site name, and
  is not a widget.
- **FR-004**: The footer note's read MUST be part of the shell's one read per request (the read that returns the menus
  and the site settings), and its tag `emdash:widget-area:footer-note` MUST be on every page that read tags.
- **FR-005**: The views note MUST be drawn in the author card at the end of every post, in today's place and caption
  style, still marked as the views note (`data-views-note`), with today's text as the code fallback. Its area MUST be
  read by the post route with the post's other reads, before anything is drawn, and every cached post page MUST carry
  the tag `emdash:widget-area:views-note`.
- **FR-006**: The Recent writing intro MUST be drawn under the "Recent writing" heading on the home page in today's
  place and paragraph style. With a widget, its fixed text replaces the code intro whatever the series terms are, and
  no longer follows a renamed or removed series term (Don edits the widget then); without one, today's code intro and
  its rules stay as they are. Its area MUST be read by the page route with the home
  template's other section reads, before anything is drawn, and the cached home page MUST carry the tag
  `emdash:widget-area:recent-writing-intro`. Other page templates MUST NOT read it.
- **FR-007**: A failed read of any of the three areas MUST take the route's existing error path (the site's error
  page), never a page drawn with the fallback in its place.
- **FR-008**: A widget's rich text MUST be drawn through the site's existing Portable Text renderer with this bound:
  paragraph blocks only (normal style, not list items); within them, bold, italic and links are kept; any other inline
  formatting (underline, strikethrough, inline code) is drawn as plain text; headings, lists, quotes, images, tables,
  code blocks, embeds and any other block are left out, and the rest is drawn.
- **FR-009**: A link in a widget MUST be drawn only when its address starts with `https://`, `http://`, `mailto:` or a
  single `/` (a path on the site); any other address is drawn as its plain text. Links open in the same tab and look
  like the other links in that place.
- **FR-010**: The 500 page MUST NOT draw a widget and MUST NOT depend on a widget read: its footer draws the code
  footer note value (no note), whether or not the shell read succeeds.
- **FR-011**: A draft preview response MUST stay untagged and uncached, as today, and MAY draw the live widget text.
- **FR-012**: Every public page that draws a widget MUST meet WCAG 2.2 AA (Principle IX): the drawn text keeps the
  place's contrast in light and dark themes, links are distinguishable from the surrounding text without colour alone
  and have a visible focus indicator, the text reflows at 320 px wide without horizontal scrolling, and no heading or
  landmark is added by a widget. The pages' content security policy MUST be unchanged (no inline style or script).
- **FR-013**: The fixture seed MUST hold the three areas, each with one content widget whose text differs from the code
  text, so a seeded test can tell a CMS value from the fallback. Among them the fixture MUST cover a link, bold or
  italic text, and at least one block the rule in FR-008 leaves out. The expected drawn values MUST be literals in a
  test helper, as `tests/helpers/fixture-settings.ts` does for part 2.
- **FR-014**: `seed/seed.json` MUST list the three areas with the names, labels and descriptions in the operator steps
  and no widgets, so the model baseline matches production after Don creates them, and the fixture seed's check that
  its model parts equal `seed/seed.json` MUST still pass (widgets counted as content).
- **FR-015**: No command, script or seed-apply step MAY be added to create the areas or widgets on a deployed site.
- **FR-016**: The docs MUST be updated: `docs/content-model.md` (the three areas, what each draws, the drawing rule and
  the fallbacks), `docs/writing.md` (how Don edits the three texts in the admin and what the site leaves out),
  `docs/architecture.md` (the three reads and the `emdash:widget-area:*` purge tags), `docs/testing.md` (the fixture
  areas and the helper with the expected values) and the E5 row of `docs/complexity-review.md` (part 3 stage 1 done;
  still open: the fallback-removal stages of parts 2 and 3, the 500 page's code values staying for good, and decision
  2's "revisit when EmDash lets a site register its own component widget").

### Operator steps (Don, in the EmDash admin; preview first, then production)

Agents never sign in to the admin. Don does these on the preview admin, checks the preview, then repeats them on
production. No command or script is involved, and nothing needs registering in code first: the admin creates an area.
Each value below is today's text in code, so creating a widget changes nothing a visitor sees. The widget's Title is a
label for the admin only and is never drawn.

1. **Widgets** screen: press **Add Widget Area** and fill in the **Create Widget Area** dialog, then **Create**:
   - **Name** `views-note`, **Label** `Views note`, **Description** `The note under every post, in the author card.`
   - **Name** `recent-writing-intro`, **Label** `Recent writing intro`, **Description** `The line under the Recent
     writing heading on the home page.`
   - **Name** `footer-note`, **Label** `Footer note`, **Description** `A short note in the site footer.`
2. Drag **Content Block** from **Available Widgets** into the **Views note** area. Expand the widget and enter:
   - **Title**: `Views note`
   - **Content**: `The views in this post are my own and do not represent any employer or client.` (plain text, one
     paragraph). Press **Save**.
3. Drag **Content Block** into the **Recent writing intro** area. Expand it and enter:
   - **Title**: `Recent writing intro`
   - **Content**: one paragraph, `This is Drift & Convergence, in two series: Convergence for leading through complexity
     and Drift for following curiosity.` Then select `Drift & Convergence` and choose **Bold** in the formatting menu;
     select `Convergence` (the series name) and choose **Add link**, address `/writing/convergence/`; select `Drift`
     (the series name) and choose **Add link**, address `/writing/drift/`. Press **Save**.
4. **Footer note** area: leave it empty (FR-003); the footer draws no note until it holds a widget. When Don has
   wording he wants, drag **Content Block** in, **Title** `Footer note`, **Content** his wording (one short
   paragraph), **Save**.

[PREVIEW-CHECK] After the steps on the preview: a post's author card, the home page's Recent writing intro and the
footer read as they do on production today, and editing a widget's text and saving shows the new text on the next
visit to that page.

### Key Entities

- **Widget area**: a named place on the site that holds widgets in order (EmDash's `_emdash_widget_areas`). Three are
  used: `footer-note`, `views-note`, `recent-writing-intro`. Each has a name (what the site reads), a label and a
  description (for the admin).
- **Content widget**: a widget of type content in an area, holding an optional Title (never drawn) and rich text
  (Portable Text). Live on save; no draft or revision history.
- **Code fallback**: today's text in code for each place, drawn when its area has no drawable widget, and always on
  the 500 page.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With no widget areas in the content database, the three places on a post page, the home page and a
  plain page draw text identical to today's.
- **SC-002**: With seeded widgets, each of the three places draws the seeded text, and none draws its code fallback.
- **SC-003**: After Don saves a widget change, the next visit to an affected page shows it without a deploy, because
  each page that draws a widget carries that area's purge tag.
- **SC-004**: A widget holding blocks outside the bound never stops a page rendering and never adds a heading, list,
  image or table to the footer, the author card or the home intro.
- **SC-005**: The 500 page draws with every CMS read failing.
- **SC-006**: Every page template that draws a widget passes the automated accessibility checks (WCAG 2.2 AA) and the
  content security policy checks, and the performance budget still passes.
- **SC-007**: Don can create the three areas and the two widgets with today's text in the admin in under 10 minutes
  per environment, using only the operator steps above.

## Assumptions

- The three area names (`footer-note`, `views-note`, `recent-writing-intro`) are chosen here; the admin accepts
  lowercase letters, numbers and hyphens.
- The built-in `WidgetArea` renderer is not used: it draws every widget type, the Title as an `h3` and every block
  type, which the bound in FR-008 rules out. The site's existing Portable Text renderer (EmDash's `PortableText`, as
  `EntryBody` uses) is the first-party renderer used, with the blocks filtered first. This follows Principle III: the
  read API and the renderer are EmDash's.
- The bound in FR-008 (paragraphs with bold, italic and links) is a judgement call for this trial, not a question for
  Don: it covers every text the three places hold today.
- The Recent writing intro widget is fixed text (Don's choice, Clarifications 2026-12-12): once it exists it no longer
  follows the series terms, and when a series is renamed or removed Don edits the widget too. The code fallback keeps
  today's term-driven sentence until stage 2 removes it.
- The footer note read joins the shell read, so it adds one widget area read (cached by EmDash) to every uncached page
  draw and one tag to every page; the post and home reads add one each to those pages only. No new recurring cost
  (Principle VIII); the reads stay inside the Workers Free and D1 free allowances.
- The production term names for the series are `Convergence` and `Drift`, as the home page shows today; Don copies the
  wording from the live home page if it differs.
- Stage 2 (a later pull request) removes the code fallbacks for the views note and the Recent writing intro (the
  footer note's fallback is already no note), but keeps the 500 page's code values for good.
