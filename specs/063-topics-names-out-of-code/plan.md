# Implementation Plan: Topic names out of code (item E4, stage 3)

**Branch**: `063-topics-names-out-of-code` | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/063-topics-names-out-of-code/spec.md` (FR-001 to FR-014). Stage 1 is
PR #292 (`specs/062-topics-from-cms`); stage 2 (Don's term edits, preview and production) is done.

## Summary

The Category term becomes the only source of a topic's existence, name and description. `name` and `description`
leave `src/config/topics.ts`; `shownTopic` stops comparing with an automatic label and stops falling back to code or
to a sentence-case label: it returns the term's label and description as stored, or `undefined` when no term has
the address. A whitespace-only label shows the address; a whitespace-only description is left out. Every list that
draws a topic (pill row, post pills, series cards, Recent writing, "Read <other>") skips an address with no term,
the topic and series routes answer not-found for it, and the sitemap reads the terms (and carries their cache tag)
to leave it out. Fixture terms and tests move to the term wording; docs and row E4 are updated and E4 is marked
done. No content-model change, no new cost.

Checked against `origin/main` at `4b9ce2f2` (the branch adds only `spec.md`).

## Technical Context

**Language/Version**: TypeScript (strict), Astro 7, Node from `.nvmrc`

**Primary Dependencies**: EmDash (`getTaxonomyTermsWithCacheHint`, already used by `readTopicTerms`), Tailwind

**Storage**: D1 content database, read only; no schema or model change (`seed/seed.json` untouched)

**Testing**: Vitest (unit; component through the Astro container with its `locals` option), Playwright on the
seeded fixture server

**Target Platform**: one Cloudflare Worker, pages on request behind the edge cache

**Project Type**: web site (Astro + EmDash in one Worker)

**Performance Goals**: unchanged; the sitemap adds one term read per uncached draw (EmDash's request cache dedupes it)

**Constraints**: never fail a page on content (Principle V); a failed term read fails the page as a failed post read
does (stage 1 FR-009); nothing visible changes on production for the controlled topics given Don's terms

**Scale/Scope**: 6 controlled topics, 2 series; about 12 components, 4 routes, the sitemap, 1 fixture seed

## Principles touched

- **I. Tests and the Release Gate.** Each code change starts with a failing test at one primary layer (table under
  "Tests"). Assertions that pinned the removed behaviour (code wording, the automatic-label rule, the sentence-case
  label, the termless `healthcare-leadership` page) are replaced, never deleted without a destination (table under
  "Coverage-preserving moves"). The fixture seed is test data. The fixture's term-reference check in
  `tests/unit/content-model/fixture-seed.test.ts` stays whole, with no exemption. Docs are `no behaviour: n/a (docs)`.
- **II. Human Review.** Agents never sign in to the admin, edit a term or run `scripts/operations/model-change.ts`.
  Don's steps are the preview look before approval and the live look after merge (FR-011), both `[PREVIEW-CHECK]`.
- **III. First-Party Before Custom.** No new capability: the term label and description are EmDash built-ins, the
  read is EmDash's `getTaxonomyTermsWithCacheHint`, purge on term save is EmDash's, components keep reading
  `Astro.locals`, and component tests pass terms through the container's `locals` option (Astro Docs MCP,
  "Container API, `locals` options", checked 2026-12-11). No new package.
- **IV. Architecture.** Pages stay on request and edge-cached; a cached view reads no database. The sitemap gains
  the Category read and its `emdash:taxonomy:category` tag, so a term save purges it like the topic pages. No new
  server group, route or `/api/` endpoint; the injected series routes and their classification in
  `src/config/injected-routes.ts` do not change (a series route with no term answers not-found on request).
- **V. Content in the CMS, Code in Git.** Topic wording is content only; colour, series flag, series picture and
  series order stay in code as topic styling (FR-005). The model is unchanged (FR-014). A missing term, blank label
  or blank description is left out or replaced by the stored address; no template fails on it, and a not-found
  answer replaces a page that would have no `h1`.
- **VIII. Cost Ceiling.** Nothing new is billed. One more D1 read per uncached sitemap draw, inside the free rows.
  Expected monthly cost: $0.
- **IX. Accessible, Fast and Private.** Markup and colours are unchanged; the series banner loses its empty
  description paragraph when the description is blank (today it draws `<p></p>`), the lists lose an empty `<li>`
  for a termless id, and the `h1` is never empty (whitespace label shows the address). Existing axe, reflow,
  HTML-validity and CSP checks cover the changed pages with no new exception (FR-010, SC-005).

## First-party choices

| Capability | First-party option used | Rejected alternatives |
|---|---|---|
| Topic name and description | EmDash term `label` and `description` (stage 1) | Keeping code fallbacks: Don's clarify answer removes them |
| Whether a topic exists | Presence of the Category term in the one `readTopicTerms()` read the route already makes | A code list of "live" topics: duplicates the CMS; `getTerm()` per id: one query each |
| Sitemap leaving out termless addresses | The same `readTopicTerms()` read and its cache hint | Reading `entry.data.terms` from posts: cannot see a controlled topic with no posts |
| Purge on term save | EmDash invalidates `emdash:taxonomy:category` on term PUT and DELETE (verified in stage 1) | Own purge hook |
| Escaping | Astro's default expression escaping; the sitemap writes addresses only | None needed |

## Design

### Topic settings (`src/config/topics.ts`, FR-001, FR-005)

- `Topic` keeps `id`, `colour` and `series?`; `name` and `description` and their six values go. The header comment
  says the wording lives on the Category term.
- `seriesIds`, `seriesRoutePattern`, `pillRowTopics`, `topicHref`, `otherSeries`, `findTopic`, `seriesOf` keep their
  signatures (they key on the address only). `src/config/series-images.ts`, `cache.ts` and `injected-routes.ts` do
  not change.

### The rule (`src/lib/cms/topics.ts`, FR-002 to FR-005, FR-009)

- `shownTopic(id, terms, settings = topics): ShownTopic | undefined`.
  - `term` = first term with `slug === id`; none (or `terms` undefined) gives `undefined`.
  - `name` = `term.label` as stored when `term.label.trim() !== ""`, else `term.slug` as stored.
  - `description` = `term.description` as stored when it is a string and `trim() !== ""`, else `undefined`.
  - `colour`, `series`, `freeForm` from the setting only, as today.
  - Decision: a non-blank label or description is not trimmed ("exactly as stored"); HTML collapses edge spaces in
    text, and trimming would be an invented change.
- `defaultTermLabel` is removed, and `topicLabel` in `src/lib/content/topic-ids.ts` (its only caller is
  `shownTopic`) is removed.
- New: `hasTopicTerm(id, terms): boolean` (a term with that slug exists) and `seriesPageIds(terms, settings = topics)`
  (the series ids, in settings order, that have a term).
- `topicPageIds(posts, settings, terms)` gains `terms`: the non-series settings ids that have a term, then each
  other category a post uses that has a term, sorted. For every address with a term the list is unchanged (FR-006).
- `topicsFromTerms`: `TopicRef.label` is removed (no page reads it; FR-001 removes the copied code name). Colour,
  series and free-form are unchanged; post-to-topic matching (`categoryIds`, `isInTopic`) is unchanged.

### Routes (FR-004, FR-006)

- `readPostListing(context, select)`: `select` now receives `(posts, terms)`, the terms from the read it already
  makes. Order, cache tags and failure handling are unchanged.
- Topic route `src/pages/writing/topics/[topic]/[...page].astro`: `topicPageIds(posts, topics, terms).includes(id)`.
- Series route `src/routes/writing-series.astro`: `seriesPageIds(terms).includes(series)`.
- Writing landing, post page and home page: unchanged reads (they already set `locals.topicTerms`).
- Sitemap `src/lib/cms/sitemap.ts`: `readTopicTerms()` joins the existing `Promise.all` (a rejection throws, so the
  route answers an uncached 5xx as for any other read); series addresses come from `seriesPageIds(terms)`, topic
  addresses from `topicPageIds(posts, topics, terms)`; the term read's tags join the hint. `src/pages/sitemap.xml.ts`
  passes the hint through unchanged.

### Components (FR-002 to FR-004, FR-010)

Every `shownTopic(...)` call handles `undefined`:

| Component | With no term | Blank description |
|---|---|---|
| `TopicPill` | draws nothing | n/a |
| `PostCard`, `LeadStory`, `PostMeta` | filter `orderTopics(post.topics)` by `hasTopicTerm` before the `<li>`, so no empty item | n/a |
| `TopicPillRow` | `pillRowTopics` filtered by `hasTopicTerm` | n/a |
| `SeriesMarker` | draws nothing | n/a |
| `AuthorCard` | the series link falls back to "More of my writing", the existing non-series wording | n/a |
| `SeriesIntro` | the series card is left out; the whole section is left out when neither series has a term; the second fallback to code goes | description paragraph left out |
| `RecentWriting` | the link and its fixed clause for that series are left out ("and" only between two); the paragraph is left out when neither has a term | n/a |
| `SeriesBanner` | own series: throws (unreachable: the route answers not-found first, with the same terms); "Read <other>" link left out | description paragraph left out (today an empty `<p>`) |
| `SeriesPage` | throws (unreachable, as above) | page description is `""` plus the page suffix, as today |
| `TopicBanner`, `TopicPage` | throws (unreachable, as above) | no paragraph; page description "Posts on <name lower-cased>.", as today |

The fixed wording around names ("Series:", "More in", "Read", "Posts on", the Recent writing sentence) stays. The
hand-written series lists in `SeriesIntro`, `RecentWriting` and `SeriesBanner` stay (follow-up).

### Fixture seed (`seed/fixtures.json`, FR-007, FR-008)

| Case (FR-008) | Term | Change |
|---|---|---|
| Controlled topic with today's wording (SC-002) | `agentic-ai` | label "Agentic AI in legacy environments", description today's (was "Agentic Ai", none) |
| Series with today's wording (SC-002) | `drift` | description today's (label "Drift" unchanged) |
| Controlled topic with other wording, `&` escaping | `compliant-data` | unchanged ("Compliant data & integration", description) |
| Series with other wording | `convergence` | unchanged ("Convergence notes", description) |
| Automatic label, controlled, blank description | `technology-teams` | unchanged ("Technology Teams", no description) |
| Automatic label, free-form, blank description | `fixture-cards` | unchanged ("Fixture Cards", no description) |
| Free-form term | `cloud-cost` | unchanged |
| Controlled address with no term | `healthcare-leadership` | stays absent; no post references it |

`agentic-ai` and `drift` carry today's code wording so the seeded assertions that already pin it (for example the
a11y title "Agentic AI in legacy environments, page 2" and `SERIES_NAME = "Drift"`) stay unchanged and prove SC-002:
what `origin/main` draws for that seed is what the branch draws. A series with no term is covered at unit and
component layer, not in the fixture, because both series carry most seeded listings.

The empty-listing probe (`tests/fixtures/server/empty-listing-probe.astro`) draws `TopicPage` for
`technology-teams` instead of `healthcare-leadership` (which now has no page), which also puts a blank-description
banner through the empty-state accessibility scan; `tests/component/cms/empty-listings.test.ts` follows it.

### Shared test data

`tests/helpers/topic-terms.ts` (new) exports `TODAY_TOPIC_TERMS`, the six controlled terms with today's wording (the
spec's Assumptions table), and a `topicLocals` value for the container's `locals`. Component tests that assert
today's names pass it, so their assertions stay as they are. Test data is outside `src/`, so SC-001 still counts 0.

### Docs (FR-012, FR-013)

- `docs/writing.md`, "Editing a topic's name and description": the term is the only source; label and description
  show exactly as stored (a label of only spaces shows the address); a blank description is left out and a topic
  page then says "Posts on <name>."; an address with no Category term is not a topic (its page answers not-found,
  no pill, not in the sitemap or the series lists), so deleting a term removes the topic; never change a term's
  address; what still needs code. Drop the automatic-label rule, the known limit, the stage 2 steps and the table;
  keep a short "how to edit a term now" (Categories screen, Label, Description, save; shows at once, no deploy).
- `docs/content-model.md`: the post-topics bullet (lines 71 to 79), the `category` row (line 277) and "What stays in
  code" (lines 358 to 359) say the same rule and drop the fallback names and descriptions.
- `docs/architecture.md`: the Writing bullet also says the sitemap reads the Category terms and carries their tag.
- `docs/complexity-review.md` row E4: record stage 2 (Don, 11 December 2026) and stage 3 (this change: wording out
  of code, labels as stored, termless addresses not topics, sitemap reads terms), mark it done; the "Not done" list
  (hand-written series lists, two-series assumption) stays recorded as outside E4.

## Tests

Test-first: each row's new or changed assertion is written and seen to fail before the code change.

| What | Layer | File | FR |
|---|---|---|---|
| `shownTopic`: label as stored (including "Agentic Ai", "Agentic AI", "Fixture Cards"), whitespace label shows the slug, no term or `terms` undefined gives `undefined`, description as stored, whitespace description `undefined`, colour/series/freeForm from settings only, first matching term | unit | `tests/unit/cms/topics.test.ts` | 002, 003, 005 |
| `hasTopicTerm`, `seriesPageIds` (order, termless series left out), `topicPageIds` with terms (termless controlled and free-form left out; unchanged list when all have terms) | unit | `tests/unit/cms/topics.test.ts` | 004, 006 |
| `topicsFromTerms` returns no `label`; colour and series unchanged | unit | `tests/unit/cms/topics.test.ts` | 001 |
| A topic entry holds only `id`, `colour`, `series`; no string in `src/` equals one of the six names (other than "Drift" and "Convergence") or descriptions in `TODAY_TOPIC_TERMS` | unit | `tests/unit/content/topics.test.ts` | 001 (SC-001) |
| `readPostListing` passes the read terms to `select` | unit | `tests/unit/cms/post-listing.test.ts` | 004 |
| `getSitemap` leaves out a termless series and controlled topic, lists them when they have terms, carries `emdash:taxonomy:category`, throws when the term read rejects | unit | `tests/unit/site/sitemap.test.ts` | 004, 006 |
| Each component's no-term and blank-description cases (table above), escaping kept | component | `tests/component/post/{TopicPill,TopicPillRow,PostCard,LeadStory,PostMeta,SeriesMarker,AuthorCard,SeriesIntro,SeriesBanner,TopicBanner,TopicSeriesPage}.test.ts`, `tests/component/sections/RecentWriting.test.ts` | 002 to 004, 009, 010 |
| Fixture holds the FR-008 cases (`agentic-ai` and `drift` equal `TODAY_TOPIC_TERMS`; `technology-teams` blank description; `healthcare-leadership` absent; both series present); the term-reference check unchanged | unit | `tests/unit/content-model/fixture-seed.test.ts` | 007, 008 |
| `seed/seed.json` unchanged | existing | `tests/unit/content-model/seed.test.ts` | 014 |
| Seeded pages: `agentic-ai` shows today's name and description; `technology-teams` shows "Technology Teams", no banner paragraph, meta "Posts on technology teams."; `fixture-cards` shows "Fixture Cards"; `/writing/topics/healthcare-leadership/` answers 404 and is in no pill row or post pill | e2e seeded | `tests/e2e/blog-seeded.spec.ts` | 002 to 004, 007 |
| Sitemap expected lists drop `/writing/topics/healthcare-leadership/`; the sitemap carries `emdash:taxonomy:category` (GC3) | e2e seeded | `tests/e2e/chrome-seeded.spec.ts`, `tests/e2e/posts-seeded.spec.ts` | 004, 006 |
| Accessibility, reflow, HTML validity, CSP on the changed pages | existing | `a11y.spec.ts`, `no-js.spec.ts`, HTML-validity | 010 |

### Coverage-preserving moves

| Removed or changed assertion | Why | Where the behaviour is now checked |
|---|---|---|
| `tests/unit/cms/topics.test.ts` "keeps the code name for the title-cased default label", "falls back to the code name for blank…", "uses an edited description… else the code description", "free-form… else the sentence-case label" | behaviour removed (Don's answer) | new `shownTopic` cases: as stored, whitespace label shows the slug, no term `undefined`, blank description `undefined` |
| `defaultTermLabel` test | function removed | "Agentic Ai" shown as stored (`shownTopic`) |
| `tests/unit/content/topic-ids.test.ts` `topicLabel` | function removed | "Fixture Cards" shown as stored (`shownTopic`, seeded `fixture-cards`) |
| `topicsFromTerms` "maps a controlled topic to its settings name and colour", "free-form… with the term's label" | `label` removed | same tests assert colour, series, freeForm; the shown name is the `shownTopic` test |
| `topicPageIds` expected lists without terms | signature gains terms | same expected lists with all terms present, plus termless cases |
| `tests/unit/content/topics.test.ts` "pins the series descriptions" and "gives every topic a name and a description" | wording leaves code | fixture-seed test pins `drift` to `TODAY_TOPIC_TERMS`; seeded series page shows the term description; new "entry holds only id, colour, series" test |
| Component tests asserting code names with no locals (AuthorCard, SeriesIntro, SeriesBanner, SeriesMarker, TopicPill, TopicPillRow, PostCard, PostMeta, LeadStory, RelatedPosts, PostLayout, TopicSeriesPage, RecentWriting, empty-listings) | no locals now means no term | same assertions, rendered with `topicLocals`; the no-locals path gets its own "left out" assertion |
| `blog-seeded.spec.ts` "keeps its default label and shows the code wording" (`agentic-ai`, `technology-teams`, `fixture-cards`) | rule removed | seeded cases above: `agentic-ai` today's wording, the other two as stored |
| `blog-seeded.spec.ts` "healthcare-leadership has no term: its page exists and shows the code wording" | behaviour inverted (FR-004) | same test now expects 404, no pill, not in the sitemap |
| `/writing/topics/healthcare-leadership/` in the sitemap lists (`chrome-seeded.spec.ts`, `posts-seeded.spec.ts`) | behaviour inverted | the exact-list assertions without it (absence is part of the equality) |
| Empty-listing probe and its comparison on `healthcare-leadership` | that page no longer exists | same probe and comparison on `technology-teams` |

## Validation scenarios

1. Seeded: `/writing/topics/agentic-ai/` and `/writing/drift/` show today's names and descriptions (title, `h1`,
   banner, meta description, pills, "Series: Drift", "More in Drift", landing card, home link), identical to
   `origin/main` for the same terms.
2. Seeded: `technology-teams` shows "Technology Teams" with no banner paragraph and meta "Posts on technology
   teams."; `fixture-cards` shows "Fixture Cards"; `compliant-data` and `convergence` show their term wording, `&`
   escaped.
3. Seeded: `/writing/topics/healthcare-leadership/` answers 404; it is in no pill row, post pill or sitemap.
4. Unit and component: a series with no term is left out of the series cards, Recent writing and the other banner's
   link, its address answers not-found, and the sitemap leaves it out.
5. `src/config/topics.ts` holds no name or description; a search of `src/` for the six names and descriptions finds
   none.
6. `/sitemap.xml` carries `emdash:taxonomy:category` beside `pages`, `posts` and `projects`.
7. `[PREVIEW-CHECK]` Before approval, on this branch's preview (preview database), open
   `https://<alias>-dcc-web.drc-dev.workers.dev/writing/`, `…/writing/drift/`, `…/writing/convergence/`,
   `…/writing/topics/compliant-data/`, `…/writing/topics/technology-teams/`, `…/writing/topics/agentic-ai/`,
   `…/writing/topics/healthcare-leadership/` and `…/` (home), with every address written out in full in the PR
   body, and check the names and descriptions are the ones set in stage 2.
