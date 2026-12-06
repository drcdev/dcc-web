# Research: Serve project stories from EmDash (slice 10)

Phase 0 for `specs/056-projects-from-emdash/plan.md`. Every finding below was checked on 2026-12-05
against the installed packages (`emdash@1.7.0`, `@emdash-cms/cloudflare@1.7.0`, `astro@7.4.12`,
`@astrojs/cloudflare@14.4.9`, `zod@4.6.7` inside EmDash), the repository on this branch (which is `main`
at `268c4f9f` plus the spec), the Astro docs through the Astro Docs MCP server, and slice 8's research
(`specs/054-posts-from-emdash/research.md`, "R1" to "R16"), which this slice reuses wherever a finding is
the same for projects. EmDash ships its TypeScript source, so EmDash citations are to
`node_modules/emdash/src/...` (written `emdash/src/...`). Paths are project-relative.

Each item has a **Decision**, the **Evidence**, the **Rationale** and the **Alternatives considered**.
Items marked **(checked fact)** are the facts the orchestrator asked this phase to verify rather than
assume; each says whether the fact held.

## R1. Reading projects at request time

**Decision.** The Projects page, every story page, the home page's Start here paths and the sitemap read
projects with EmDash's query API, as slice 8 does for posts (slice 8 R1):

- `getEmDashCollection("projects", { status: "published", orderBy: { date: "desc" } })`, no `limit`, once
  per render, for the index rows, the theme filter, the story navigation and the Start here project items.
  The site sorts again with today's tie-break (`src/lib/content/project-order.ts`) so the order matches the
  file version exactly.
- `getEmDashEntry("projects", slug, { references: { replaced_by: {} } })` for one story. The replacement
  comes back as `entry.references.replaced_by.entries`, and EmDash resolves only a **published** target on
  a public render (`emdash/src/query.ts`, `attachReferences`: "whether an unpublished target resolves at
  all"), so a draft, trashed or missing replacement simply is not there (lost rule 17, FR-014). A
  replacement that is the project itself is dropped by the site.
- Themes come from `entry.data.terms.tag` only; `terms.category` is ignored (decision 12, FR-004).

One new module, `src/lib/cms/projects.ts`, wraps these calls and maps an entry to the view shapes in
`data-model.md`, so the existing `ProjectRow`, `ProjectList`, `ProjectFilter`, `StoryHeader`, `StoryNav`,
`ThemePills`, `StatusPill` and `ProjectInvitation` keep their props or change only where the data model
says.

**Evidence.** As slice 8 R1 (`query.ts:566` list, `query.ts:1056` entry, published-only for visitors,
terms on `entry.data.terms.<taxonomy>`). A reference field bound to a relation is storage-less: "its links
are not stored on the entry. Read them with getEmDashEntry(..., { references }) or getEmDashReferences()"
(`emdash/src/loader.ts:1886`). The model's `replaced_by` is such a field (`seed/seed.json`, relation
`project_replacement`, `relationSide: "child"`, `maxParentsPerChild: 1`). Children add their own cache tags
to the entry's hint (`attachReferences`, `tags.push(...child.cacheHint.tags)`).

**Query count (FR-002b).** An uncached story render makes a fixed number of reads whatever the number of
projects: the entry (one query plus terms), its reference page (one), the published list with terms (one
or two), the media sizes for body pictures stored without a size (none for migrated stories, R6), and the
redirect table only when a Start here slug is missing (home page only). Sized for 100 projects: a list of
100 rows is one query. The Projects page makes one list read. All well under 50.

This count is of the site's own reads; EmDash's middleware may add its own (for example site settings
and the redirect check), which were not counted here. FR-002b's figure of at most 10
is therefore a target, not a measured fact. It is measured once during implementation (tasks.md, the
query-count task in Phase 4) with `EMDASH_QUERY_LOG=1`, whose `[emdash-stream-end]` line gives the final
`dbCount` for a request (`emdash/src/astro/middleware/stream-end-metrics.ts`); the header middleware
strips the `Server-Timing` header that carries the same count from visitor responses, so the log is the
way to read it. Measured counts (slice 10, Phase 4, T034; the seeded fixture server under `wrangler dev` with `EMDASH_QUERY_LOG=1`, one uncached request with no cookies each, the `dbCount` of the `[emdash-stream-end]` line): `/projects/` 2 queries and `/projects/every-part/` 5 queries, both inside the target of 10 and far under 50. For comparison `/sitemap-writing.xml`, which reads posts, projects and the taxonomy terms, made 9.

