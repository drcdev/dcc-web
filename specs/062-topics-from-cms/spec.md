# Feature Specification: Topics from the CMS (item E4)

**Feature Branch**: `062-topics-from-cms`

**Created**: 2026-12-11

**Status**: Draft

**Input**: Item E4 of `docs/complexity-review.md`, "Topics from the CMS": a topic's name and description
come from its Category term, so a rename in the admin works; colour and series picture stay in code,
because a term has no custom fields; one series route in place of two. D3 left the two series routes as
two files for this item to fold. In E3 Don chose to keep Tags and Categories attached to both posts and
projects. Work in stages where content has to move, as E1 and E2 did: the code reads the new place (the
Category term) first and falls back to today's value in code, so nothing depends on when Don edits the
terms. Update row E4 with what was done, and in the same pull request correct the stale sentence in row E0
about `remove-field` (its first real runs were E2 stage 3 on 10 December 2026, preview then production, and
E3 ran it again on both databases on 11 December 2026). Leave the W6 note in E0 as it is. Agents never sign
in to the admin or edit content; any admin step is Don's (preview first, then production); any model change
is Don's, with `scripts/operations/model-change.ts` (preview first). Those steps are separable stages, and the
code merged in this pull request works before and after them.

## Clarifications

### Session 2026-12-11

- Q: When the site takes each topic's name from its Category, how does it tell a label Don wrote from the
  automatic one the migration made (such as "Agentic Ai")? → A: A label exactly equal to the automatic
  title-cased label made from the address counts as not yet edited, and the site keeps today's name from
  code until Don changes it; nothing visible changes on deploy and his edits can happen before or after
  the merge. A label deliberately set identical to the automatic one keeps the old name until stage 3.

## Context and fixed decisions

These are constraints, not open questions.

1. **The tree today** (checked against `origin/main` at `0eff6d2e`). Every topic name and description the
   site shows comes from `src/config/topics.ts` (six topics: four plain topics and the two series, Drift and
   Convergence, each with a name, a description, a colour and, for a series, a series flag). A post's topics
   are its Category terms, matched to that list by the term's address (slug). A term's label is read into
   the post's data but never shown: a controlled topic shows the name from code, and a free-form topic (a
   Category with no entry in code) shows a label made from its address ("cloud-cost" becomes "Cloud cost").
   No term description is read anywhere. So a rename in the admin changes nothing, as the row says.
2. **Term labels in the databases are probably not today's names.** The migration (spec 054) created each
   Category with a label title-cased from its address ("Agentic Ai", "Compliant Data"), and the spec noted
   that Don would correct them in the admin. Nobody outside the admin knows whether he did. Reading the
   label as-is on deploy could change what visitors see before Don has edited anything. See FR-003.
3. **A term has a built-in description** (EmDash 1.7.0: the term's `description`, edited in the admin's
   Category screen, and accepted by the seed format). It has no other custom field, so colour, the series
   flag and the series picture stay in code, as the row says.
4. **No content-model change is needed.** Term label and description are EmDash built-ins. No field is
   added or removed, so `scripts/operations/model-change.ts` is not run for this item, and the committed
   model baseline (`seed/seed.json`) does not change. The fixture seed (`seed/fixtures.json`) may gain term
   descriptions and labels to test against; that is fixture content, not the model.
5. **EmDash purges taxonomy pages on a term edit.** A read of a taxonomy's terms returns a cache tag
   (`emdash:taxonomy:category`) that the admin's term save purges, the same loop E2 used for the
   `home-buttons` menu tag.
6. **The two series routes** are `src/pages/writing/drift/[...page].astro` and
   `src/pages/writing/convergence/[...page].astro`, identical but for one constant, each with its own entry
   in the cache route list. D3 found that a single `writing/[series]/[...page]` route would take over the
   post addresses `/writing/<slug>/` under Astro's route priority, so folding them needs a shape that keeps
   post addresses with the post route. The plan chooses the shape.
