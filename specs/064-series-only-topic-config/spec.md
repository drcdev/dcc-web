# Feature Specification: Series-only topic settings

**Feature Branch**: `064-series-only-topic-config`

**Created**: 2026-12-11

**Status**: Draft

**Input**: Follow-up to row E4 of `docs/complexity-review.md` (done in PRs #292 and #293; records in
`specs/062-topics-from-cms` and `specs/063-topics-names-out-of-code`). A topic's name and description come only
from its Category term in EmDash, shown exactly as stored, and an address with no term is not a topic. On
12 December 2026 Don changed the production Category address `healthcare-leadership` to `healthtech-leadership`
in the admin. Because colour and pill-row membership are keyed by address in code, the renamed topic lost its
mist colour and its place in the pill row, and `/writing/topics/healthcare-leadership/` now answers not found.
Don's decision, in his words: "hard code only the drift and convergence colors. all other categoryies should use
mist like healthcare-leadership does." Code keeps only the two series; every other Category is a plain topic in
mist; the pill row comes from the Category terms; renaming or re-addressing a plain Category needs no code; the
old address is redirected; fixture, tests and docs follow. Agents never sign in to the admin or edit content; no
content-model change is expected; the preview database may still hold `healthcare-leadership`, so the site must
work with either address present.

## Context and fixed decisions

Each claim was checked against the tree at `origin/main` `b6db5d5f` (the merge of PR #293).

1. **What code holds today.** `src/config/topics.ts` lists six topics, each with an address and a colour:
   `compliant-data` (rust), `technology-teams` (sand), `agentic-ai` (mauve), `healthcare-leadership` (mist),
   `drift` (lavender, series) and `convergence` (sage, series). The claim in the input is correct.
2. **Two kinds of plain topic today.** A Category whose address is in that list is "controlled" and takes the
   list's colour; any other Category is "free-form" and is drawn in the neutral **dusk** style (a dusk pill and
   a dusk banner, marked `data-free-form`), and a text-only post card takes no topic-coloured border from it.
   So `healthtech-leadership` on production is now drawn as a dusk free-form topic, not in mist.
3. **The pill row today.** It is drawn on the writing landing page (`/writing/`) and on the all-posts pages
   (`/writing/all/` and its later pages), from the four non-series listed topics, in list order, each only if
   its Category term exists. A topic with no posts is in the row. "All posts" follows as a plain link. The claim
   in the input is correct.
