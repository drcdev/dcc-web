# Implementation Plan: Serve project stories from EmDash

**Branch**: `056-projects-from-emdash` | **Date**: 2026-12-05 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/056-projects-from-emdash/spec.md` (issue #223, slice 10 of
`docs/emdash-roadmap.md`).

## Summary

Project stories move from MDX files to EmDash. The Projects page and every story page are drawn on
request from published `projects` entries through EmDash's query API, and served from the edge cache with
slice 8's route cache (5 minutes, 1 minute stale), tagged `projects`, which EmDash purges on every publish,
edit, unpublish and tag change. A story is the short form plus one body drawn by the same body component as
posts (`EntryBody.astro`: EmDash's `<PortableText>`, the site's `BlockTable` for tables, picture sizes from
the media record). The build links move from the Build part to the story header. The retired note reads the
`replaced_by` relation through EmDash's `references` option, which returns only a published target. The
home page's Start here project items and the on-request child sitemap read projects too. The six diagrams
are served as the SVG files they are, with their own fonts, and are never resized. Don applies one model
change (the problem-line rule written into the field's label) and the reusable `project-story` section to
the shared preview database and then production, through one guarded round script that also runs the slice
6 migration CLI from `main`'s files; the CLI now places each photo after its part's heading. The switch-over
pull request deletes the project files, schema, validators, parts plugin, story-part components, file
fixtures, `docs/projects.md`, the diagram font script and the tests that only covered them. It depends on
nothing from slice 9. Research: `research.md`.

## Technical Context

**Language/Version**: TypeScript (strict), Astro 7.4.12, Node 24 (`.nvmrc`), Bash for Don's round script

**Primary Dependencies**: `emdash` 1.7.0 and `@emdash-cms/cloudflare` 1.7.0 (query API with `references`,
`<PortableText>`, `<Image>`, Sections library and its API, schema field API, preview tokens, redirect
middleware, route-cache purge), `@astrojs/cloudflare` 14.4.9 (`cacheCloudflare()`, `IMAGES` binding),
`@astrojs/sitemap` 3.7.5, Tailwind CSS. No new package.

**Storage**: D1 `dcc-web-content` (projects, tags, relations, redirects, sections, model), R2
`dcc-web-media` (list pictures, photos, diagrams), Workers Cache (rendered pages). Previews: the shared
preview copies.

**Testing**: Vitest (unit, component, `build`), Playwright on the seeded 4322 server (`sections` project for
request-level and journey tests, plus `a11y`, `visual`, `budget`), a unit-tested stub for Don's round
script, and the post-deploy address comparison with `scripts/site-check`.

**Target Platform**: one Cloudflare Worker on Workers Free (`dcc-web`), `www.doncoleman.ca`; Worker
Previews behind Access.

**Project Type**: web site (Astro with the Cloudflare adapter, EmDash inside it).

**Performance Goals**: the Projects page and the story page meet the mobile budget (LCP ≤ 2.5 s,
CLS < 0.1, JS ≤ 10 KB, total ≤ 150 KB) on the seeded server; a cache hit runs no Worker code; a published
change shows within a minute when the purge succeeds, within 6 minutes in every case; an uncached story or
Projects page makes a fixed number of D1 queries, target at most 10, not yet measured (FR-002b: one
measurement with `EMDASH_QUERY_LOG=1` in tasks Phase 4, recorded in research R1 and the PR; 50 is the
hard limit).

**Constraints**: hash-based CSP with no `'unsafe-inline'`; WCAG 2.2 AA; readable with JavaScript off;
Workers Free (10 ms CPU and 50 D1 queries a request, 100,000 requests a day); 5,000 image transformations
a month; no plugins, no custom blocks, no new site renderer; anonymous visitors get a partial
`locals.emdash` (research R2); slice 9 has not landed.

**Scale/Scope**: 6 real stories (6 list pictures, 6 placed photos, 6 diagrams by hand), about 9 cached pages
purged per publish, sized for 100 projects. Seed: 6 published fixture projects and 1 draft after the
additions in `data-model.md` section 7. About 60 test files deleted, rewritten or trimmed ("Test plan").

## Constitution Check

*GATE: checked before Phase 0 and again after Phase 1. Result: PASS on every principle, with three custom
pieces justified under Principle IV (Complexity Tracking). No interpretation is asked of Don.*

### I. Test-First (NON-NEGOTIABLE) — PASS

Every code and configuration change starts with a failing test at its layer ("Test plan"). Project
behaviour is tested against the seeded server, the integration layer the principle names, with requests
that send no cookies (research R2); the real stories are never test input. The committed baseline change
(the problem label and the section in `seed/seed.json`) is covered by the fixture-seed and seed unit tests.
Don's round script is tested against a stub CLI and a stub API before he runs it. Writing and publishing
the six stories is content and has no test of its own. Schema tests remain only for content still in files
(pages, career, reading paths, assessment).

### II. Automated Release Gate — PASS

The code and configuration pass the full gate in CI before merge. The six stories reach production by
Don's publish, without CI, as the principle allows. The branch preview is behind Access and reads the
shared preview content; the preview crawl passes once the stories are published there (FR-024 step 3). No
check is skipped or weakened: tests that only covered deleted code go with it, the rest are rewritten.

### III. Human Review of Every Change — PASS

The PR needs Don's approval and is opened from `drc-agents`. It opens before Don's rounds so its
preview exists, and auto-merge is armed only after its final push, the reference commit of FR-024 step 6
(tasks Phase 11); the post-merge comparison result goes to the roadmap in a docs-only follow-up PR. Only
Don publishes: the CLI writes drafts
only, the model step changes a label and creates a section and nothing else, and Don runs both. No agent
holds a content token (decision 14).

### IV. First-Party Before Custom — PASS with three justified pieces

Astro Docs MCP was available and used; the pages are named in `research.md`.

| Capability | First-party option used | Custom code, and why the first-party option falls short |
|---|---|---|
| Read projects, tags, drafts | EmDash `getEmDashCollection`, `getEmDashEntry`, `entry.data.terms.tag` | A mapping to the existing view shapes only |
| Retired replacement | EmDash relation field read with `getEmDashEntry(..., { references })` (published targets only) | None beyond dropping a self-reference |
| Render bodies | EmDash `<PortableText>` and built-in blocks | `BlockTable` (exists since slice 6; the built-in table writes an inline `min-width` style the CSP blocks, research R6) |
| Picture sizes in bodies | EmDash stores sizes on fields; the migration and the admin picker store them on blocks | `fillImageSizes` through `getDb()` and the exported `MediaRepository` (exists since PR #246; EmDash's media provider is absent for anonymous visitors) |
| Images | EmDash `<Image>` and image block; Astro `/_image` with the Cloudflare `IMAGES` binding | None; SVG falls through to the original by EmDash's own endpoint (research R7) |
| Cache and purge | Astro route cache, `cacheCloudflare()`, Workers Cache; EmDash's purge on publish | None |
| Draft previews | EmDash signed preview links, `keepDraftsUncached` | `noindex` and the draft notice in the template (EmDash has no helper); the fixture-only preview-link page takes a collection |
| Renamed-project 301 | EmDash redirect middleware | None (routing only) |
| Following a rename on Start here | none: EmDash has no public redirect read API | The slice 8 read of `_emdash_redirects` via `getDb()`, its resolver given the `/projects/` prefix |
| Reusable section | EmDash Sections library; seed `sections` for a new database | A model-step script posts the committed section to the two live databases (the seed runs only on an empty database, research R9) |
| Problem-line rule beside the field | EmDash has no help text for a content field; the label is shown | The rule written into the label; the change is made through EmDash's field API (the CLI cannot change a field, research R8) |
| Sitemap | `@astrojs/sitemap` and the slice 8 on-request child | Project addresses added to `/sitemap-writing.xml`; EmDash's collection sitemap lists no index page and sets no cache tag (research R10) |
| Menus on on-request pages | the bundled content collections, `getNavigation()` | None (slice 8's path) |
| Redirects in `_redirects` | Cloudflare asset `_redirects` | Two negative `run_worker_first` patterns keep the `tempo` privacy lines on the asset layer (research R4) |
| Migration | EmDash `markdownToPortableText` and media API (slice 6 CLI) | Placing each photo after its part's heading (FR-021) |

No new package, plugin, custom block or site renderer.

### V. Cached by Default — PASS

The Projects page and every story page show CMS content, so they are drawn on request and served from the
edge cache with the `projects` tag and the 5-minute lifetime; a hit runs no Worker code (spike question
13). Publishing purges the `projects` tag (EmDash). Pages that show no CMS content stay prerendered. The
added server routes are public read routes in Principle V's list (pages, the sitemap, resized images, the
error page they answer with). No client JavaScript is added; the theme filter stays the island it is.
Stories stay readable with JavaScript off.

### VI. Content in the CMS, Code in Git — PASS

Stories and their pictures and diagrams live in EmDash (D1 and R2); templates, the filter threshold and the
section's committed source stay in Git. The one model change is applied by Don preview first, and this PR
updates the committed baseline (`seed/seed.json`) to match. Bodies are built-in blocks only; the header,
build links, invitation and navigation are placed beside the body, never in it. Visitors never see a draft.
Templates leave out what they cannot use (lost rules 11 to 17, 19, 32, 33; FR-013). The restore drill
(slice 7) is done. Nothing is mirrored to Git; the files are deleted in this PR.

### VII. Private Data — PASS

No visitor data is added. Cached pages carry no `Set-Cookie` (PC5). Preview links carry a signed entry id
only. The contact link keeps its `?project=<slug>`, which is not personal data.

### VIII. Cloudflare Best Practices — PASS

One Worker; it runs for the two project routes, `/_image` and slice 8's routes; static pages and files stay
assets. `run_worker_first` and the route rules are committed and applied by CI. The model change is Don's,
by a committed script, preview first, with the baseline in the PR. Previews bind only preview resources. No
Cloudflare account change is needed: no new binding, Access application or resource. The site stays on
Workers Free; the existing Workers Paid fallback covers the CPU and request-count risks. D1 reads for an
uncached render are EmDash's indexed queries and a fixed count (FR-002b): the unit test pins one list
query for 100 projects, and the total against the target of 10 is measured once on the seeded server.

### IX. Cost Ceiling — PASS, USD 0 a month added

Research R16 itemises it: two more cached routes, a handful of uncached renders, under 100 image
transformations once (diagrams none), one purge per publish, a few MB of R2. The PR body states USD 0. The
site stays on Workers Free; nothing here changes that.

### X. Accessible, Fast and Private — PASS

The Projects page, the story page (with its changed header) and the not-found page are under the axe,
visual and budget checks on the seeded server at 390 and 1280 px in both themes. Bold table text is
distinguishable without colour and in forced colours (PB3). Diagram meaning is in its caption; a picture
without alt text is decorative. No new script or third party.

### XI. Spec Kit Workflow — PASS

One feature on `056-projects-from-emdash`. **Parallel work:** slice 9 (#222) may run in a sibling worktree.
Files both slices are likely to touch, and how a conflict is handled: `wrangler.jsonc` `run_worker_first`
and `src/config/cache.ts` `CACHE_ROUTES` (append-only lists; a merge keeps both sides), `astro.config.mjs`
sitemap block, `src/pages/sitemap-writing.xml.ts` (slice 9 replaces it; whichever lands second re-applies
the other's addresses), `seed/fixtures.json` and `seed/seed.json` (both add entries; resolve by keeping
both), `docs/content-model.md`, `docs/testing.md`, `tests/helpers/content.ts`, `scripts/build-fixture-site.ts`,
`scripts/ci/changed-paths.ts`. This slice lands first by Don's choice; slice 9 rebases on it.

### Security Baseline — PASS

On-request pages get the header contract from `header-middleware.ts`; the CSP stays hash-based (PH1, PH2).
The admin and previews stay behind Access. Preview responses are `no-store`, `no-transform` and `noindex`.
A stored SVG opened directly is a sandboxed download (spike question 9).

### Development Workflow — PASS

Each test task names its layer (below); second layers carry a written reason. Astro choices cite the docs
in `research.md`. Out-of-scope items are in the spec's follow-up list and below.

## Project Structure

### Documentation (this feature)

```text
specs/056-projects-from-emdash/
├── plan.md                      # this file
├── research.md                  # Phase 0
├── data-model.md                # Phase 1
├── quickstart.md                # Phase 1: validation and Don's order of work
├── contracts/
│   ├── public-routes.md         # routes, Worker routing, caching, visibility, headers
│   └── project-rendering.md     # story page, body, index, Start here items
├── reference/                   # captured from production in FR-024 step 6 (FR-025)
└── tasks.md                     # Phase 2 (speckit-tasks)
```

### Source code (what changes)

```text
wrangler.jsonc                    # run_worker_first: /projects, /projects/, /projects/*, two tempo negations
src/config/cache.ts               # CACHE_ROUTES + /projects, /projects/[slug]
src/lib/cms/
├── projects.ts                   # NEW: EmDash reads → ProjectSummary / ProjectView; lost rules 11–17
├── cache.ts                      # cacheForCollections (cacheForPosts calls it)
├── resolve-posts.ts              # resolver takes the address prefix (posts and projects)
├── request-posts.ts              # Start here: named projects resolved beside posts
└── EntryBody.astro               # renamed from PostBody.astro; used by posts and projects
src/lib/reading-paths.ts          # project items from src/lib/cms (title, href, minutes from Portable Text)
src/pages/projects/index.astro    # on request
src/pages/projects/[slug].astro   # on request; preview handling as /writing/[slug]
src/pages/index.astro             # also tags `projects`
src/pages/sitemap-writing.xml.ts  # + /projects/ and published projects
src/layouts/ProjectLayout.astro   # header with build links, EntryBody, invitation, navigation
src/components/project/           # StoryHeader (build links), BuildLinks (props), ProjectRow/List/Filter,
                                  # StoryNav, ThemePills, StatusPill, ProjectInvitation take the new shapes