7. **Old addresses stay.** The redirects from `/drift`, `/convergence`, `/writing/topics/drift`,
   `/writing/topics/convergence` and the two `/writing/topics/<series>/*` forward routes are kept as they
   are; they are fixed history for the two existing series, not per-series machinery.
8. **Projects are unchanged.** Projects carry Categories and Tags (Don's E3 decision) and read Tags only.
   This item does not change that.
9. **Agents never sign in to the EmDash admin, never edit a term and never run
   `scripts/operations/model-change.ts`** (constitution Principles II and V, `CLAUDE.md` "Content"). Every
   step that changes a preview or production term is Don's, preview first, then production, written out in
   full in the pull request body.

## Stages

- **Stage 1, this pull request (code).** The site reads each topic's name and description from its
  Category term, falling back to today's values in code by the rule in FR-003; the two series routes become
  one; docs and rows E0 and E4 are updated. The site looks the same on deploy, whatever the terms hold
  today.
- **Stage 2, Don in the admin (no code).** On the preview database, then production, Don sets each Category
  term's label and description to the wording he wants (today's names and descriptions are listed in the
  pull request body for copying). Each topic switches to the term's wording as he saves it; nothing else
  needs to happen in order.
- **Stage 3, a later pull request (out of scope here).** Once Don reports stage 2 done on production, the
  names and descriptions can leave `src/config/topics.ts`, keeping the address-made label as the last
  fallback. This item does not do it, and row E4 records it as left open.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A rename in the admin shows on the site (Priority: P1)

Don edits a Category term in the EmDash admin (its label, its description or both) and saves. Every page
that shows that topic's name or description shows the new wording at once (the save purges the cached
pages), without a pull request, a deploy or a code edit.

**Why this priority**: It is the point of the item. Today the admin's Category screen looks editable but
changes nothing a visitor sees.

**Independent Test**: In the seeded test site, give a fixture Category term a label and a description that
differ from the code values; every page that shows the topic shows the term's wording.

**Acceptance Scenarios**:

1. **Given** the term `drift` has the label "Drift notes" and a description, **When** a visitor opens
   `/writing/drift/`, a post in Drift, the writing landing and the home page, **Then** each shows "Drift
   notes" wherever it showed "Drift" (banner heading, page title, series marker, "More in" link, series
   intro card and its "Read" link, the other series banner's "Read" link, the home page's series link) and
   the term's description wherever it showed the code description (banner, series intro card, page
   description).
2. **Given** the term `compliant-data` has an edited label and description, **When** a visitor opens a post
   with that topic and `/writing/topics/compliant-data/`, **Then** the pill, the topic banner heading, the
   page title and the banner description show the term's wording.
3. **Given** a free-form Category (no entry in code) with an edited label and a description, **When** a
   visitor opens its topic page, **Then** the pill and the banner show the term's label, and the banner and
   page description show the term's description.
4. **Given** a topic page served from the edge cache, **When** Don saves a change to any Category term,
   **Then** the next view of that page is drawn fresh with the new wording.

---

### User Story 2 - The site looks the same before Don edits anything (Priority: P1)