8. `[PREVIEW-CHECK]` After merge, open the same pages on production: `https://www.doncoleman.ca/writing/`,
   `https://www.doncoleman.ca/writing/drift/`, `https://www.doncoleman.ca/writing/convergence/`,
   `https://www.doncoleman.ca/writing/topics/compliant-data/`,
   `https://www.doncoleman.ca/writing/topics/technology-teams/`,
   `https://www.doncoleman.ca/writing/topics/agentic-ai/`,
   `https://www.doncoleman.ca/writing/topics/healthcare-leadership/` and `https://www.doncoleman.ca/`. A wrong name
   is corrected in the admin, not in code. No command and no by-eye comparison before merge (FR-011).

## Contract notes (for the PR body)

- A topic exists only if its Category term exists. Name = term label as stored (whitespace-only label shows the
  address); description = term description as stored, left out when blank. No code wording, no automatic-label rule.
- An address with no term: no pill, marker, series card, Recent writing link or "Read <other>" link; its topic or
  series page answers not-found; the sitemap leaves it out.
- Colour, series flag, series picture and series order stay in code, keyed by address; a term's address must not
  change.
- `/sitemap.xml` now carries `emdash:taxonomy:category`; every other page's tags, lifetimes and page sets are
  unchanged for addresses with a term.