**Alternatives.** Astro's live collections (`getLiveCollection("_emdash")`): EmDash's helpers add terms,
reference pages, preview handling and cache hints. Reading `replaced_by` through a second
`getEmDashCollection` with a `where` on the relation: refused by EmDash for storage-less fields.

## R2. Anonymous visitors get a partial `locals.emdash` (checked fact: holds)

**Decision.** No project code reads `Astro.locals.emdash`. Every read goes through EmDash's exported query
functions (which use the request context, not `locals`) or, for media sizes, through the existing
`src/lib/cms/media-sizes.ts` (`new MediaRepository(await getDb()).findById(id)`, PR #246). Every path a
visitor uses is proven by a request on the seeded server (port 4322) that sends no cookies; no component
test that mocks `locals.emdash` counts as proof of a visitor path.

**Evidence.** `emdash/src/astro/middleware.ts:805-817` (`isAnonymousPublicPage`) and `:949-1028`: on an
anonymous public page `locals.emdash` holds only `handlePublicPluginApiRoute`, `getPublicPluginRouteMeta`,
`collectPageMetadata`, `collectPageFragments`, `getPublicMediaUrl` and `storage`; no `getMediaProvider`
and no `db`. The request context is still built with `db: anonScoped.db` (`:1070-1110`), which is what
`getDb()` and the query functions read. Recorded in `.specify/bugs/post-pictures-unresized/assessment.md`
("Re-assessment") and fixed for posts in PR #246, whose seeded test sends no cookies
(`tests/e2e/posts-seeded.spec.ts`, "B #244").

**Rationale.** The same trap would hit any project helper written against `locals`. Naming the rule in the
plan and the contracts (`contracts/project-rendering.md`, PR8) keeps tasks from repeating it.

## R3. Route caching and purge on publish

**Decision.** The project routes join slice 8's route cache with the same lifetime (`maxAge: 300`,
`swr: 60`, `src/config/cache.ts`). `CACHE_ROUTES` gains `/projects` and `/projects/[slug]`. Every page that
shows project content carries the `projects` tag:

| Page | Tags it carries | Purged on any project publish, edit, unpublish, delete, restore, rename or tag change |
|---|---|---|
| `/projects/` | `projects` | yes |
| `/projects/<slug>/` | `projects`, the entry id, the replacement's id | yes |
| `/` (home) | `posts` (already) and `projects` (Start here project items) | yes |
| `/sitemap-writing.xml` | `posts` (already) and `projects` (R10) | yes |

No purge code is written. `src/lib/cms/cache.ts` gains a collection-neutral helper (`cacheForCollections`)
that adds the fixed collection names to the hint; `cacheForPosts` stays as a thin call of it.