The code is deployed while the terms still hold whatever they hold today (labels title-cased from the
address, no descriptions, or Don's corrections). Visitors see the same names and descriptions as before the
deploy.

**Why this priority**: The stage order depends on it. Without it, the deploy and Don's edits would have to
happen together.

**Independent Test**: Seed the fixture terms the way the migration made them (title-cased labels, no
descriptions); every topic name and description on every page equals what `origin/main` draws for the same
seed.

**Acceptance Scenarios**:

1. **Given** the term `agentic-ai` has the label "Agentic Ai" and no description, **When** a visitor opens a
   page that shows the topic, **Then** it shows "Agentic AI in legacy environments" and the code description,
   as today.
2. **Given** a controlled topic has no Category term at all, **When** a visitor opens its topic page,
   **Then** the page exists and shows the code name and description, as today.
3. **Given** a free-form term with a title-cased default label and no description, **When** a visitor opens
   its topic page, **Then** it shows the same label and the same generic description ("Posts on …") as
   today.

---

### User Story 3 - One series route (Priority: P2)

The series pages `/writing/drift/` and `/writing/convergence/` (and their numbered pages) are served by one
route instead of two near-identical files, with one cache rule.

**Why this priority**: It removes duplication D3 left for this item. It changes nothing a visitor sees.

**Independent Test**: Every series address, numbered page, not-found case and post address answers as it
does on `origin/main`.

**Acceptance Scenarios**:

1. **Given** the fixture site, **When** a visitor opens `/writing/drift/`, `/writing/convergence/`,
   `/writing/drift/2/` (when there is a second page) and a post at `/writing/<slug>/`, **Then** each answers
   with the same status, content and cache lifetime as before.
2. **Given** the fixture site, **When** a visitor opens `/writing/drift/1/`, a page past the last,
   `/writing/drift/x/` or `/writing/<a non-series, non-post word>/2/`, **Then** each answers the not-found
   page, as before.
3. **Given** the repository after the change, **When** someone counts the route files that serve series
   pages, **Then** there is one.

---

### User Story 4 - The docs say how topics work now (Priority: P3)

Don reads `docs/writing.md` and `docs/content-model.md` and learns that a Category's label and description
are what the site shows, which values are still in code (colour, series flag, series picture), and the
fallback rule, and that the address must not change. Rows E0 and E4 of `docs/complexity-review.md` are
correct.

**Why this priority**: Docs only, but Don works from them in stage 2.

**Independent Test**: Read the two docs and the two rows against the merged code.

**Acceptance Scenarios**:

1. **Given** the merged change, **When** Don reads `docs/writing.md`, **Then** it tells him where to edit a
   topic's name and description, what still needs a code change, and the stage 2 steps for preview then
   production.
2. **Given** the merged change, **When** anyone reads row E0, **Then** it says `remove-field`'s first real
   runs were E2 stage 3 on 10 December 2026 (preview, then production) and that E3 ran it again on both
   databases on 11 December 2026, and the W6 note is unchanged.

---

### Edge Cases

- **Term with a blank label or only spaces**: the fallback name is used (FR-003).
- **Term description blank or only spaces**: the code description is used for a controlled topic; for a
  free-form topic the banner shows no description and the page description stays "Posts on …", as today.
- **Very long label or description**: wraps; no truncation; the page still reflows at 320 CSS px (WCAG 2.2
  AA, 1.4.10).
- **Label or description containing markup characters** (`<`, `&`, quotes): shown as text, never as markup.
- **Don changes a term's address (slug)**: the address is the topic's identity. A controlled topic whose
  term's address no longer matches code becomes a free-form topic at the new address, and its old address
  answers not-found (a series loses its series page and marker). This is today's behaviour; the docs tell
  Don not to change a term's address.
- **Hierarchical terms**: a parent Category has no special meaning; each term is matched by its own
  address, as today.
- **The term read fails** (database error): the page fails the way a failed post read fails today (the
  error page), never a page with silently wrong names. If the terms read cleanly but a topic has no term,
  the fallback applies.
- **Two series on one post, repeated terms, a post with no Category**: unchanged (first series in code
  order, shown once, no pill).
- **Draft or preview views**: a signed-in preview shows the same term wording as the public page; term
  edits have no draft state in EmDash, so a saved term is live at once on both.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Every place the site shows a topic's or series' name MUST take it from the topic's Category
  term (matched by address), by the rule in FR-003. The places are: topic pills, the series marker, the topic
  and series banner headings, the topic and series page titles, the series intro cards and their "Read"
  links on the writing landing, the "Read <other series>" link in the series banner, the "More in <series>"
  link on a post, and the two series links in the home page's Recent writing lead. Fixed wording around a
  name (for example "Drift & Convergence", "for following curiosity") stays in code.
- **FR-002**: Every place the site shows a topic's or series' description MUST take it from the term's
  description when that is not blank, else the code description for a controlled topic, else (free-form)
  no banner description and today's generic page description. The places are: the topic and series
  banners, the series intro cards, and the topic and series page descriptions (including the "(page n)"
  suffix as today).
- **FR-003**: The name MUST be the term's label, unless the term is missing, the label is blank, or the
  label is still the default the migration made (the address title-cased word by word, e.g. "Agentic Ai");
  in those cases it MUST be the code name for a controlled topic, else today's address-made label for a
  free-form topic. The match against the default is exact (case and spacing as the migration wrote it). A
  label edit alone switches a topic's name over; no description is needed. Known limit: a label Don
  deliberately sets identical to the default (for example "Drift" for `drift`) keeps showing the code name
  until stage 3; the docs (FR-013) say so.
- **FR-004**: Colour, the series flag (which topics are series), the series picture and the order of the
  series MUST stay in code. A term edit MUST NOT change any of them.
- **FR-005**: Every page that shows a topic or series name or description MUST carry EmDash's cache tag for
  the Category taxonomy, so a term save purges it, and MUST still carry the tags it carries today.
- **FR-006**: The set of topic pages, series pages, sitemap addresses and post-to-topic matching MUST be
  unchanged: a topic is still identified by its term's address, and a controlled topic with no posts or no
  term still has its page.
- **FR-007**: The two series routes MUST be replaced by one route that serves every series in the code's
  series list, with one entry in the cache route list. Every series address, numbered page and not-found
  case MUST answer as on `origin/main`, and post addresses `/writing/<slug>/` and
  `/writing/<slug>/question-source.json` MUST still reach the post routes.
- **FR-008**: Adding a series after this change MUST NOT need a new route file or a new cache route entry.
  (A series still needs its code entry, its picture and, while they name the two series by hand, edits to
  the landing's series intro list and the home page's Recent writing lead; see Assumptions.)
- **FR-009**: A term read that fails MUST fail the page as a failed post read does today; a missing term or
  blank value MUST NOT fail a page (Principle V).
- **FR-010**: The fixture seed MUST hold Category terms that exercise each case: a default title-cased label
  with no description, an edited label and description on a controlled topic and on a series, an edited
  free-form term, and a controlled topic with no term, so the tests can observe FR-001 to FR-003.
- **FR-011**: Term labels and descriptions MUST be shown as plain text, escaped, never interpreted as markup.
- **FR-012**: Pages whose topic wording changes MUST still meet WCAG 2.2 AA: the banner heading stays the
  page's one `h1`, the pill and marker colours and outlines are unchanged (contrast is not affected by the
  text), long names wrap at 320 CSS px without horizontal scrolling, and every link's accessible name is the
  visible name.