- `TopicRef.label` and `Topic.name`/`description` are removed; `shownTopic` may return `undefined`;
  `readPostListing`'s `select` receives the terms.
- No model change; `seed/seed.json` unchanged; the fixture seed changes (`agentic-ai`, `drift`).

## Project Structure

### Documentation (this feature)

```text
specs/063-topics-names-out-of-code/
├── spec.md
├── plan.md      # this file
└── tasks.md     # speckit-tasks
```

### Source Code (repository root)

```text
src/config/topics.ts                     # name and description removed
src/lib/cms/topics.ts                    # shownTopic as stored, hasTopicTerm, seriesPageIds, topicPageIds(terms)
src/lib/content/topic-ids.ts             # topicLabel removed
src/lib/cms/post-listing.ts              # select(posts, terms)
src/lib/cms/sitemap.ts                   # reads terms, leaves out termless addresses, adds the tag
src/routes/writing-series.astro
src/pages/writing/topics/[topic]/[...page].astro
src/components/post/{TopicPill,TopicPillRow,PostCard,LeadStory,PostMeta,SeriesMarker,AuthorCard,SeriesIntro,SeriesBanner,SeriesPage,TopicBanner,TopicPage}.astro
src/components/sections/RecentWriting.astro
seed/fixtures.json
tests/helpers/topic-terms.ts             # new: TODAY_TOPIC_TERMS, topicLocals
tests/fixtures/server/empty-listing-probe.astro
docs/{writing,content-model,architecture,complexity-review}.md
```