**Evidence.** EmDash purges `invalidateRouteCache(cache, [collection, id])`
(`emdash/src/cache/route-cache.ts:12`) from publish, unpublish, update, delete, restore, discard-draft and
the term routes (slice 8 R2 lists the lines); list hints carry `tags: [type]` (`loader.ts:2136`), so the
tag is the collection slug `projects`. Astro docs, "Route caching"
(https://docs.astro.build/en/guides/caching/): route rules use file-routing patterns; `cache.set()` tags
accumulate across calls ("Merge behavior"); the Cloudflare provider sets `Cloudflare-CDN-Cache-Control`
and `Cache-Tag` and serves hits "straight from the CDN without invoking your server function". A purge
covers about 9 cached pages per publish (spec Assumptions), one purge call.

**Rationale.** Principle V, unchanged from slice 8. A slug change does not purge the old path itself, but
the old page carried `projects`, which the publish purges (slice 8 R4).

## R4. Which addresses run the Worker

**Decision.** `wrangler.jsonc` `assets.run_worker_first` gains `/projects` and `/projects/*`
and the negations `!/projects/tempo/privacy` and `!/projects/tempo/privacy/`. `not_found_handling:
"404-page"` stays. `/projects/` is not listed: Wrangler refuses it as redundant beside `/projects/*`
(found in Phase 1 by `astro check`).

**Evidence.** `public/_redirects` holds exactly two lines under `/projects/`: `/projects/tempo/privacy` and
`/projects/tempo/privacy/`, both 301 to `/privacy/tempo/` (grep on this branch). Redirects in `_redirects`
"are not applied to requests served by your Worker code" (Cloudflare static-assets docs, cited in slice 8
R3), and negative patterns take precedence, so the two negations keep those lines on the asset layer
(FR-003a: every line keeps being served by the static layer). EmDash's renamed-project 301 is middleware
and needs the Worker for `/projects/*`.

**Alternatives.** Moving the two privacy redirects into Astro's `redirects` config: slice 9 moves every
old-site redirect together.

## R5. Renamed projects: the 301 and following a rename on Start here

**Decision.** The old address's 301 is EmDash's redirect middleware (nothing but routing, R4). The Start
here paths (still files until slice 11) name projects by slug; a project slug with no published project is
looked up in EmDash's redirect table and followed at most 3 hops, as posts are. The pure resolver in
`src/lib/cms/resolve-posts.ts` is generalised to take the address prefix (`/writing/` or `/projects/`), so
one function and one redirect read serve both kinds of item; the read itself is the existing
`src/lib/cms/redirects.ts` (one query, only when a named slug is missing).

**Evidence.** The projects collection's `urlPattern` is `/projects/{slug}/` (`seed/seed.json`), so an
automatic redirect reads `/projects/old/` → `/projects/new/` (slice 8 R4 evidence:
`createAutoRedirect`, `emdash/src/database/repositories/redirect.ts:581-665`). The seed format accepts
redirects (`seed/fixtures.json` already holds five for posts).

## R6. Bodies: EmDash's renderers, the site's table, picture sizes

**Decision.** A story body is drawn by the same component as a post body. `src/lib/cms/PostBody.astro` is
renamed `src/lib/cms/EntryBody.astro` (its content is not post-specific) and used by both layouts: EmDash's
`<PortableText>` with `BlockTable` for tables, `numberTables` ("Table 1", "Table 2" region names),
`capWideImages` (display width of the 1280 px column, so `sizes` names the column) and `fillImageSizes`
through `readMediaSize` (a picture stored without a size gets it from its media record). No new renderer.

**Checked facts.**
- *The table block needs a site renderer* (holds): `emdash/src/components/Table.astro:137` writes
  `<table class="emdash-table" style="min-width: …px;">`, which the hash-based CSP blocks.
  `src/components/portable-text/BlockTable.astro` (slice 6) is that renderer and already gives a labelled,
  keyboard-focusable scroll region with header cells marked (FR-011).
- *EmDash fills width and height on save for image fields only, never for image blocks in a body* (holds):
  `emdash/src/emdash-runtime.ts:7320-7375` normalises image *field* values on save; the loader does not
  fill sizes on read (`.specify/bugs/post-pictures-unresized/assessment.md`). The migration tool writes
  body picture sizes since PR #246 (`scripts/migrate-content/write.ts:207`: `width`/`height` from the
  upload on each image block), and the admin's picker stores them for pictures Don places. So the six
  stories need no render-time lookup, and `fillImageSizes` stays as the safety net it is for posts.

**Rationale.** Principle IV and decision 15: built-in blocks only, with the one CSP exception. A shared
body component keeps one place where tables and pictures are handled.

## R7. The six SVG diagrams (checked fact: the image service does not resize SVG)

**Decision.** Diagrams are uploaded by Don through the model's `diagram` field (the only field whose
`allowedMimeTypes` include `image/svg+xml`, spike question 9), placed in the body from the media library as
ordinary image blocks, each with its description as the caption and short alt text. They are served as the
SVG files they are today. The page draws them through EmDash's image block unchanged:

