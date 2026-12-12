# Feature Specification: Topic names out of code (item E4, stage 3)

**Feature Branch**: `063-topics-names-out-of-code`

**Created**: 2026-12-11

**Status**: Draft

**Input**: Item E4 of `docs/complexity-review.md`, "Topics from the CMS", stage 3, the last stage. Stage 1
merged on 12 December 2026 (UTC) as PR #292 (spec in `specs/062-topics-from-cms`): a topic's and a series'
name and description come from its Category term in EmDash first and fall back to the values in
`src/config/topics.ts`, and a term label that exactly matches the automatic title-cased label made from its
address counts as not yet edited. Stage 2 is done: Don says he set the Label and Description on the Category
terms on the preview database and on production for the six controlled topics (`compliant-data`,
`technology-teams`, `agentic-ai`, `healthcare-leadership`, `drift`, `convergence`); the labels "Drift" and
"Convergence" are identical to their automatic labels. Stage 3: remove the names and descriptions from
`src/config/topics.ts` so the Category term is the only place they live, simplify the resolution rule,
update the fixture, tests and docs to match, and update row E4 (done if nothing remains). Colour, the series
flag, the series picture and the series order stay in code. Agents never sign in to the EmDash admin or edit
content; no content-model change is expected; nothing a visitor sees on production may change when this
merges, provided the terms are as Don set them.

## Context and fixed decisions

