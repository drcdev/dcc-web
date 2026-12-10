---

description: "Tasks for 058 Read the SEO panel, PR A (stage 1)"
---

# Tasks: Read the SEO panel (PR A, stage 1)

**Input**: `specs/058-seo-panel-read/plan.md`, `specs/058-seo-panel-read/spec.md`

**Scope**: PR A only (plan, "Delivery"). Stage 2 (Don's move of descriptions in the admin) and stage 3 (field removal, PR B) are not in this run; see the closing marker task. No task signs in to the admin, edits content or runs a model change. No task runs the full `pnpm run verify`; each phase ends with the targeted tests and `verify:quick` under `scripts/run-guarded.sh` (CLAUDE.md, Local toolchain).

**Tests**: Principle I. Each test task names its layer, is written first and is seen to fail before the code it covers. Docs tasks carry `no behaviour: n/a`.

## Format: `[ID] [P?] [Story] Description`

Stories: US1 = panel values reach the head (spec story 1); US2 = noindex or other-canonical entry leaves the sitemap (story 2). Stories 3 and 4 are stages 2 and 3 (marker task).

## Phase 1: Panel helpers and image lookup (foundation, FR-001 to FR-006)

**Purpose**: pure, mock-tested building blocks. Nothing is wired in yet, so the tree stays green.

- [X] T001 [P] Write failing tests [layer: unit] in `tests/unit/cms/seo-panel.test.ts` (new) for `toSeoPanel` (trim, empty means unset, `noIndex` true only when `true`, no row means empty panel), canonical resolution (absolute, root-relative, bare path; unparseable or non-http(s) treated as unset), the own-address comparison (full URL after resolution, trailing slash added to path, query and fragment kept, apex host is another address; own addresses are a page's `path`, `/writing/<slug>/`, `/projects/<slug>/`) and the per-collection fallback order from plan "Head metadata rules".
- [X] T002 [P] Write failing tests [layer: unit] in `tests/unit/cms/share-image.test.ts` (new; mock `emdash` and `emdash/runtime` as the `media-sizes` tests do) for the panel image lookup: `/_emdash/api/media/file/<storageKey>` form, bare media id, missing record, record with no stored size, external address (all fall back as if empty), alt text (record alt, else entry title), read error throws.
- [X] T003 Implement `src/lib/cms/seo-panel.ts` (new): `toSeoPanel()` using `getContentSeo` from `emdash`, canonical and own-address helpers, the head-resolution function per collection from plan "Head metadata rules"; make T001 pass.
- [X] T004 Implement `src/lib/cms/share-image.ts` (new): panel image lookup through `MediaRepository` (`findIdsByStorageKeys`, `findById`) sized to a 1200 px JPEG with `getImage` (plan Decision 3); make T002 pass.
- [X] T005 Run `tests/unit/cms/seo-panel.test.ts` and `tests/unit/cms/share-image.test.ts`, then `pnpm run verify:quick`, under the guard; fix until green.

## Phase 2: Readers carry the panel (FR-001, FR-007)

**Purpose**: posts, pages and projects expose the panel and their content id; unused by layouts yet.

- [X] T006 [P] [US1] Write failing tests [layer: unit] in `tests/unit/cms/pages.test.ts` for `getPageByPath`: after the list read on `path` it calls `getEmDashEntry("pages", <content id>)`, maps the panel and content id onto `PageView`, merges both reads' cache tags, answers not-found on a null second read, throws on an error.
- [X] T007 [P] [US1] Write failing tests [layer: unit] in `tests/unit/cms/posts.test.ts` and `tests/unit/cms/projects.test.ts` that the post and project views carry the normalised panel and the entry's content id (`data.id`) and that the summaries used by the sitemap carry the content id; an entry with no panel row yields an empty panel.
- [X] T008 [US1] Implement the second single-entry read and panel and content id on `PageView` in `src/lib/cms/pages.ts`; make T006 pass.
- [X] T009 [P] [US1] Add panel and content id to the post view and summaries in `src/lib/cms/posts.ts` and to the project view and summaries in `src/lib/cms/projects.ts`; make T007 pass.
- [X] T010 Run the three reader test files, then `pnpm run verify:quick`, under the guard; fix until green.

## Phase 3: Layouts draw the panel (US1, FR-001 to FR-006, FR-008, FR-022)

**Goal**: with a panel field set, the head uses it; with it empty, the head is unchanged.

**Independent test**: component tests for each layout with a seeded panel and an empty panel.

- [x] T011 [P] [US1] Write failing tests [layer: unit/component] in `tests/component/Seo.test.ts` that `Seo.astro` given a full canonical address through `canonicalPath` emits it for the canonical link and `og:url`.
- [x] T012 [P] [US1] Write failing tests [layer: component] in `tests/component/PageLayout.test.ts`, `tests/component/project/ProjectLayout.test.ts` and `tests/component/post/PostLayout.test.ts`: panel title (with " · Don Coleman" suffix, `h1` unchanged), description, image with alt, canonical and `og:url`, noindex; empty panel gives today's output; a panel cannot remove the draft, signed-preview or preview-environment `noindex`; page preview keeps `canonicalPath = page.path` unless the panel names one; a bad panel value (whitespace, unparseable canonical, missing picture) falls back without failing.
- [x] T013 [US1] Wire the panel into `src/layouts/PostLayout.astro`, `src/layouts/PageLayout.astro` and `src/layouts/ProjectLayout.astro` through `src/lib/cms/seo-panel.ts` and `src/lib/cms/share-image.ts` (home template keeps its site-name title unless the panel sets one); update the doc comment in `src/components/Seo.astro` (full address accepted). Make T011 and T012 pass.
- [x] T014 Run the component tests for the three layouts and Seo, plus the existing head tests, then `pnpm run verify:quick`, under the guard; fix until green.

## Phase 4: Seeded panel values and head proof (US1, FR-019 stage-1 part)

**Purpose**: the seeded server proves EmDash's single-entry read carries the panel. Seeding is by a fixture-only route (plan Decision 1); no admin, no agent edit of real content.

- [x] T015 [US1] Write failing tests first. [layer: unit] in `tests/unit/site/fixture-site-content.test.ts`, `tests/unit/site/prerender.test.ts` and `tests/build/production-build.test.ts` (existing rows gain `seo-panel`: copied into the fixture site, absent from a production or preview build). [layer: e2e (seeded), reason: only the running site shows the real read] new rows in `tests/e2e/seo-seeded.spec.ts` for one post (panel title, description, image), one page (panel description, canonical naming its own path) and one project (panel title): the served head carries the panel values and the `h1` is the entry title; noindex entries of each collection carry robots `noindex`. Choose entries whose head metadata is not pinned elsewhere, or update that pin in the same task. Every other entry keeps an empty panel.
- [x] T016 [US1] Implement `tests/fixtures/server/seo-panel.ts` (new): `POST /seo-panel/` calling `handleContentUpdate(db, collection, id, { seo })` (from `emdash`, `getDb()` from `emdash/runtime`) for the fixed fixture entries, idempotent, covering the panel values of T015 plus, for Phase 5, one noindex entry per collection and the other-canonical entries (one on this site, one on another host, across the three collections); copy it in `scripts/build-fixture-site.ts` as `media-record.ts` is; call it in `tests/e2e/fixture-seed.setup.ts` after seeding on both the fresh-seed and the 409 reused-server paths. Confirm a `seo`-only update leaves a published entry published with no draft revision (plan Risks). Make T015 pass.
- [x] T017 Run the three unit files and the `e2e` project spec `tests/e2e/seo-seeded.spec.ts` against the seeded server on 4321 under the guard (never in parallel with another Playwright run, per the port note), then `pnpm run verify:quick`; fix until green. Existing sitemap rows stay green here because no entry has left the sitemap yet.

## Phase 5: Sitemap leaves out noindex and other-canonical entries (US2, FR-009 to FR-012, FR-022)

**Goal**: one read of `_emdash_seo` per sitemap render; entries marked noindex or with a canonical naming another address are absent; everything else listed.

**Independent test**: sitemap unit tests with the reader mocked, plus the seeded `/sitemap.xml` rows.

- [x] T018 [P] [US2] Write failing tests [layer: unit] in `tests/unit/cms/seo-panel.test.ts` for `readSitemapExclusions()` (one query on `_emdash_seo` selecting `collection`, `content_id`, `seo_canonical`, `seo_no_index` for `pages`, `posts`, `projects`; row mapping; a thrown read propagates).
- [x] T019 [P] [US2] Write failing tests [layer: unit] in `tests/unit/site/sitemap.test.ts` (reader mocked): noindex entries and other-canonical entries are left out, an own-canonical page stays listed, every other address stays, a failed read gives the never-cached 503, tags `pages`, `posts`, `projects` and lifetime unchanged.
- [x] T020 [US2] Write failing rows [layer: e2e (seeded), reason: only the real table shows the query matches it, the F5 guard] in `tests/e2e/seo-seeded.spec.ts`: `/sitemap.xml` lacks the noindex and other-canonical entries (this site and another host) and keeps the own-canonical page; a noindex post is still in `/writing/all/`, its topic page, the feed and the home page where it was (FR-012). The per-sitemap-address loop is unchanged.
- [x] T021 [US2] Implement `readSitemapExclusions()` in `src/lib/cms/seo-panel.ts` (via `getDb()` from `emdash/runtime`; header names F5) and apply it in `src/lib/cms/sitemap.ts`, matching rows to listed entries by content id; make T018 to T020 pass.
- [x] T022 [US2] Move every address that left the sitemap into `OUTSIDE_SITEMAP` in `tests/e2e/addresses.ts` so the axe and HTML scans keep them (guard test comparing the lists stays green); update the address count in `docs/testing.md` if it changes.
- [x] T023 Run `tests/unit/cms/seo-panel.test.ts`, `tests/unit/site/sitemap.test.ts`, the guard test for `tests/e2e/addresses.ts`, `tests/e2e/seo-seeded.spec.ts` and the axe and HTML scan specs on 4321 under the guard, then `pnpm run verify:quick`; fix until green.

## Phase 6: Docs and the E1 row (FR-020, FR-021, stage-1 wording)

**Purpose**: no behaviour: n/a (docs only), so no test tasks. Wording describes the state after stage 1: the panel is the place, the old fields are still the fallback.

- [x] T024 [P] Update `docs/content-model.md` and `docs/writing.md`: the SEO panel is the place for search title, description, share image, canonical and noindex; the fallbacks per collection; noindex is the panel's and the sitemap omits the entry while listings, feed and home keep it; panel canonical naming another address also leaves the sitemap; type a path in canonical, not the apex host; panel values are not revisioned, so saving a draft of a published entry puts them live; the old description and image fields remain read as fallback for now. no behaviour: n/a (docs).
- [x] T025 Update the E1 row and the "Not yet verified" bullet in `docs/complexity-review.md`: stage 1 done, stage 2 (Don's move) and stage 3 (removal) open, the fourth private-table read of `_emdash_seo` recorded against F5, what was found stale. no behaviour: n/a (docs).
- [x] T026 Run `pnpm run lint:secrets` and `bash scripts/run-guarded.sh 600 bash -c 'pnpm run lint:secrets && pnpm run test:unit'`, then `pnpm run verify:quick` under the guard; commit state must be clean for the orchestrator's changed-paths tier. The full `pnpm run verify` is the orchestrator's, with Don's go-ahead.

## Phase 7: Closing marker (not for an agent in this run)

- [ ] T027 [PREVIEW-CHECK] Not done in this run; left for Don and a later run. Stage 2 (FR-013, FR-014): after PR A is live, Don copies the page and project descriptions into the SEO panel in the admin on the preview database and production. Stage 3 (PR B, FR-015 to FR-018): Don runs `scripts/operations/model-change.ts remove-field` himself, preview first; code, baseline, types and docs follow in the later `/change` run (plan, "Later run (stage 3, PR B)"). Also on the PR A preview, Don opens a page, a post and a project and sees unchanged head metadata (the preview panel is empty), and `/sitemap.xml` lists what production lists. No agent signs in to the admin, edits content or runs a model change; leave this task unticked.

## Dependencies and order

Phase 1 → 2 → 3 → 4 → 5 → 6 → 7. Phase 4 needs the layouts (3); Phase 5 needs the fixture route (4) and the content ids (2). Within a phase, [P] tasks touch different files. MVP is Phases 1 to 4 (story 1); story 2 follows in Phase 5.