4. **Topic pages today.** A topic page exists for every listed non-series topic that has a term, with or without
   posts, and for every other Category a published post uses that has a term; the sitemap lists the same set.
   With no `healthcare-leadership` term on production, that address answers not found, as the input says (the
   production state itself is Don's report; agents cannot read production).
5. **Series settings.** The series flag, colour and order (list order) live in `src/config/topics.ts`; the
   series pictures live in `src/config/series-images.ts`, not in the topics file; the series routes are injected
   per series id at build, and the reserved addresses and cache rules read the same series list. All of this
   stays.
6. **Palette styles that become unused.** `src/components/post/topic-styles.ts` holds styles for rust, sage,
   lavender, mist, mauve, sand and dusk. Only the topic pills, markers, banners and card borders read it. After
   this change only lavender, sage and mist are read there; the rust, sand, mauve and dusk entries go. The
   palette tokens themselves stay in the site's styles, where other components use them.
7. **Stale wording.** The header comment of `src/config/topics.ts` still says a post schema accepts only listed
   ids and that a near-miss id fails the build; posts are in EmDash and no such check exists. It goes with the
   list.
8. **Categories are on posts and projects.** The Category taxonomy is used by both collections. A topic's posts
   are the published posts in that Category; projects do not make a topic.
9. **No content-model change.** Term address, label and description are EmDash built-ins. `seed/seed.json` and
   the content types do not change. The fixture seed (`seed/fixtures.json`) is test content and may change.
10. **Where to record it.** Row E4 of `docs/complexity-review.md` already carries a "Not done, outside E4" note,
    so a short dated sentence about this follow-up fits at the end of that row.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Every plain topic is drawn in mist (Priority: P1)

A reader sees every topic that is not Drift or Convergence in the same mist colour: its pill on a card, a lead
story or a post, its banner on its topic page, and the border of a text-only card whose main topic it is. This
holds for any Category address, including one Don has just created or renamed.

**Why this priority**: It restores the renamed `healthtech-leadership` topic to its colour and is Don's stated
decision.

**Independent Test**: Draw a pill and a banner for a Category address that no code mentions and see the mist
styles; draw one for `drift` and see lavender.

**Acceptance Scenarios**:

1. **Given** a Category term `healthtech-leadership` exists, **When** a post in it is shown, **Then** its pill
   links to `/writing/topics/healthtech-leadership/`, shows the term's label as stored and uses the mist pill.
2. **Given** any Category term whose address is not `drift` or `convergence` (for example `cloud-cost`),
   **When** its topic page is shown, **Then** the banner uses the mist banner style and no element is marked as
   free-form.
3. **Given** a post in `drift`, **When** it is shown, **Then** its series marker and banner keep lavender, and a
   post in `convergence` keeps sage.
4. **Given** a text-only post whose only topics are plain, **When** its card is shown, **Then** the card's
   border is the mist border.

---

### User Story 2 - The pill row comes from the CMS (Priority: P1)

A reader on the writing landing page or an all-posts page sees one pill for each plain topic Don keeps in the
CMS, then "All posts". When Don adds, renames or re-addresses a plain Category in the admin, the row follows
without a code change.

**Why this priority**: The renamed topic dropped out of the row; without this, every future rename does the
same.

**Independent Test**: Draw the row with a set of terms that includes an address no code mentions and one series
address, and check the pills, their order and their names.

**Acceptance Scenarios**:

1. **Given** Category terms `drift`, `convergence`, `agentic-ai`, `cloud-cost` and `healthtech-leadership`, each
   with published posts, **When** the landing page is shown, **Then** the row holds pills for `agentic-ai`,
   `cloud-cost` and `healthtech-leadership` only, in the order FR-006 sets, followed by "All posts".
2. **Given** the preview database still holds `healthcare-leadership` and not `healthtech-leadership`, **When**
   the landing page is shown there, **Then** the row holds a pill for `healthcare-leadership` in mist, and the
   page draws without error.
3. **Given** a plain Category with no published post, **When** the row is drawn, **Then** it follows FR-007.

---

### User Story 3 - The old address still reaches the topic (Priority: P2)

A reader or search engine that follows `/writing/topics/healthcare-leadership/` reaches the renamed topic.

**Why this priority**: The address was public until 12 December 2026 and is in search indexes and old links.

**Independent Test**: Request the old address on the built site and check the answer.

**Acceptance Scenarios**:

1. **Given** FR-010 is accepted, **When** `/writing/topics/healthcare-leadership/` is requested, **Then** the
   answer is a 301 to `/writing/topics/healthtech-leadership/`.

---

### User Story 4 - Docs say what code still holds (Priority: P3)

Don reads `docs/writing.md` and `docs/content-model.md` and learns that he can add, rename or re-address a plain
Category in the admin with no code change, and that a new series still needs code.

**Why this priority**: The docs today tell him a listed address must not change.

**Independent Test**: Read the three docs and find no mention of controlled or free-form plain topics, of the
six-topic list, or of a rule against changing a plain topic's address.

**Acceptance Scenarios**:

1. **Given** the change is merged, **When** Don reads `docs/writing.md` on topics, **Then** it says plain topics
   are any Category, all drawn in mist, and that renaming an address breaks old links unless a redirect is added.

### Edge Cases

- A Category used only by projects, with no post: it is a plain topic like any other (FR-007 decides whether it
  appears in the row); its topic page lists no posts.
- A Category whose address is `drift` or `convergence` but whose term is missing: that series is shown nowhere,
  as today.
- A series term renamed in the admin to another address: the series is lost (no page, no marker) and the new
  address becomes a plain mist topic; a new series needs code (FR-009).
- Both `healthcare-leadership` and `healthtech-leadership` exist (a copy of production in a preview with the old
  term left in): both are plain mist topics; if FR-010 is accepted, the old address redirects and its own topic
  page is not reachable.
- A post with several plain topics: each pill is mist; its card border is mist.
- A term whose label is only spaces: it shows its address, as today (spec 063).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The topic settings in code MUST hold only the two series, `drift` (lavender) and `convergence`
  (sage), with their series flag, colour and order. The series pictures, the build-time series routes, the
  reserved addresses and the series cache rules MUST keep working from that list.
- **FR-002**: Every Category term whose address is not a series MUST be a plain topic, whatever its address, and
  MUST be drawn in mist: its pill, its topic page banner, and the border of a text-only card or lead story whose
  main topic it is.
- **FR-003**: There MUST be no distinction left between controlled and free-form plain topics: no list of plain
  topics in code, no neutral free-form style, no free-form flag or marker in the markup, and no palette style,
  type member or check that only served them. The rust, sand, mauve and dusk topic styles MUST be removed; the
  palette tokens stay.
- **FR-004**: A post's main topic, which colours a text-only card's border, MUST be its series if it has one,
  else its first Category that has a term.
- **FR-005**: The pill row MUST be built from the Category terms read from the CMS: one pill per term that is not
  a series, each showing the term's label as stored and linking to `/writing/topics/<address>/`, then "All
  posts". It MUST be the same on the landing page and every all-posts page.
- **FR-006**: The pills in the row MUST be in [NEEDS CLARIFICATION: order of the pill row. Options: (A) by label,
  A to Z, case-insensitive (recommended: predictable and needs no settings); (B) by number of published posts,
  most first, ties by label; (C) the order EmDash returns the terms (not set by Don in the admin today).]
- **FR-007**: A plain Category with no published post MUST [NEEDS CLARIFICATION: is a Category with no published
  post in the row? Options: (A) left out of the row; its topic page still answers and says there are no posts yet
  (recommended: any Category Don creates or uses only on projects would otherwise add a dead-end pill); (B) shown
  in the row, as the listed topics are today.]
- **FR-008**: A topic page MUST exist at `/writing/topics/<address>/` for every Category term that is not a series,
  with or without published posts, and the sitemap MUST list the same set. An address with no term MUST stay not
  found, as today.
- **FR-009**: Adding, renaming or re-addressing a plain Category in the admin MUST need no code change. Adding or
  renaming a series MUST still need code (its entry, colour and picture).
- **FR-010**: `/writing/topics/healthcare-leadership/` MUST [NEEDS CLARIFICATION: redirect the old address?
  Options: (A) a permanent (301) redirect to `/writing/topics/healthtech-leadership/` in `src/config/redirects.ts`
  (recommended: keeps old links and search results working; on a preview whose database still holds
  `healthcare-leadership`, that topic's pill then leads through the redirect to a page that preview does not
  have, until the preview term is renamed too); (B) no redirect: the old address stays not found.]
- **FR-011**: The site MUST draw every page without error whether the CMS holds `healthcare-leadership`,
  `healthtech-leadership`, both or neither.
- **FR-012**: Every public page this change touches MUST meet WCAG 2.2 AA: the mist pill text and its fill, and
  the mist banner text and its fill, at least 4.5:1 in light and dark themes; the card border and any
  non-text edge at least 3:1 where it is the only cue; pills keep a visible edge in forced-colours mode; the
  row's pills are in the DOM order they are shown, each named by its visible label, inside the existing
  "Topics" navigation landmark. The existing contrast unit test MUST keep covering the styles that remain.
- **FR-013**: The test fixture and tests MUST follow: test data that stands for today's production terms uses
  `healthtech-leadership`; tests prove that an address no code mentions is drawn in mist and appears in the row,
  and that the row, the pills and the pages need no list of plain topics. Tests that only checked the controlled
  and free-form split are removed or replaced, each removal mapped to where its guarantee now lives.
- **FR-014**: `docs/writing.md`, `docs/content-model.md` and `docs/architecture.md` MUST describe the new rule
  (FR-002, FR-005 to FR-009) and drop every mention of controlled or free-form plain topics and of the six-topic
  list. Row E4 of `docs/complexity-review.md` MUST get one short dated sentence naming this follow-up.
- **FR-015**: There MUST be no content-model change. If planning finds one is needed, the change stops and Don
  runs `scripts/operations/model-change.ts` himself, preview database first.

### Key Entities

- **Series**: one of `drift` and `convergence`, defined in code with its colour, picture and order, and shown only
  when its Category term exists.
- **Plain topic**: any Category term that is not a series; its address, label and description come from the CMS,
  and it is always drawn in mist.
- **Pill row**: the list of plain topics on the writing landing and all-posts pages, followed by "All posts".

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After merge, `healthtech-leadership` is shown in mist on production on every pill, banner and
  text-only card border, and appears in the pill row, with no further code change.
- **SC-002**: The topic settings in code name exactly two topics, both series; no plain topic address appears in
  the site's source outside tests, redirects and fixture data.
- **SC-003**: A Category created or re-addressed in the admin is drawn in mist and handled by the row per FR-006
  and FR-007 within one cache lifetime, with no deploy.
- **SC-004**: Automated accessibility checks pass on the landing page, an all-posts page and a plain topic page,
  and the contrast test reports at least 4.5:1 for every remaining pill and banner pair in both themes.
- **SC-005**: Every page draws without error with either `healthcare-leadership` or `healthtech-leadership`
  present in the CMS.

## Assumptions

- Production holds `healthtech-leadership` and no `healthcare-leadership` term, by Don's report of
  12 December 2026; the preview database may still hold the old address. Agents do not read either database.
- The mist styles stay as they are today (`bg-mist-200` with `text-mist-900`, dark `bg-mist-900` with
  `text-mist-100`); the existing contrast test already proves them, so no new colour is introduced.
- The landing page and all-posts pages already read the published posts, so FR-007's post check, if chosen, needs
  no extra database read per cached view beyond what those pages make today; the plan confirms this.
- The site description in `src/config/blog.ts` names "healthcare leadership" in prose; it is copy, not a topic
  setting, and is out of scope.
- The hand-written series lists in `SeriesIntro.astro` and `RecentWriting.astro` and the two-series assumption in
  `SeriesBanner.astro` stay out of scope, as in row E4.
- `[PREVIEW-CHECK]` items for the plan: the preview's pill row and topic colours, and (if FR-010 is accepted) the
  redirect on the preview.