These are constraints, not open questions. Each claim was checked against the tree at `origin/main`
`4b9ce2f2` (the merge of PR #292).

1. **Where the wording lives today.** `src/config/topics.ts` holds six topics, each with an address, a name,
   a description, a colour and, for Drift and Convergence, a series flag. One function (`shownTopic` in
   `src/lib/cms/topics.ts`) decides what every page shows: the term's label unless it is missing, blank or
   equal to the automatic label (each hyphen-separated word of the address with its first letter upper-cased,
   joined by spaces, so "Agentic Ai" for `agentic-ai`); then the code name for a controlled topic, else the
   sentence-case label made from the address ("Fixture cards" for `fixture-cards`). The description is the
   term's when not blank, else the code description, else none. The pills, series marker, topic and series
   banners and page titles and descriptions, the landing's series cards, the "More in" link on a post and the
   home page's Recent writing links all read it, as `docs/writing.md` says. This rule goes (Clarifications).
2. **Code names are read in two more places.** The series cards on the writing landing fall back to the code
   description a second time, and the topic list built for each post (`topicsFromTerms`) still copies the
   code name into each topic it returns, although no page shows that copy. Both go with the names.
3. **What production holds (by Don's report).** The six controlled terms carry Don's labels and descriptions,
   equal to today's code wording (the table in Assumptions), and Don says every Category has a label, an
   address and a description. Production cannot be read by an agent, so this is taken as stated.
4. **Which pages exist today.** A topic page (`/writing/topics/<id>/`) exists for every non-series topic in
   `src/config/topics.ts`, whether or not any post uses it, and for every other Category a published post uses
   (`topicPageIds`). A series page (`/writing/<id>/`) is served for every series id in code (the route is
   injected per id, `src/config/injected-routes.ts`, and drawn on request by `src/routes/writing-series.astro`).
   The sitemap (`src/lib/cms/sitemap.ts`) lists the same set. A post's Categories always name existing terms:
   EmDash skips an assignment to a term that does not exist.
5. **Tags already show as stored.** Posts ignore Tags. Project themes are Tags, and `themesOf` in
   `src/lib/cms/projects.ts` shows each one's label exactly as stored (the address only if the label were
   empty, which EmDash does not allow). No code supplies or alters a tag name, so tags are out of scope.
6. **No content-model change.** Term label and description are EmDash built-ins; EmDash requires a label of at
   least one character when a term is created or edited. `seed/seed.json` and the content types do not change,
   and `scripts/operations/model-change.ts` is not run. The fixture seed (`seed/fixtures.json`) is test content
   and does change.
7. **What stays in code.** Each topic's address, colour, series flag and the order of the series in
   `src/config/topics.ts`; the series pictures in `src/config/series-images.ts`; the fixed wording around a
   name (for example "Read", "More in", "Series:"). The hand-written series lists in `SeriesIntro.astro` and
   `RecentWriting.astro` and the two-series assumption in `SeriesBanner.astro` stay as they are (row E4's
   "Not done" list), except that they leave out a series that has no term (FR-004).
8. **Agents never sign in to the admin, never edit a term and never run the model-change script**
   (Principles II and V, `CLAUDE.md` "Content"). No agent can read production's terms (Principle VII).

## Clarifications

### Session 2026-12-11

- Q: When a topic's label in the admin is blank, or is exactly the automatic label EmDash makes from the
  address (for example "Agentic Ai" or "Cloud Cost"), should the site keep turning it into a sentence-case
  name? → A (Don, verbatim): "Only use categories/tags stored in the CMS and display them exactly as they are.
  I have ensured all categories have a label, slug, and description."
  - Interpretation recorded for this spec (the orchestrator's reading of Don's answer, not his words):
    the automatic-label rule is dropped entirely, and a term's label and description show exactly as stored,
    with no sentence-casing, no comparison with an automatic label and no name made from the address. The
    Category term is the only source of a topic; code keeps only what a term cannot hold (colour, series
    flag, series picture, series order), keyed by the term's address, and holds no name, description or
    fallback wording. An address with no Category term is not a topic: no pill, and its topic or series
    address answers the not-found page. A blank description is left out (Principle V) and no text is
    invented. Tags already show as stored (Context 5) and stay out of scope.
  - Detail settled in clarify to keep a page valid: a label made only of spaces (which EmDash's required
    label does not prevent) shows the term's address as stored, the way project themes already treat an
    empty label, so no heading or link is ever empty.
- Q: How should we confirm, before merge, that production's six controlled Categories carry the right label
  and description? → A: No check before merge. No command and no by-eye comparison; Don relies on what he set,
  and the live topic and series pages are looked at after the merge. The branch preview check stays.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The term is the only place a topic's wording lives (Priority: P1)

Don edits any topic's label or description in the admin and the site shows it exactly as he typed it. There is
no second copy of the wording in the code, so nobody has to keep two places in step and no code value can
override his edit.

**Why this priority**: It is the point of stage 3 and finishes item E4.

**Independent Test**: In the seeded test site, every topic name and description on every page equals the
fixture term's stored label and description; searching the code for any of the six names or descriptions finds
none outside tests, specs and the fixture.

**Acceptance Scenarios**:

1. **Given** the fixture term `compliant-data` has a label and description, **When** a visitor opens a post
   with that topic and `/writing/topics/compliant-data/`, **Then** the pill, banner heading, page title,
   banner description and page description show the term's wording exactly as stored.
2. **Given** the fixture term `drift` has the label "Drift" and a description, **When** a visitor opens
   `/writing/drift/`, a post in Drift, the writing landing and the home page, **Then** each shows "Drift" and
   the term's description where it shows them today.
3. **Given** a term whose label is exactly the automatic title-cased words of its address (for example
   "Agentic Ai" for `agentic-ai`, or "Fixture Cards" for a free-form `fixture-cards`), **When** a page shows
   that topic, **Then** it shows that label as stored, not a sentence-case form.
4. **Given** the repository after the change, **When** someone reads `src/config/topics.ts`, **Then** a topic
   entry holds its address, colour and, for a series, the series flag, and no name or description.

---

### User Story 2 - Production looks the same on merge (Priority: P1)

The change is deployed to production, where, by Don's statement, every Category holds the label and description
he wants. Every visitor sees the same controlled topic names and descriptions as before the merge.

**Why this priority**: The constraint on this stage. A wrong or missing term would otherwise show a changed name,
or a missing page, the moment the code values go.

**Independent Test**: Seed the fixture terms with today's wording for the controlled topics; every controlled
topic name and description on every page in the sitemap equals what `origin/main` draws for the same seed. After
the merge, Don looks at the live topic and series pages.

**Acceptance Scenarios**:

1. **Given** each controlled term holds today's code wording (the table in Assumptions), **When** the change is
   deployed, **Then** every page that shows a controlled topic shows the same name and description as before.
2. **Given** a free-form Category whose label is still the automatic "Cloud Cost", **When** a visitor opens its
   topic page, **Then** it shows "Cloud Cost" as stored (today it shows "Cloud cost"); this is the accepted
   consequence of Don's answer, and none is expected because Don says every Category carries the label he wants.

---

### User Story 3 - An address with no term is not a topic (Priority: P2)

An address set up in code (a colour, or a series) whose Category term does not exist in the CMS is not shown
anywhere and its page answers the not-found page; a term with a blank description still draws its page without
an empty paragraph.

**Why this priority**: Principle V and Don's "only use categories stored in the CMS"; it covers a deleted term
or an emptied description, which no check before publishing catches.

**Independent Test**: In the seeded site, the fixture has no term for one controlled address and a blank
description on one topic; the address answers not-found and is absent from the sitemap and every list, and the
topic with the blank description draws without an empty description paragraph.

**Acceptance Scenarios**:

1. **Given** no term exists for a controlled address (for example `healthcare-leadership` in the fixture),
   **When** a visitor opens `/writing/topics/healthcare-leadership/`, **Then** the not-found page answers, and
   the address is in no sitemap, pill or link.
2. **Given** no term exists for a series address, **When** a visitor opens `/writing/<series>/`, the writing
   landing, the home page and the other series' page, **Then** the series page answers not-found, and the
   landing's series cards, the home page's Recent writing links and the other series' "Read <other>" link leave
   that series out.
3. **Given** a topic term with a blank description, **When** a visitor opens its topic page, **Then** the banner
   has no description paragraph and the page description is "Posts on <shown name in lower case>.", as a
   free-form topic page uses today.

---

### User Story 4 - The docs and row E4 say how topics work now (Priority: P3)

Don reads `docs/writing.md` and `docs/content-model.md` and learns that a Category's label and description are
the only source of a topic's name and description and show exactly as stored, that an address with no term is
not a topic, and what still needs code. Row E4 records stage 3 and is marked done.

**Why this priority**: Docs only, but they are how Don edits topics from now on.

**Independent Test**: Read the two docs and row E4 against the merged code.

**Acceptance Scenarios**:

1. **Given** the merged change, **When** Don reads "Editing a topic's name and description" in
   `docs/writing.md`, **Then** it gives the rule of FR-002 to FR-004, keeps "never change a term's address" and
   "what still needs code", and no longer mentions names or descriptions in `src/config/topics.ts`, the
   automatic-label rule or its known limit, or the stage 2 steps.
2. **Given** the merged change, **When** anyone reads row E4, **Then** it records stage 3, and says done.

---

### Edge Cases

- **Term missing for a controlled address or a series**: not a topic; its page answers not-found and it appears
  in no list, link, pill or sitemap (FR-004).
- **Label exactly the automatic words** ("Agentic Ai", "Cloud Cost"): shown as stored.
- **Label differing only in case or spacing** ("Agentic AI"): shown as stored.
- **Label only spaces**: shows the term's address as stored (Clarifications).
- **Description blank or only spaces**: no description paragraph; topic page description "Posts on <name in
  lower case>."; series page description as its template does today.
- **Very long label or description**: wraps, no truncation, reflows at 320 CSS px.
- **Markup characters in a label or description**: shown as text, never as markup.
- **Don changes a term's address**: the topic becomes free-form at the new address (no colour, not a series),
  and the old address answers not-found if code had a setting for it; the docs tell him not to.
- **A Category with no code setting**: a free-form topic as today (no colour, not a series), named by its
  stored label.
- **The term read fails**: the page fails as a failed post read does, as in stage 1; never a page with silently
  wrong names or silently missing topics.
- **Draft and preview views**: as in stage 1; term edits have no draft state.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The site's code MUST hold no topic or series name or description and no fallback wording for
  either. A topic setting keeps only its address, colour and series flag, and the series keep their order and
  pictures; nothing else reads a name or description from code, including the series cards' second fallback
  and the name copied into each post's topic list.
- **FR-002**: Every place listed in stage 1 (pills, series marker, topic and series banner headings, topic and
  series page titles, series cards and their "Read" links, the series banner's "Read <other>" link, the "More
  in" link on a post, the home page's Recent writing links) MUST show the term's label exactly as stored: no
  change of case, no comparison with an automatic label and no name made from the address. Only a label made
  entirely of whitespace is treated as empty, and then the term's address is shown as stored. The rule is the
  same for controlled and free-form topics.
- **FR-003**: Every place that shows a description (topic and series banners, series cards, topic and series
  page descriptions with today's "(page n)" suffix) MUST show the term's description exactly as stored when it
  is not whitespace only. When it is, the banners and the series cards MUST leave out the description paragraph
  entirely (no empty paragraph), the topic page description MUST be the generic "Posts on <shown name in lower
  case>." it uses today, and the series page description MUST be what its template gives today for a missing
  description. No other text is invented.
- **FR-004**: An address with no Category term MUST NOT be a topic. Its topic page or series page MUST answer the
  not-found page; it MUST NOT appear in the sitemap, in any pill or marker, in the landing's series cards, in the
  home page's Recent writing links or in the other series' "Read <other>" link.
- **FR-005**: Colour, the series flag, the series picture and the order of the series MUST stay in code, keyed by
  the term's address, and a term edit MUST NOT change any of them. A Category with no code setting stays a
  free-form topic (no colour, not a series).
- **FR-006**: For every address that has a term, the set of topic and series pages, sitemap addresses,
  post-to-topic matching, cache tags and cache lifetimes MUST be unchanged from `origin/main`; a topic with a
  term and no posts still has its page. The one exception is the sitemap, which today reads no Category terms
  and now reads them (the same read the topic and series pages already make) to leave out an address with no
  term, so it also carries that read's cache tags.
- **FR-007**: With the controlled terms holding today's wording (the table in Assumptions), every controlled
  topic name and description a visitor sees MUST be identical to `origin/main`'s output. A free-form Category
  whose label is still the automatic title-cased words shows them as stored, which is the one accepted visible
  difference from `origin/main`.
- **FR-008**: The fixture seed MUST give every topic the seeded site shows a term with the label and description
  it should display, and MUST give the tests one case each of: a controlled topic with a label and description;
  a series with a label and description; a label equal to the automatic title-cased words (shown as stored); a
  free-form term; a topic term with a blank description; a controlled address with no term (not-found, no pill,
  not in the sitemap). Tests that pin a controlled topic's code wording or the sentence-case rule MUST instead
  read the fixture's term wording or the shown result.
- **FR-009**: Labels and descriptions MUST be shown as plain text, escaped, never as markup.
- **FR-010**: Pages whose topic wording or description paragraph changes in any case above MUST meet WCAG 2.2
  AA: the banner heading stays the page's one `h1` and is never empty, no empty paragraph is left in place of a
  description, pill and marker colours are unchanged, long names wrap at 320 CSS px without horizontal
  scrolling, and every link's accessible name is its visible text.
- **FR-011**: The pull request MUST NOT ask Don for a confirmation command or a by-eye comparison of the terms
  before merge. Its body MUST list, under the `[PREVIEW-CHECK]` heading, a look at this branch's preview topic
  and series pages (which read the preview database), and, as a separate step after merge, a look at the live
  topic and series pages on production, with each page's address written out in full.
- **FR-012**: `docs/writing.md` "Editing a topic's name and description" and `docs/content-model.md` MUST state
  that the term is the only source of a topic's name and description and that both show exactly as stored, that
  an address with no term is not a topic, what still needs code, and that a term's address must not change; and
  MUST drop the automatic-label rule, its known-limit paragraph, the stage 2 steps, the wording table and every
  mention of fallback names or descriptions in `src/config/topics.ts`.
- **FR-013**: Row E4 of `docs/complexity-review.md` MUST record what stage 3 did and, provided nothing remains
  open, mark the item done. The "Not done" list of stage 1 (the hand-written series lists and the two-series
  assumption) MUST stay recorded as out of E4's scope.
- **FR-014**: The content model baseline (`seed/seed.json`) and the content types MUST NOT change, and no step
  of this item needs `scripts/operations/model-change.ts`.

### Key Entities

- **Category term** (EmDash built-in): address (the topic's identity and URL segment), label, description,
  optional parent. Edited by Don in the admin. The only source of a topic's existence, name and description.
- **Topic setting** (code): address, colour, series flag, series order; the series picture beside it. No
  wording. A setting with no matching term makes no topic.
- **Topic as shown**: the address, the stored label and description by FR-002 and FR-003, the colour, and
  whether it is a series or free-form.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 0 topic names and 0 topic descriptions remain in the site's code (`src/`), counted by searching for
  each of the six names (other than the one-word "Drift" and "Convergence") and each of the six descriptions.
- **SC-002**: With the fixture's controlled terms holding today's wording, every controlled topic name and
  description on every page in the sitemap is identical to `origin/main`'s output (0 differences).
- **SC-003**: In the seeded site, an address with no term answers not-found and appears 0 times in the sitemap,
  pills and links.
- **SC-004**: After the merge, a visitor on production sees 0 changed topic names or descriptions. This holds
  only under Don's statement that every Category carries the label and description he wants; any Category still
  carrying an automatic title-cased label (for example "Cloud Cost") shows as stored, and Don's post-merge look
  at the live pages is the check.
- **SC-005**: Every changed page passes the existing accessibility, HTML validity and content security policy
  checks with no new exception.
- **SC-006**: No step of this item needs a model change or an admin edit by an agent; Don's only steps are the
  preview look before approval and the live look after merge (and a term correction in the admin if either
  shows a problem).

## Assumptions

- **Today's wording**, from `src/config/topics.ts` at `4b9ce2f2`, which Don reports he set in stage 2 and which
  the fixture uses for the controlled terms in the comparison of SC-002:

  | Address | Name | Description |
  |---|---|---|
  | `compliant-data` | High-compliance data and integration | Moving and protecting data where the rules are strict: integration patterns, audit trails and the trade-offs that regulated systems force. |
  | `technology-teams` | High-performing technology teams | What makes a technology team effective over years, not sprints: how they decide, how they hand work over and how they keep learning. |
  | `agentic-ai` | Agentic AI in legacy environments | Putting AI agents to work next to systems that nobody wants to touch: where they help, where they get in the way and how to keep them safe. |
  | `healthcare-leadership` | Healthcare technology leadership | Leading technology in healthcare: working with clinicians, earning trust and delivering change in organisations that cannot stop. |
  | `drift` | Drift | Hands-on exploration of emerging technology: trying new tools, building real projects and writing up what worked and what didn't. |
  | `convergence` | Convergence | Systems leadership: how to create alignment, work through complexity and lead change when the path forward isn't clear. |

- **Don's report is taken as stated.** Every Category on production has a label, an address and a description as
  he wants them shown; no check of production runs before merge. If the live look after merge shows a wrong or
  missing topic, Don corrects the term in the admin; the code is not changed to suit.
- **Tags are out of scope.** Tag names already come only from the CMS and show as stored (Context 5).
- **Agent permissions.** No agent can read production's terms. The preview check is done on this branch's
  preview, which reads the preview database and shows the terms' wording once the code values are gone; it is a
  `[PREVIEW-CHECK]` item.
- **Visible change**: none on production at merge for the controlled topics, given the terms as Don set them. A
  free-form Category still carrying an automatic title-cased label would show it as stored, and an address with
  no term would answer not-found; Don says neither exists. The fixture exercises both and they meet WCAG 2.2 AA
  (FR-010).
- **No new cost** (Principle VIII): the term read already happens per page draw since stage 1, and a cached
  view reads no database. Deciding whether a topic or series page exists uses the term read those pages already
  make; the sitemap adds the same read (one more database read per uncached sitemap draw).
- **Hand-written series lists stay**: generalising `SeriesIntro.astro`, `RecentWriting.astro` and
  `SeriesBanner.astro` for a third series is not part of E4 and stays a follow-up.