src/styles/built-in-blocks.css    # bold in table cells (FR-011), story column rules if any
src/content/collections/reading-path-rules.ts  # `project` is a plain slug
src/env.d.ts                      # drop locals.project
astro.config.mjs                  # drop projectPartsPlugin and pruneDraftAssets' project part
seed/seed.json, seed/fixtures.json  # problem label; `sections`; fixture additions (data-model 7)
tests/fixtures/seed/media/projects/every-part/diagram.svg   # NEW small fixture SVG
tests/fixtures/server/preview-link.ts   # takes a collection
scripts/migrate-content/entries.ts      # place visuals after their heading; skip _template and drafts
scripts/operations/lib/migrate-round.sh # NEW: guards, archive, round, redaction shared with migrate-posts.sh
scripts/operations/migrate-posts.sh     # sources the shared file; behaviour unchanged
scripts/operations/migrate-projects.sh  # NEW: Don's two-round script (preview, pause, production)
scripts/operations/project-model.ts     # NEW: label change with validation read back; section if absent
scripts/build-fixture-site.ts     # no project files copied; threshold rewrite kept
scripts/ci/changed-paths.ts       # drop src/content/projects
src/lib/content/{addresses,images,file-format,errors,twins,reading-path-view,draft-pages}.ts  # lose project parts
src/lib/content-model.ts          # keeps ONE_SENTENCE, PROBLEM_MAX and DRC_DEV for the seed tests
```

**Deleted in the same PR (FR-027).** `src/content/projects/**` (seven files and their image folders, the
`_template` file and diagram included; deleted last in the code removal, tasks Phase 7, once no code on
the branch reads them. Nothing later on the branch needs them: the migration and Don's rounds read them
from `main` with `git archive`, the migration tests use a temporary copy, and the reference is captured
from production. So the Phase 9 full gate runs with them gone, which is FR-026's mechanical proof, and
between Phase 7 and the merge no project content sits on the branch beside the EmDash read path), the
projects collection in `src/content.config.ts`, `src/content/collections/project-rules.ts`
(`projectSchema`, `validateProjectStory`, `checkOptions`, `checkReplacements`; the constants the seed tests
need move to `src/lib/content-model.ts`), `src/lib/project-files.ts` (was `src/lib/projects.ts`), `src/lib/markdown/project-parts.ts`,
`src/lib/content/parts.ts`, `src/lib/content/project-replacement.ts` (logic moves into
`src/lib/cms/projects.ts`), `src/lib/markdown/markdown-reading-time.ts` (no user left once Start here reads
Portable Text), `ProjectPart.astro`, `PartPicture.astro`, `OptionsTable.astro`, the `visuals` setting,
`tests/fixtures/projects/**` (with `broken/`), `docs/projects.md`, the `fonts:diagrams` script entry,
`scripts/fonts/embed-diagram-fonts.ts` and `scripts/fonts/diagram-fonts.ts` (`subset-inter.ts` stays for the
sharing images), `src/lib/build-mode.ts` and `src/lib/prune-unreferenced-assets.ts` only if no page still
needs them (checked in the task), and the tests listed below. Kept: `project-order.ts`,
`project-status.ts`, `themes.ts`, `title-transition.ts`, `contact-link.ts`, `src/config/projects.ts`,
`portfolio.css` and the index and header components, which the new pages still draw.

**Structure decision:** the existing single Astro project; new CMS reads sit beside slice 8's in
`src/lib/cms/`.

## Test plan (layer for each kind of behaviour)

Placement follows the constitution's Development Workflow and `docs/testing.md` "Where a test goes".

| Behaviour | Layer | Files (new or rewritten) |
|---|---|---|
| Entry → `ProjectSummary`/`ProjectView`: lost rules 11, 13–16, 19 (missing alt), self-replacement dropped, bad date, missing list picture; a build link or replacement address that is not https left out (FR-005, FR-014); a slug a code route owns left out of every list (Edge Cases; cannot be seeded); one list query for 100 projects; a failed query throws | Unit | `tests/unit/cms/projects.test.ts` (new) |
| Prefix-aware resolver (posts and projects, rename, loop, missing) | Unit | `tests/unit/cms/redirects.test.ts` (extended) |
| Order and neighbours, status labels, theme filter logic | Unit | `project-order.test.ts`, `project-status.test.ts`, `filter-logic.test.ts` (kept, inputs from the new shapes) |
| `run_worker_first` entries and negations; `CACHE_ROUTES` | Unit (config) | `tests/unit/site/config-files.test.ts`, `astro-config.test.ts` |
| On-request route allow list | Unit | `tests/unit/site/prerender.test.ts`, `no-content-reads.test.ts` |
| Sitemap address list with projects, error on a failed read | Unit | `tests/unit/site/sitemap-writing.test.ts` |
| Model baseline: problem label, rule unchanged, `sections` entry, fixture additions | Unit (seed) | `tests/unit/content-model/seed.test.ts`, `fixture-seed.test.ts`, `description.test.ts` (imports move off `project-rules.ts`) |
| Reading-path rule takes a plain project slug | Unit (schema) | `tests/unit/content/collections/reading-path*.test.ts` |
| Migration: photos placed after their heading with size and alt, no caption; SVG and part-less visuals reported; `_template` and drafts skipped | Unit | `tests/unit/migrate-content/entries.test.ts`, `write.test.ts` (fixture input from a temporary copy, not `tests/fixtures/projects/`) |
| Model step: label sent with the stored validation, read back, refuses when the rule changed; section created only when absent; nothing printed of the token | Unit | `tests/unit/scripts/project-model.test.ts` (injected fetch) |
| Round script: guards, `main` commit, pauses, model step then CLI per round, summary lines, refuses after merge without a commit | Unit | `tests/unit/scripts/migrate-projects-round.test.ts` (stub CLI and stub model step); `migrate-posts-round.test.ts` unchanged and green |
| Header (build links under the problem line, retired note), invitation, navigation, row, pills, filter island markup | Component | `tests/component/project/{StoryHeader,BuildLinks,ProjectInvitation,StoryNav,ProjectRow,ProjectList,ProjectFilter,ThemePills,StatusPill,EmptyProjects,ReadingProgress,TitleTransition}.test.ts` (rewritten on the new props; no `locals.project`) |
| Project routes bundle with no `node:fs` or Sätteri; the fixture-only routes absent from the production build | Build | `tests/build/on-demand-routes.test.ts` (extended; first task) |
| Story page, index, drafts hidden, preview link and its headers, 301, Start here rename, sitemap, cache headers (PC2 to PC5: tags, `no-store` and no `Cache-Tag` on a 404 or preview, no draft id in any `Cache-Tag`, no `Set-Cookie`, no `Vary` on a cookie or request header), header contract, CSP and canonical (PH1 to PH3), identical 404s (status, body and headers), body markup (table regions, bold, picture sizes, diagram figure and caption, no inline style), every request cookie-less | Integration on the seeded server | `tests/e2e/projects-seeded.spec.ts` (new: PR, PS, PB, PI, PC rows), `tests/e2e/projects-preview-seeded.spec.ts` (new: PV rows), `tests/e2e/home-about-seeded.spec.ts` (PH-S rows added); together they replace `projects-fixtures.spec.ts` and the project parts of `projects.spec.ts`, `pages.spec.ts`, `seo.spec.ts` and `home.spec.ts` |
| Reading a story with JS off; reduced motion; forced colours (bold row); no sideways scroll at 320 px on `every-part` and on `retired-named`'s long note (FR-012) | E2E | `projects-no-js.spec.ts`, `projects-motion.spec.ts`, `projects-forced-colors.spec.ts`, `projects-reflow.spec.ts` (on 4322) |
| Projects page, every seeded published story (retired variants included), the draft preview and the not-found page, both themes, 390 and 1280 px (SC-005) | A11y | `a11y.spec.ts` (`templates.ts` project template → seeded `every-part`, plus the listed pages), `theme-tokens.spec.ts` |
| Story page, header, rows | Visual | `visual.spec.ts`: `story-template-*`, `retired-story-header-*`, `project-row-*` refreshed; `home-now-start-here-*` only if its visual test fails after the change (FR-028); no other baseline |
| Projects page and story page | Budget | `budget.spec.ts` on 4322 |
| Uncached query count against the target of 10 (FR-002b) | Measurement, once (not a test) | `EMDASH_QUERY_LOG=1` on the seeded server, `/projects/` and `/projects/every-part/`; recorded in research R1 and the PR |
| Every old address answers as before | Post-deploy check | `scripts/site-check` `capture` and `compare` (slice 8 modes, `--out`/`--reference` this folder) |

Second layers, with reasons: the theme filter's logic is unit-tested and its island markup component-tested
because the island runs in the browser; the body is under the seeded integration spec and under a11y and
visual because only a browser shows contrast and pixels. Caching itself cannot run locally or on a preview,
so the seeded server checks the headers, and Don's step 9 checks a hit and a purge on production.

**Deleted tests (covered only deleted code):** `tests/build/project-validation.test.ts`,
`tests/build/project-template.test.ts` (and its `test:build:content` entry), the project parts of
`tests/build/drafts.test.ts`, `tests/component/project/{OptionsTable,PartPicture,ProjectPart}.test.ts` and
`helpers.ts`'s `makeProject` file form, `tests/unit/content/collections/{project-schema,project-story,project-replaced-by}.test.ts`,
`tests/unit/content/{project-replacement,project-template,projects-content,projects-guide}.test.ts`,
`tests/unit/markdown/project-parts.test.ts`, `tests/unit/markdown/markdown-reading-time.test.ts`,
`tests/unit/site/diagram-fonts.test.ts`, `tests/e2e/diagram-fonts.spec.ts`,
`tests/unit/site/portfolio-css.test.ts` if its only subject is the parts layout (else trimmed).

**Trimmed (project parts removed, rest kept):** `tests/build/{local-site,indexing,fixture-site,home-sections,navigation,page-validation}.test.ts`
and `tests/build/fixture-site.ts`; `tests/unit/content/{addresses,images,content-helper,no-real-content-in-tests,launch-paths,file-format,errors,reading-path-view}.test.ts`;
`tests/unit/ci/{changed-paths,content-tier}.test.ts`; `tests/unit/site/{font-coverage,fixture-site-content,prune-unreferenced-assets}.test.ts`.
The 4321 server no longer opens a project address (FR-028).

**Guards and helpers:** `tests/helpers/content.ts` loses `projects` and `pickedStory`;
`no-real-content-in-tests.test.ts` loses project needles; `docs/testing.md` drops "Project files" from the
tier mapping, the fonts:diagrams note and the project fixture rows.

## Documentation

- `docs/content-model.md`: projects filled; each lost rule (11 to 20, 32, 33) with how it is covered;
  the problem rule in the label; the `project-story` section (FR-029).
- `docs/operations.md`: "Writing and publishing a project story" (form, section, diagram upload through
  `diagram`, publish, publish on the preview too, and the writing conventions carried from
  `docs/projects.md`: four parts at level 2 in order, the comparison table in words with the chosen option
  bold, alt text on every picture, a caption on every diagram, a new diagram carries its own fonts or is a
  PNG); "After a publish" names the `projects` tag; the model change is recorded as done by
  `migrate-projects.sh`; the rollback for each stage (FR-024b).
- `docs/testing.md`: as above.
- `docs/emdash-roadmap.md`: "What slice 10 found", that it ran before slice 9, the measured query counts,
  and (in a docs-only follow-up PR after the merge) the comparison result (FR-030).
- `CLAUDE.md` and `.claude/skills/content/SKILL.md`: only the wording this slice makes false (project
  stories are no longer files).
- `docs/projects.md`: deleted.

## Risks and open points

| Risk | Plan |
|---|---|
| The project routes pull in a Worker-unsafe module (Sätteri through the old helpers) | First task is the build test; the routes import only `src/lib/cms/` and components with no `render()` |
| A field update with `validation: null` would erase the problem rule | The model step always sends the stored validation, reads it back and stops if it changed (research R8); unit-tested |
| The admin's Content Types screen re-saves the field differently later | Out of this slice; the baseline test fails at the next baseline refresh if the rule drifts |
| SVG through `/_image?f=svg` stops falling back to the original in an EmDash upgrade | `[PREVIEW-CHECK]` on the diagram; the seeded test pins the markup; an upgrade's preview check catches it |
| An SVG's inline fonts do not draw in some browser as an `<img>` | Spike question 9 saw them draw; the diagram's caption carries its meaning; PNG upload is the fallback the `diagram` field allows |
| EmDash's `references` resolution differs on an anonymous request | Seeded cookie-less test of `retired` and `retired-to-draft` (PS4) |
| Slice 9 lands in parallel and conflicts | Shared files and their merge rule are in Constitution Check XI |
| The preview crawl stays red until the stories are published on the preview | Ordered in quickstart step 3, as slice 8 |
| A story changed in the admin after the switch must be reverted | Copy back by hand in the revert PR (FR-024b); backups A and B |
| Removing the 4321 project pages changes `sitemap-0.xml` | Expected; the reference set captures the index and both children, and the comparison checks every old address answers (FR-025) |

**Steps only Don can run:** backups A and B (`scripts/operations/backup-content.sh`); the preview and
production rounds of `scripts/operations/migrate-projects.sh` (label, section, migration); uploading and
placing the six diagrams, fixing theme labels, the side-by-side reads and publishing, in the preview admin
and then the production admin; the edit freeze; approving the PR; the production preview-link and publish
check. No Cloudflare dashboard change is needed. The scripts record what is needed in their own logs under
`.cache/operations/` (the commit read, the label read back, the section result, the migration summary
lines, the backup bookmarks); the reference set and the comparison come from `site-check` and are committed
or posted by the agent. Don writes or pastes no record.

## Follow-up work (out of scope)

- Slice 9: pages, menus, the sitemap's move to EmDash (replacing the project part of
  `/sitemap-writing.xml`), the `tempo` privacy redirects into Astro's config.
- Slice 11: reading paths as data (Start here's project items), the 4321 server.
- Slice 12: regenerate every visual baseline; delete `scripts/migrate-content/` and the round scripts.
- Slice 13: the writing guide, the `/content` skill.
- A size or font check for new diagrams; restoring the picture beside each part or the ticked comparison
  (decision 15 revisit); a scheduled production crawl.

## Complexity Tracking

| Custom piece | Why needed | Simpler alternative rejected because |
|---|---|---|
| `scripts/operations/project-model.ts` (label via the field API, section via the sections API) | FR-015 and FR-016 must reach two existing databases; the seed runs only on an empty one and the CLI cannot change a field | Hand edits in two admins: no record, and the label form's handling of the stored rule was not verified |
| Prefix-aware resolver over `_emdash_redirects` | FR-003: Start here must follow a renamed project | EmDash exposes redirects only to plugins and signed-in calls (slice 8 R4) |
| Photo placement in `mapProjects` | FR-021 (clarified): the migration places each photo after its part's heading | Placing six photos by hand in two admins is the repair Don asked to avoid |