**Structure Decision**: single Astro project; changes stay in the modules stage 1 created, plus one shared test-data
helper in `tests/helpers/`.

## Decisions made in planning

1. Non-blank labels and descriptions are shown untrimmed, exactly as stored; only whitespace-only counts as blank.
2. `shownTopic` returns `undefined` for a termless address; each caller leaves the topic out. Page-level components
   (`TopicBanner`, `TopicPage`, `SeriesBanner`, `SeriesPage`) throw for it, which is unreachable because their
   routes answer not-found from the same terms first.
3. Lists filter termless ids before the `<li>` so no empty list item is left (FR-010).
4. `SeriesIntro` and `RecentWriting` leave out a termless series; with neither series, the section or paragraph is
   left out. Their fixed wording stays as it is (the two-series sentence is a known follow-up).
5. `AuthorCard` for a post whose series has no term shows "More of my writing", the existing non-series link.
6. `TopicRef.label` and `topicLabel` are removed, not kept as unused code.
7. The fixture gives `agentic-ai` and `drift` today's wording (SC-002 by unchanged seeded literals) and keeps
   `technology-teams` and `fixture-cards` as automatic labels with blank descriptions; no series is made termless in
   the fixture.
8. The empty-listing probe moves from `healthcare-leadership` to `technology-teams`.
9. `readPostListing`'s `select` takes the terms as a second argument rather than each route reading them again.
10. The SC-001 search is a unit test reading `TODAY_TOPIC_TERMS`, so the wording appears only in test data.

## Risks

- Many component tests rendered without locals and will fail at once when `shownTopic` returns `undefined`.
  Mitigation: add `tests/helpers/topic-terms.ts` and pass `topicLocals` first, then change the code.
- The seeded sitemap and pill-row lists hard-code `healthcare-leadership`; any missed list fails the gate.
  Mitigation: `rg healthcare-leadership tests` after the fixture task; run the seeded specs before the gate.
- Production: a Category still carrying an automatic label shows it as stored, and a deleted term 404s its page. Don
  states neither exists; his post-merge look is the check, and a fix is an admin edit.

## Follow-ups (not in this PR)

- Generalise `SeriesIntro`, `RecentWriting` and `SeriesBanner`'s "Read <other>" for a third series (row E4 "Not
  done", outside E4).