- The image block knows the diagram's width and height (EmDash reads SVG dimensions on upload through
  `image-size`, `emdash/src/media/placeholder.ts:95`, and the picker stores them), so it draws Astro's
  `<Image>` with a `srcset` of `/_image?href=<media>.svg&w=…&f=svg` addresses.
- Astro keeps an SVG source as SVG (`astro/dist/assets/utils/inferSourceFormat.js:40`: the default output
  for an `svg` source is `svg`; converting vector to raster is refused, Astro docs
  "Unsupported image conversion"). EmDash's Cloudflare image endpoint accepts only `webp`, `avif`, `jpeg`
  and `png` (`emdash/src/media/image-endpoint.ts:20`); `f=svg` fails to parse, and the endpoint then
  "serve[s] the original so the URL resolves" (`@emdash-cms/cloudflare/src/image-endpoint.ts:150-153`).
  So every width answers the original SVG, no transformation is counted against the 5,000 a month, and the
  `<img>` has its stored `width` and `height`, so the layout does not shift and CSS scales it with the
  column (FR-009, Edge Cases).
- On the seeded server (where `localhost` is not an allowed image host, slice 8 found) the same block
  falls back to a plain `<img src>` with `width` and `height`. The seeded test checks the markup (figure,
  caption, alt, size attributes); a `[PREVIEW-CHECK]` checks that a migrated diagram draws with its text on
  the preview.