- **FR-013**: `docs/writing.md` and `docs/content-model.md` MUST say that a Category's label and description
  are what the site shows, with the fallback rule, that colour, the series flag and the series picture are
  in code, that a term's address must not change, and give Don's stage 2 steps (preview, then production).
  The current claim in `docs/content-model.md` that a free-form topic shows "the label saved in the admin"
  MUST be corrected to match the behaviour.
- **FR-014**: Row E4 of `docs/complexity-review.md` MUST record what was done in this pull request, where the
  row was stale, Don's stage 2, and stage 3 as left open.
- **FR-015**: In row E0, the sentence "`remove-field` was tested only against a stub, and its first real run
  is E3, on the preview." MUST be replaced by one saying it was first tested only against a stub, that its
  first real runs were E2 stage 3 on 10 December 2026 (preview, then production), and that E3 ran it again
  on both databases on 11 December 2026. The W6 note MUST stay word for word.
- **FR-016**: The content model baseline (`seed/seed.json`) and the content types MUST NOT change, and no
  step of this item needs `scripts/operations/model-change.ts`.
- **FR-017**: The code merged in this pull request MUST draw correct pages before, during and after Don's
  stage 2, on the preview and on production, in any order of term edits.

### Key Entities

- **Category term** (EmDash built-in): address (slug, the topic's identity and URL segment), label,
  description, optional parent. Edited by Don in the admin. Source of a topic's name and description.
- **Topic setting** (code, `src/config/topics.ts`): address, colour, series flag, and until stage 3 the
  fallback name and description. Series picture is beside it in code.
- **Topic as shown**: the address, the resolved name and description (FR-002, FR-003), the colour, and
  whether it is a series or free-form.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With the fixture terms seeded as the migration made them, every topic name and description on
  every page in the sitemap is identical to `origin/main`'s output (0 differences).
- **SC-002**: After a term edit in the seeded site, 100% of the places listed in FR-001 and FR-002 for that
  topic show the term's wording, and none shows the old wording.
- **SC-003**: A term save causes the next view of an affected cached page to show the new wording (no wait
  for the 5-minute cache lifetime).
- **SC-004**: The series pages are served by 1 route file instead of 2, and the cache route list has 1
  series entry instead of 2.
- **SC-005**: No Don step for this item needs a pull request, a deploy or a model change; stage 2 is admin
  edits only, and the merged code is correct whether stage 2 is done on 0, 1 or 2 databases.
- **SC-006**: Every changed page passes the existing accessibility, HTML validity and content security
  policy checks, with no new exception.

## Assumptions

- **Stage 3 is a later pull request.** Removing the code names and descriptions waits until Don reports
  stage 2 done on production; it is noted as left open in row E4.
- **Series lists hand-written in two components stay.** The writing landing's series intro names
  Convergence then Drift, and the home page's Recent writing sentence names both by hand; the series banner's
  "Read <other>" link assumes exactly two series. These take their names from the terms under FR-001 but
  keep their hand-written lists and sentence; generalising them for a third series is not part of E4 (no
  third series is planned) and is listed as a follow-up.
- **The legacy forwards stay as two route files** (`src/pages/writing/topics/drift/[...page].ts` and
  `.../convergence/[...page].ts`): they serve old addresses of the two existing series only.
- **Reading the term list adds one database read per page draw.** A cached view still reads no database
  (Principle IV). No new cost (Principle VIII).
- **Default-label test**: "title-cased from the address" means each hyphen-separated word of the address
  with its first letter upper-cased and the rest unchanged, joined by spaces, matching what the migration
  wrote (spec 054). FR-003 relies on it (clarified 2026-12-11).
- **Visible change**: none on deploy. Wording changes only when Don edits a term, which is content, not a
  code change (Principle I). The accessibility expectation for the pages that show term wording is WCAG 2.2
  AA (FR-012).

## Stale claims in row E4

Checked against the tree at `origin/main` `0eff6d2e`:

- "A new series needs code in four places": it needs more. A series today needs its entry in
  `src/config/topics.ts`, a picture file and its entry in `src/config/series-images.ts`, its own route file,
  its entry in `src/config/cache.ts`, and hand edits to `SeriesIntro.astro` (hard-coded list) and
  `RecentWriting.astro` (hard-coded links); `SeriesBanner.astro`'s "Read <other>" link assumes exactly two
  series. After this item the route file and cache entry are gone from that list.
- "Today a rename in the admin changes nothing": true, and also for free-form topics, whose shown label is
  made from the address, not the term's label. `docs/content-model.md` says a free-form topic shows "the
  label saved in the admin", which is wrong today.
- "A term has no custom fields": true, but a term does have a built-in description, which is where the
  description moves. No model change is needed.
- The row does not mention that production term labels were made by the migration as title-cased addresses,
  so reading labels as-is would change visible names on deploy (FR-003).
