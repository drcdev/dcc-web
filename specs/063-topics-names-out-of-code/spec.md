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
   home page's Recent writing links all read it, as `docs/writing.md` says.
2. **Code names are read in two more places.** The series cards on the writing landing fall back to the code
   description a second time, and the topic list built for each post (`topicsFromTerms`) still copies the
   code name into each topic it returns, although no page shows that copy. Both go with the names.
3. **What production holds (by Don's report).** The six controlled terms carry Don's labels and descriptions,
   equal to today's code wording (the table in Assumptions). For `drift` and `convergence` the label equals the
   automatic label, so stage 1 still shows the code name for them; the words are the same, so nothing shows
   it. Free-form Categories on production may still carry their automatic title-cased labels (for example
   "Cloud Cost"), which the site shows today in sentence case ("Cloud cost").
4. **Live pages cannot tell the source apart.** Because the term wording equals the code wording, a production
   page looks the same whether the wording came from the term or from code. Confirming stage 2 on production
   therefore needs a read of the terms themselves (FR-010).
5. **No agent can read production's terms.** The admin and its API answer only through Access, which admits
   Don alone (Principle VII). A read-only query of the production content database was tried in this phase
   and refused by the agent's permission check. So there is no agent-runnable check on production; the check
   is one read-only command Don runs (FR-010). On the preview, this branch's own preview shows the terms'
   wording once the code values are gone, so the preview pages themselves are the check there.
6. **No content-model change.** Term label and description are EmDash built-ins. `seed/seed.json` and the
   content types do not change, and `scripts/operations/model-change.ts` is not run. The fixture seed
   (`seed/fixtures.json`) is test content and does change.
7. **What stays in code.** Each topic's address, colour, series flag and the order of the series in
   `src/config/topics.ts`; the series pictures in `src/config/series-images.ts`; the fixed wording around a
   name (for example "Read", "More in", "Series:"). The hand-written series lists in `SeriesIntro.astro` and
   `RecentWriting.astro` and the two-series assumption in `SeriesBanner.astro` stay as they are (row E4's
   "Not done" list).
8. **Agents never sign in to the admin, never edit a term and never run the model-change script**
   (Principles II and V, `CLAUDE.md` "Content").

## Clarifications

### Decisions made in specify (open to clarify)

- **A missing term or blank value (question 1).** With no code value left, a topic whose term is missing or
  whose label is blank shows the sentence-case label made from its address, as a free-form topic does today
  ("Healthcare leadership" for `healthcare-leadership`). A blank or missing description shows no description:
  the banner and the series card leave out the description paragraph (no empty paragraph), and the page's
  description is the generic one a free-form topic page uses today, "Posts on <name in lower case>.", for a
  series page as well as a topic page. Reason: it is the rule free-form topics already follow, it needs no new
  wording, and Principle V says a template leaves out a missing value and renders the rest.
- **The automatic-label rule (question 2).** The rule stays, simplified: a label that is blank or exactly
  equal to the automatic title-cased label shows as the sentence-case label made from the address; any other
  label shows as written. It now applies the same way to every topic, controlled or free-form, and there is no
  code name to fall back to. Reason: dropping the rule would change visible names on production at merge (a
  free-form "Cloud Cost" would show as "Cloud Cost" instead of "Cloud cost"), which the constraints forbid; for
  "Drift" and "Convergence" both readings give the same word, so their pages do not change. The known limit
  shrinks: a label deliberately written as the automatic words shows in sentence case, which differs only for
  addresses of two or more words. Alternative for clarify: drop the rule and show every label as written, after
  Don edits the free-form labels he wants kept in sentence case (a content step before merge, and a visible
  change for any he misses).
- **Confirming production (question 3).** There is no check an agent can run against production (Context 5).
  Before approving the pull request, Don runs one read-only command that reads the Category terms of the
  production content database and reports, for each of the six controlled addresses, whether the name and
  description the site will show after this change equal today's wording; it ends with a single pass or fail.
  The same command run against the preview database checks the preview. The pull request body gives the command
  in full.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The term is the only place a topic's wording lives (Priority: P1)

Don edits any topic's label or description in the admin and the site shows it. There is no second copy of the
wording in the code, so nobody has to keep two places in step and no code value can override his edit.

**Why this priority**: It is the point of stage 3 and finishes item E4.

**Independent Test**: In the seeded test site, every topic name and description on every page comes from the
fixture's terms; searching the code for any of the six names or descriptions finds none outside tests, specs
and the fixture.

**Acceptance Scenarios**:

1. **Given** the fixture term `compliant-data` has an edited label and description, **When** a visitor opens a
   post with that topic and `/writing/topics/compliant-data/`, **Then** the pill, banner heading, page title,
   banner description and page description show the term's wording.
2. **Given** the fixture term `drift` has the label "Drift" (equal to its automatic label) and a description,
   **When** a visitor opens `/writing/drift/`, a post in Drift, the writing landing and the home page, **Then**
   each shows "Drift" and the term's description where it shows them today.
3. **Given** the repository after the change, **When** someone reads `src/config/topics.ts`, **Then** a topic
   entry holds its address, colour and, for a series, the series flag, and no name or description.

---

### User Story 2 - Production looks the same on merge (Priority: P1)

The change is deployed to production, where the six controlled terms hold Don's wording. Every visitor sees
the same names and descriptions as before the merge.

**Why this priority**: The constraint on this stage. A wrong or missing term would otherwise show a changed name
the moment the code values go.

**Independent Test**: Seed the fixture terms with today's wording for the controlled topics; every topic name
and description on every page in the sitemap equals what `origin/main` draws for the same seed. Before
approval, Don's read-only check passes on production.

**Acceptance Scenarios**:

1. **Given** each controlled term holds today's code wording (the table in Assumptions), **When** the change is
   deployed, **Then** every page that shows a controlled topic shows the same name and description as before.
2. **Given** a free-form Category with an automatic title-cased label such as "Cloud Cost" and no description,
   **When** a visitor opens its topic page, **Then** it shows "Cloud cost" and the description "Posts on cloud
   cost.", as today.
3. **Given** Don runs the confirmation command against production, **When** any of the six controlled terms is
   missing, or would show a name or description different from today's, **Then** the command names that topic
   and what it would show, and ends with a fail.

---

### User Story 3 - A topic with no wording still draws (Priority: P2)

A controlled topic whose term is missing, or whose label or description is blank, still has its page and its
pills, with a plain name and no description, and never fails a page.

**Why this priority**: Principle V; it covers a deleted term or an emptied field, which no check before
publishing catches.

**Independent Test**: In the seeded site, the fixture has no term for one controlled topic and a blank
description on another topic and on one series; each page draws with the address-made name and without an
empty description paragraph.

**Acceptance Scenarios**:

1. **Given** no term exists for `healthcare-leadership`, **When** a visitor opens
   `/writing/topics/healthcare-leadership/`, **Then** the page answers, its heading and title read "Healthcare
   leadership", the banner has no description paragraph, and the page description is "Posts on healthcare
   leadership.".
2. **Given** a series term with a blank description, **When** a visitor opens the series page and the writing
   landing, **Then** the series banner and the series card show the name and no description paragraph, and the
   series page description is "Posts on <series name in lower case>.".
3. **Given** a term whose label is only spaces, **When** a page shows that topic, **Then** it shows the
   address-made sentence-case label.

---

### User Story 4 - The docs and row E4 say how topics work now (Priority: P3)

Don reads `docs/writing.md` and `docs/content-model.md` and learns that a Category's label and description are
the only source of a topic's name and description, the one rule for an unedited label, and what still needs
code. Row E4 records stage 3 and is marked done.

**Why this priority**: Docs only, but they are how Don edits topics from now on.

**Independent Test**: Read the two docs and row E4 against the merged code.

**Acceptance Scenarios**:

1. **Given** the merged change, **When** Don reads "Editing a topic's name and description" in
   `docs/writing.md`, **Then** it gives the rule of FR-002, says what a visitor sees for a missing term or blank
   value, states the narrowed known limit, keeps "never change a term's address" and "what still needs code",
   and no longer mentions names or descriptions in `src/config/topics.ts` or the stage 2 steps.
2. **Given** the merged change, **When** anyone reads row E4, **Then** it records stage 3, and says done.

---

### Edge Cases

- **Term missing for a controlled topic**: its topic page and pill still exist (the set of pages is decided by
  code and posts, as today); name and description per FR-003.
- **Label blank or only spaces**: address-made sentence-case label.
- **Label exactly the automatic words** ("Agentic Ai"): address-made sentence-case label ("Agentic ai"). For a
  one-word address the two are the same word.
- **Label differing from the automatic words only in case or spacing** ("Agentic AI"): counts as edited and
  shows as written, as in stage 1.
- **Description blank or only spaces**: no description paragraph; generic page description.
- **Very long label or description**: wraps, no truncation, reflows at 320 CSS px.
- **Markup characters in a label or description**: shown as text, never as markup.
- **Don changes a term's address**: unchanged from stage 1; the topic becomes free-form at the new address and
  the docs tell him not to.
- **The term read fails**: the page fails as a failed post read does, as in stage 1; never a page with silently
  wrong names.
- **Draft and preview views**: as in stage 1; term edits have no draft state.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The site's code MUST hold no topic or series name or description. A topic entry keeps its address,
  colour and series flag, and the series keep their order and pictures; nothing else reads a name or
  description from code, including the series cards' second fallback and the name copied into each post's topic
  list.
- **FR-002**: Every place listed in stage 1 (pills, series marker, topic and series banner headings, topic and
  series page titles, series cards and their "Read" links, the series banner's "Read <other>" link, the "More
  in" link on a post, the home page's Recent writing links) MUST show the term's label, unless the term is
  missing, the label is blank after trimming, or the label exactly equals the automatic label (each
  hyphen-separated word of the address with its first letter upper-cased, joined by spaces); in those cases it
  MUST show the sentence-case label made from the address (hyphens to spaces, first letter upper-cased). The
  rule is the same for controlled and free-form topics.
- **FR-003**: Every place that shows a description (topic and series banners, series cards, topic and series
  page descriptions with today's "(page n)" suffix) MUST show the term's description when it is not blank after
  trimming. When it is blank or the term is missing, the banners and the series cards MUST leave out the
  description paragraph entirely, and the topic and series page descriptions MUST be "Posts on <shown name in
  lower case>." with the same "(page n)" suffix.
- **FR-004**: Colour, the series flag, the series picture and the order of the series MUST stay in code, and a
  term edit MUST NOT change any of them.
- **FR-005**: The set of topic pages, series pages, sitemap addresses, post-to-topic matching, cache tags and
  cache lifetimes MUST be unchanged from `origin/main`. A controlled topic with no posts or no term still has its
  page.
- **FR-006**: With the controlled terms holding today's wording (the table in Assumptions) and free-form terms as
  they are, every name and description a visitor sees MUST be identical to `origin/main`'s output.
- **FR-007**: The fixture seed MUST give the tests one case each of: a controlled topic with an edited label and
  description; a series with its automatic-equal label and a description; a controlled topic with the automatic
  label (shows sentence case); a controlled topic with no term; a blank description on a controlled topic and on
  a series; a free-form term with an edited label and description; and a free-form term with the automatic
  label. Tests that pin a controlled topic's code wording MUST instead read the fixture's term wording or the
  shown result.
- **FR-008**: Labels and descriptions MUST be shown as plain text, escaped, never as markup.
- **FR-009**: Pages whose topic wording or description paragraph changes in any case above MUST meet WCAG 2.2
  AA: the banner heading stays the page's one `h1`, no empty paragraph is left in place of a description, pill
  and marker colours are unchanged, long names wrap at 320 CSS px without horizontal scrolling, and every link's
  accessible name is its visible text.
- **FR-010**: The pull request MUST give Don one read-only command, written out in full, that reads the Category
  terms of a named content database (production, or the preview) and, for each of the six controlled addresses,
  prints the name and description the site will show after this change under FR-002 and FR-003, compares them
  with the wording in the table in Assumptions, and ends with one overall pass or fail. It MUST NOT write to the
  database, MUST NOT print a secret, and MUST need nothing Don does not already hold. Don runs it against
  production before approving; a fail means he corrects the term in the admin and runs it again, and no code
  changes.
- **FR-011**: `docs/writing.md` "Editing a topic's name and description" and `docs/content-model.md` MUST state
  the rule of FR-002 and FR-003, that the term is the only source of a topic's name and description, what still
  needs code, and that a term's address must not change; MUST replace the known-limit paragraph with the
  narrowed limit (a label deliberately written as the automatic words shows in sentence case); and MUST drop the
  stage 2 steps, the wording table and every mention of fallback names or descriptions in
  `src/config/topics.ts`.
- **FR-012**: Row E4 of `docs/complexity-review.md` MUST record what stage 3 did, the checks Don ran, and,
  provided nothing remains open, mark the item done. The "Not done" list of stage 1 (the hand-written series
  lists and the two-series assumption) MUST stay recorded as out of E4's scope.
- **FR-013**: The content model baseline (`seed/seed.json`) and the content types MUST NOT change, and no step
  of this item needs `scripts/operations/model-change.ts`.

### Key Entities

- **Category term** (EmDash built-in): address (the topic's identity and URL segment), label, description,
  optional parent. Edited by Don in the admin. The only source of a topic's name and description.
- **Topic setting** (code): address, colour, series flag, series order; the series picture beside it. No
  wording.
- **Topic as shown**: the address, the name and description by FR-002 and FR-003, the colour, and whether it is
  a series or free-form.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 0 topic names and 0 topic descriptions remain in the site's code (`src/`), counted by searching for
  each of the six names (other than the one-word "Drift" and "Convergence") and each of the six descriptions.
- **SC-002**: With the fixture's controlled terms holding today's wording, every topic name and description on
  every page in the sitemap is identical to `origin/main`'s output (0 differences).
- **SC-003**: Don's confirmation command reports pass for all 6 controlled topics on production and on the
  preview before he approves.
- **SC-004**: After the merge, a visitor on production sees 0 changed topic names or descriptions.
- **SC-005**: Every changed page passes the existing accessibility, HTML validity and content security policy
  checks with no new exception.
- **SC-006**: No step of this item needs a model change or an admin edit by an agent; Don's only step is the
  read-only command (and a term correction in the admin if it fails).

## Assumptions

- **Today's wording**, from `src/config/topics.ts` at `4b9ce2f2`, which the confirmation command compares
  against and which Don reports he set in stage 2:

  | Address | Name | Description |
  |---|---|---|
  | `compliant-data` | High-compliance data and integration | Moving and protecting data where the rules are strict: integration patterns, audit trails and the trade-offs that regulated systems force. |
  | `technology-teams` | High-performing technology teams | What makes a technology team effective over years, not sprints: how they decide, how they hand work over and how they keep learning. |
  | `agentic-ai` | Agentic AI in legacy environments | Putting AI agents to work next to systems that nobody wants to touch: where they help, where they get in the way and how to keep them safe. |
  | `healthcare-leadership` | Healthcare technology leadership | Leading technology in healthcare: working with clinicians, earning trust and delivering change in organisations that cannot stop. |
  | `drift` | Drift | Hands-on exploration of emerging technology: trying new tools, building real projects and writing up what worked and what didn't. |
  | `convergence` | Convergence | Systems leadership: how to create alignment, work through complexity and lead change when the path forward isn't clear. |

- **Don's report of stage 2 is taken as the starting point**, and FR-010's command confirms it before approval.
  If the command fails on production, Don corrects the term in the admin; the code is not changed to suit.
- **Agent permissions.** The production check is Don's because an agent cannot read production's terms
  (Context 5). The preview check can be done on this branch's preview, which reads the preview database and
  shows the terms' wording once the code values are gone; it is a `[PREVIEW-CHECK]` item.
- **Visible change**: none on production at merge, given the terms as Don set them. A visible difference arises
  only in the degenerate cases of User Story 3 (missing term, blank value), which the fixture exercises and which
  meet WCAG 2.2 AA (FR-009).
- **No new cost** (Principle VIII): the term read already happens per page draw since stage 1, and a cached
  view reads no database.
- **Hand-written series lists stay**: generalising `SeriesIntro.astro`, `RecentWriting.astro` and
  `SeriesBanner.astro` for a third series is not part of E4 and stays a follow-up.