**The text inside the diagrams once `pnpm run fonts:diagrams` is removed.** Each of the six SVG files
already carries its own Inter subset, inlined by that script (PR #80, `data-inter-subset`), and is uploaded
as it stands, so it keeps drawing its text with no font from the page. Spike question 9 found that a
stored SVG drawn as an `<img>` "draws with its fonts", and that opened directly it is served as a download
with a sandbox policy and runs no script. Removing the script only means a *new* diagram must carry its
own fonts (or be uploaded as a PNG, which the `diagram` field also accepts); nothing checks that, an
accepted loss listed in the spec. The diagram's meaning is available as text through its caption (FR-012).

**Alternatives.** Export the six to PNG once: loses crisp scaling and adds six transformed pictures,
for no gain now that the SVG path works. A site image renderer that skips `/_image` for SVG: forbidden
(FR-010; the built-in block passes the CSP and accessibility gates, so the exception does not apply).
Inlining the SVG markup into the page: would put the diagram inside the body as HTML, which decision 15
rules out, and would bring the diagram's own `<style>` under the page's CSP.

## R8. The problem-line label change (checked fact: CLI cannot, API can, with a trap)

**Decision.** FR-016's label change is applied by a committed script that Don runs, inside his migration
round (R11), first against the shared preview database and then production. The script reads the field,
then sends `PUT /_emdash/api/schema/collections/projects/fields/problem` with the new `label` **and the
field's existing `validation` object unchanged**, then reads the field again and stops unless the label is
the new one and `maxLength` (140) and `pattern` are exactly as before. It never sends `required`. If the
label is already the new one it does nothing (safe to re-run). The label is
`Problem: one sentence, at most 140 characters, ending in . ? or !`. The committed baseline
`seed/seed.json` and `seed/fixtures.json` change the same one label in this pull request (the fixture seed
test holds the two models equal).

**Evidence.**
- The CLI cannot change a field: `emdash/src/cli/commands/schema.ts` offers list, get, create and delete a
  collection, `add-field` and `remove-field`, nothing else.
- The API can: `emdash/src/astro/routes/api/schema/collections/[slug]/fields/[fieldSlug].ts:39-57`, `PUT`,
  permission `schema:manage` (Admin; Don's token from slice 7 is Admin), body `updateFieldBody`
  (`emdash/src/api/schemas/schema.ts:254-269`).
- **The trap.** In that body `validation: fieldValidation.nullable()` has no `.optional()`, so under zod 4
  the key must be present; and `registry.updateField` uses the passed value verbatim when it is not
  `undefined` (`emdash/src/schema/registry.ts:1482-1497`; `handleSchemaFieldUpdate` says
  "registry.updateField() writes whatever is passed verbatim"). Sending `validation: null`, or a partial
  object, would silently drop the 140-character limit and the one-sentence pattern. Sending `required`
  different from the stored value is refused ("requires a manual content migration",
  `registry.ts:1551`).
- EmDash 1.7.0 shows no help text for a content field, only the label and a character count (spec FR-016,
  slice 5 "Barriers met").

**Rationale.** Principle VIII: the model is changed by Don, by a committed script, preview first, with the
baseline updated in the pull request. A script avoids the admin's Content Types form, whose handling of an
unchanged validation object was not checked here, and records what it did.

**Alternatives.** Don edits the label in the admin's Content Types screen: allowed by Principle VIII, but
whether that form re-sends the pattern was not verified, and a hand step has no record. A help-text field
or a custom admin widget: EmDash has neither for content fields; a plugin is forbidden.

## R9. The reusable section (checked fact: the seed does not reach existing databases)

**Decision.** The section lives in EmDash's built-in Sections library, slug `project-story`, title
"Project story", holding four `h2` blocks (Problem, Options, Build, Lessons) and, under Options, an empty
table block with a header row (`Option` plus three criterion columns) and one empty row. Its content is
committed once as a `sections` entry in `seed/seed.json` (so a new database gets it) and the same entry in
`seed/fixtures.json` (so the seeded server does, and the model-equality test stays green). The preview and
production databases get it from Don's round script (R11), which reads that same entry from
`seed/seed.json`, checks `GET /_emdash/api/sections/project-story`, and creates it with
`POST /_emdash/api/sections` only when it is absent (safe to re-run; never updates an existing one).

**Evidence.**
- Seed format: `sections?: SeedSection[]` with `slug`, `title`, `description`, `keywords` and Portable Text
  `content` (`emdash/src/seed/types.ts:64,286-296`); `applySeed` reports sections created/skipped/updated
  (`:425`).
- The seed only runs on a fresh database: the runtime auto-seeds only when
  `!seedComplete && !setupDone` (`emdash/src/emdash-runtime.ts:2758`), and the setup route refuses a
  second setup with 409 (`emdash/src/astro/routes/api/setup/index.ts:41-49`). Both live databases were set
  up in slice 5, so editing the seed changes nothing there (also `docs/operations.md`, "Changing the content
  model on production").
- API: `emdash/src/astro/routes/api/sections/index.ts` (`GET` list with `sections:read`, `POST` create with
  `sections:manage`, body `createSectionBody`: `slug`, `title`, `description?`, `keywords?`, `content`,
  `source?: "user" | "import"`, `emdash/src/api/schemas/sections.ts:18-29`), and `[slug].ts` for one
  section.
- The admin has a Sections library ("Create section", "New section") and inserts a section into a body
  from the editor (strings in `@emdash-cms/admin@1.7.0/dist`).

**Rationale.** EmDash's own feature (Principle IV), one committed source for the section's content, and no
hand-built table in two admins.

**Alternatives.** Don builds the section by hand in each admin: two hand copies that can drift. Keeping the
`_template` project as a draft entry to copy: the spec retires it (FR-015).

## R10. The sitemap

**Decision.** Project addresses move into the existing on-request child sitemap, `/sitemap-writing.xml`:
it gains `/projects/` and every published project (addresses only, no draft, no slug a code route owns),
carries the `projects` tag besides `posts`, and answers the uncached 5xx it already answers when either
read fails. The project pages stop being prerendered, so `@astrojs/sitemap` drops them from
`sitemap-0.xml` without any filter change. The sitemap index keeps its address and its two children, so it
answers byte for byte as before (FR-025).

**Evidence.** Slice 8 R6 and `src/pages/sitemap-writing.xml.ts`. EmDash's `/sitemap-[collection].xml`
(`emdash/src/astro/routes/sitemap-[collection].xml.ts`) lists one collection's entries only, with
`lastmod`, not the `/projects/` index, and sets no route-cache tag; it is not reachable under
`run_worker_first` anyway. The spec allows either the writing sitemap or one more child (FR-020).

**Rationale.** No new route, no new address in the index, and slice 9 replaces the whole thing with
EmDash's `/sitemap.xml`.

**Alternatives.** A new `/sitemap-projects.xml` route: its name collides with EmDash's injected
`/sitemap-[collection].xml` pattern (a static route wins, but the shadowing is confusing), and it changes
the index, which the comparison would then report.

## R11. Migration: the CLI, Don's round script, and what changes

**Decision.** Reuse slice 6's CLI (`scripts/migrate-content/cli.ts --collection projects`) and slice 8's
round pattern. Three changes to the tool, one new script:

1. **`scripts/migrate-content/entries.ts` `mapProjects`** places each raster picture from a story's
   `visuals` into the body after the `##` heading of the part it names, as an image block with its alt text
   and no caption, instead of reporting it as a `story-visuals` line. A visual that is an SVG (the
   diagrams) is not placed; it is reported as today ("upload it by hand through the diagram field"), with
   the part it belongs to and its description, so the report is Don's repair list. `_template` and any
   project marked draft are skipped (FR-015). A visual with no `part` (Focus Pocus's
   `packing-list.png`, which the file version never shows) is not placed and is reported, so nothing new
   appears on the page. Unit-tested in `tests/unit/migrate-content/entries.test.ts`.

   The real stories, as read on 2026-12-05: every story has the four `##` parts and one Options table with
   the chosen option in bold. Visuals: `cadence` (today.png → problem, architecture.svg → build),
   `doncoleman-ca` (index.png → problem, pipeline.svg → build), `drcdev-github-io`, `flux` and `tempo`
   (screenshot → problem, architecture.svg → build), `focus-pocus` (tools.png → problem, packing-list.png
   with no part, architecture.svg → build). So the migration places 6 photos (one per story, all in
   Problem) and reports 6 diagrams, all for Build. The spec's first count of 7 photos included
   `packing-list.png`, which is not shown today and is not placed; the spec now says 6 placed photos
   and 12 body pictures (FR-009).
2. **Picture sizes** are already written on body blocks (PR #246); the project test asserts it for a
   placed visual.
3. **Tags**: themes become Tags by name (already: `entry.taxonomies.tag`); labels are corrected in the
   admin (FR-021). **Replacement**: the `replaced_by` relation by slug (already).
4. **`scripts/operations/migrate-projects.sh`** (new), Don's guarded script, built on
   `migrate-posts.sh`: it fetches `origin/main`, prints the one commit it reads, unpacks
   `src/content/projects` from it with `git archive` into a temporary folder and passes that as
   `--content-root`; refuses after the merge unless a commit that holds the files is named. Each round
   (preview, pause, production) first runs the model step (R8 label, R9 section) through a small Node
   module, `scripts/operations/project-model.ts`, then the CLI, and prints one summary line for each: the
   label (changed or already set, with the pattern and limit read back), the section (created or present)
   and the CLI's own `Created …` line and error count. The guards, token and header handling, archive and
   round functions shared with `migrate-posts.sh` move into one sourced file,
   `scripts/operations/lib/migrate-round.sh`, so neither script copies the other; `migrate-posts.sh`
   keeps its behaviour and its test.

**Evidence.** `scripts/migrate-content/entries.ts:175-213` (`mapProjects` carries every form field, tags,
the relation, and reports visuals as `story-visuals`); `write.ts:173-174` reports SVGs and does not upload
them; `write.ts:207` writes width and height on body images; slice 6 dry run made 6 project drafts
(roadmap "What slice 6 found"); `scripts/operations/migrate-posts.sh` (guards, `git archive`, two rounds,
pause, summary line, redaction).

**Rationale.** FR-021 (clarified: the migration places the photos) and Don's rule that scripts record what
the pull request needs. One script per round set, as slice 8.

## R12. Header and footer menus on project pages drawn on request

**Decision.** Project pages read the menus exactly as the on-request home, About and post pages do since
slice 8: `getNavigation()` from `src/lib/pages.ts`, which reads the `pages` and `landing` content
collections from the bundled data store. The `/projects/` index keeps reading its title and intro from the
`projects` landing file. Nothing depends on slice 9.

**Evidence.** `src/pages/writing/[slug].astro` and `src/pages/index.astro` call `getNavigation()` on
request; `tests/build/on-demand-routes.test.ts` proves those chunks reach no `node:fs` and no Sätteri
import (roadmap "What slice 8 found"). Slice 4 found that an on-demand route that reaches the Sätteri
Markdown processor fails to bundle.

**Rationale.** The new project route files must not import the old project helpers that call `render()` on
MDX (`src/lib/project-files.ts`, renamed in Phase 2 because `src/lib/cms/projects.ts` shares its file name (boundaries test), the parts plugin). The build test is extended to the two project routes as the
first task, as slice 8 did for home and About.

## R13. Drafts and signed preview links

**Decision.** As slice 8 R7, with no new mechanism: the story route reads with `getEmDashEntry`; when
`isPreview` is true it adds `noindex`, the draft notice and no cache tags; `header-middleware.ts` already
marks every `_preview` response outside `/_emdash/` `private, no-store, no-transform` and drops
`Cache-Tag`. The fixture-only `preview-link` route (`tests/fixtures/server/preview-link.ts`) takes a
collection, so a test can sign a link for the seeded draft project. A draft preview's story navigation and
index may include drafts (EmDash serves drafts to a preview render); the response is signed-link-only and
`no-store`, accepted as for posts.

## R14. Reading time on Start here project items

**Decision.** The Start here paths show a reading time for each item. Project items now get it from the
story's Portable Text with the slice 8 helper (`src/lib/reading-time.ts`, `readingMinutes`), instead of the
Sätteri reading-time plugin over the MDX body. A change of a minute is accepted, as it was for posts.

**Evidence.** `src/lib/reading-paths.ts:37-48` builds project items with `minutesRead` from the rendered
MDX body today.

## R15. Constitution reading

**Decision.** No interpretation is needed beyond slice 8's. The Projects page and story pages show CMS
content, so Principle V draws them on request from this slice; the home page has been on request since
slice 8. The Transition section's "One home for each collection" is met by deleting the project files,
schema and validators in this pull request. Nothing in this slice changes a principle. The constitution
wording follow-up from slice 8 (#243) is not touched here.

## R16. Cost

| New thing | Free allowance | Expected use | Monthly cost |
|---|---|---|---|
| Two more on-request routes in the edge cache | Workers Free, 100,000 requests a day (static files included since slice 8) | a few hundred project page views a month | USD 0 |
| Uncached renders | 10 ms CPU and 50 queries a request (risk accepted, decision 6) | first view after a purge or expiry; target of at most 10 queries, measured in Phase 4 (R1) | USD 0 |
| Image transforms | 5,000 unique a month | 6 list pictures and 6 body photos at about 7 widths each, under 100 once; diagrams 0 | USD 0 |
| Purges | Free-tier purge limits | one per publish | USD 0 |
| D1 reads and writes | 5 million rows read a day | a few hundred rows per uncached render | USD 0 |
| R2 storage | 10 GB | 18 pictures (6 list, 6 photos, 6 diagrams), a few MB | USD 0 |

The site stays on Workers Free (decision 6); nothing in this slice changes that.

## Astro Docs MCP

Available and used on 2026-12-05. Pages relied on: "Route caching"
(https://docs.astro.build/en/guides/caching/, route rules, merge behaviour, adapter cache providers),
"On-demand rendering" (https://docs.astro.build/en/guides/on-demand-rendering/, `prerender = false`,
returning a `Response`), "Images" (https://docs.astro.build/en/guides/images/, `<Image />` on demand uses
`/_image`, remote image authorisation), "Unsupported image conversion"
(https://docs.astro.build/en/reference/errors/unsupported-image-conversion/), and slice 8's citations for
the sitemap integration's `customSitemaps`.
