# Research: Serve career steps, reading paths and Now from EmDash, and remove file content (slice 11)

Phase 0 for `specs/057-last-content-from-emdash/plan.md`. Every finding below was checked on 2026-12-06
against the installed packages (`emdash@1.7.0`, `@emdash-cms/cloudflare@1.7.0`, `astro@7.4.12`,
`@astrojs/cloudflare@14.4.9`, `@astrojs/mdx@8.1.6`, `@astrojs/markdown-satteri@0.4.10`, `satteri@0.11.7`,
`@astrojs/sitemap@3.7.5`), the repository on this branch (`main` at `7de8432c` plus the spec), the Astro
docs through the Astro Docs MCP server (available and used), and the research of slices 8 to 10
(`specs/054-posts-from-emdash/research.md`, `specs/055-pages-from-emdash/research.md`,
`specs/056-projects-from-emdash/research.md`), which this slice reuses wherever a finding is the same.
EmDash ships its TypeScript source, so EmDash citations are to `node_modules/emdash/src/...` (written
`emdash/src/...`). Paths are project-relative.

Each item has a **Decision**, the **Evidence**, the **Rationale** and the **Alternatives considered**.
Items marked **(checked fact)** are facts this phase was asked to verify rather than assume; each says
whether it held. One research build was run (`astro build` in preview mode under
`scripts/run-guarded.sh`, peak 3.0 GB, exit 0); no suite was run.

## R1. Reading the three collections at request time

**Decision.** Three new readers in `src/lib/cms/`, each one list query per draw, through EmDash's query
API as slices 8 to 10 do:

- `getEmDashCollection("now", { status: "published" })` → `src/lib/cms/now.ts`, `getNow()`.
- `getEmDashCollection("reading_paths", { status: "published" })` → `src/lib/cms/reading-paths.ts`,
  `getReadingPaths(request)`; items resolved through the existing `namedPostsForRequest()` and
  `namedProjectsForRequest()` (`src/lib/cms/request-posts.ts`), which already share one posts read, one
  projects read and at most one redirect read per draw.
- `getEmDashCollection("career_steps", { status: "published" })` → `src/lib/cms/career.ts`,
  `getCareerTimeline(request)`; related posts by R2.

Each reader returns the cache hint, throws on a failed query (the route answers the error page, never a
short page, as G7 in slice 9), and maps each entry on its own, leaving out what it cannot use
(Principle VI). The page catch-all `src/pages/[...slug].astro` reads them **before drawing**, beside its
posts and projects reads, so a failure answers the error page and a success adds the collection tags:
`now` and `reading_paths` on the home template, `career_steps` on the About template (FR-002). The section
components (`Now.astro`, `StartHere.astro`, `CareerTimeline.astro`) receive the already-read data by prop
from the template, or call the reader with the same request and get the memoised answer (as slice 8's
`postsForRequest()` does), so a draw reads each collection once.

**Evidence.** `getEmDashCollection` (`emdash/src/query.ts:566`) returns `{ entries, error, cacheHint }`;
`status: "published"` is the only filter needed (`CollectionFilterBase`, `query.ts:181`). The collection's
cache tag is its slug: a miss is tagged `{ tags: [type] }` (`query.ts:1248`, `query.ts:339`), and EmDash
purges that tag on publish, edit, unpublish, delete and restore (slice 8 R2). Non-routable collections
(`routable: false` in `seed/seed.json` for all three) are queried the same way. Entry data carries the
system columns `publishedAt`, `updatedAt` and `translationGroup` (`emdash/src/loader.ts:507-520`).

**Rationale.** The same path slices 8 to 10 proved under Workers Free; no new pattern.

**Alternatives considered.** Astro live collections through `src/live.config.ts` and `getLiveCollection()`
(docs.astro.build/en/guides/content-collections/#live-content-collections): EmDash's own `emdashLoader()` is
registered there, but the site's readers use EmDash's query functions, which carry the cache hint and the
draft rules directly (slice 8 R1); one path for every collection is simpler.

## R2. A career step's related posts in one query **(checked fact)**

**Decision.** Read the live links of every published step in **one** query of EmDash's link table, through
`getDb()` from `emdash/runtime` (as `src/lib/cms/redirects.ts` reads `_emdash_redirects`):

```text
SELECT r.parent_group, r.child_group, r.sort_order
FROM _emdash_content_references r JOIN _emdash_relations rel ON rel.id = r.relation_id
WHERE rel.slug = 'career_posts' AND r.parent_group IN (<published steps' translationGroup>)
ORDER BY r.parent_group, r.sort_order, r.id
```

Each `child_group` is matched to a published post through the posts the draw already read
(`postsForRequest()`), whose summaries gain the post's `translationGroup` (`CmsPostSummary.group`). A link
to a draft, trashed or missing post has no match and is left out; a post linked twice is shown once, at its
first place (lost rule 24, FR-008). A renamed post needs no redirect: the link names the post's group, not
its slug, so the current title and address come from the summary.

**Evidence (held).**
- `getEmDashCollection` takes no `references` option (`CollectionFilterBase`, `query.ts:181-216`); only
  `getEmDashEntry(..., { references })` (`query.ts:1056`) and `getEmDashReferences()` (`query.ts:1536`)
  resolve relations, one entry at a time, each costing an entry read, one link read and one target read
  (`emdash/src/references/resolve.ts`, header comment). Seven steps would cost about 21 queries and grow
  with every new step, which FR-002a forbids.
- A relation's links are not stored on the entry ("its links are not stored on the entry",
  `loader.ts:1886`); they live in `_emdash_content_references` keyed by `translation_group`
  (`emdash/src/database/repositories/relation.ts:101-135`).
- "The link table holds the live selection only" (`emdash/src/references/staged.ts`, header of
  `STAGED_REFERENCES_KEY`): a pending edit to a published step's related posts is staged in its draft
  revision and is not in the table until Don publishes. So the table read is published-only by
  construction, and filtering parents to the published steps' groups keeps a never-published step's links
  out.

**Rationale.** One query regardless of the number of steps (FR-002a); no read of EmDash's per-collection
content tables (`ec_<collection>`); the published filter on posts stays EmDash's own.

**Alternatives considered.** `getEmDashEntry` per step with `references: { related_posts: true }`: correct
but N+1 (rejected, FR-002a). Joining `ec_posts` in the same SQL to get slugs: saves nothing, because About
already reads the published posts for the timeline, and it would duplicate EmDash's published and trashed
rules in site SQL (rejected). Storing the posts as typed slugs like the
reading paths: rejected by the fixed model (`career_posts` relation, spec "Context").

**Risk.** `_emdash_content_references` and `_emdash_relations` are EmDash internals, as `_emdash_redirects`
already is. A seeded test on the server (related posts shown, draft post left out, order kept) and a unit
test of the mapping catch a schema change at the next EmDash upgrade (`docs/operations.md`, "Upgrading
EmDash").

## R3. Reading paths: resolution and the lost rules

**Decision.** Paths are sorted by `position`, then `title`, then slug, and the first four are kept (lost
rule 28). Each item `{ kind, entry }` with `kind` `post` or `project` is resolved by the existing resolvers
(rename followed through `_emdash_redirects`, at most 3 steps, slice 8 R4 and slice 10's prefix-aware
resolver); an unknown kind, a missing, draft or unresolvable entry is left out (lost rule 26). Duplicates are
removed by the **resolved address**, so an item named twice, or named once by its old address and once by
its new one, is shown once at its first place (lost rule 27). A path with no item left is left out. The
item's title, address and reading time come from the post or project summary, as today.

**Evidence.** `src/lib/content/reading-path-view.ts` already sorts and resolves; only the source (files) and
the rule checks (`checkReadingPaths`, which threw on five paths or a shared position) change.
`seed/seed.json` `reading_paths.items` is a repeater of `kind` (select: post, project) and `entry` (string).

**Alternatives considered.** Keeping today's build-time refusal of a fifth path: impossible, nothing checks
before publish (Principle VI). Dedupe by `kind`+`entry` text: misses a renamed duplicate.

## R4. Now: which entry, the date and the "open to" line

**Decision.**
- **Which entry** (lost rule 29, Edge Cases): of the published entries, the one with the latest `updated`;
  ties go to the latest `publishedAt`, then the latest `updatedAt`, then the slug, so the choice is stable.
  None: the section is left out and the rest of the home page drawn (FR-005).
- **The date.** `updated` is a `datetime` field. The reader takes the UTC calendar day (`YYYY-MM-DD`) of
  the stored value, which is what the migration stores for the file's `2026-10-11`, and the component keeps
  `<time datetime="YYYY-MM-DD">` with `formatDate()` as today. An unreadable date leaves the "Updated" line
  out and draws the rest. A future date is drawn as written (lost rule 30).
- **The "open to" line** (lost rule 31): `<p>{open_to} <a href="/contact/">{open_to_link_label}</a>.</p>`
  inside today's `[data-now-open-to]` wrapper and classes. The address is fixed in the template (FR-004).
  Both fields required on save; if either is empty anyway, the line is left out. The full stop after the
  link reproduces today's real line ("… leaders. [Get in touch](/contact/).") exactly, because the
  migration takes the sentence before a link at the end and keeps the label (`mapNow`,
  `scripts/migrate-content/entries.ts:582-610`).

**Evidence.** Real `src/content/now/now.mdx`: body "I'm open to speaking and to mentoring conversations
with healthcare and technology leaders. [Get in touch](/contact/)." → `open_to` "I'm open to … leaders.",
label "Get in touch". Today the MDX body is rendered by Sätteri with smart punctuation on
(docs.astro.build/en/reference/markdown-processors/satteri/#optionsfeaturessmartpunctuation), so today's
page shows a curly apostrophe; the field shows what Don types. Don's side-by-side read (SC-002) notices
it; he may type `’` in the admin. Listed as an accepted difference in the PR body.

**Consequence for fixtures.** The fixture Now file links a word in the middle of its sentence; the seeded
entry already holds the two-field form, so the home shot's Now line changes (R19).

**Alternatives considered.** Rendering `open_to` as Markdown: rejected, the model's two fields replace the
body (lost rule 31) and the link must not break.

## R5. Query counts (FR-002a)

**Decision.** Measured 2026-12-06 (phase 5, T032): the seeded fixture build under `wrangler dev` with
`EMDASH_QUERY_LOG=1` passed as `--var`, one uncached cookie-less request each, final `dbCount` of the
`[emdash-stream-end]` line: home **15** (expected 14), About **12** (expected 13). Both are within the
limit of 15, so nothing needed reducing; home sits at the limit. The reading-path items add no query (the
posts and projects reads exist on home; the redirect read happens only when an item is missing, at most
once). To be recorded in the PR body and the roadmap at the end of the slice. Over 15 → reduced in site code
first; 50 or more fails the slice.

**Evidence.** Slice 9 status (roadmap): home 12, About 11, limit 15. Unit tests pin "one list query per
collection for 100 entries" and "one link read for 50 steps" against stubbed EmDash functions, as slice 10's
`projects.test.ts` pins its list query.

## R6. The self-assessment as a typed data module **(checked fact)**

**Decision.** `src/data/assessments/wayfinder.ts` exports `wayfinder: Assessment` (`as const satisfies
Assessment`), with every string copied word for word from `src/content/assessments/wayfinder.yaml` (folded
YAML `>-` text joined with single spaces, exactly as js-yaml parses it today). `src/lib/assessment/types.ts`
holds the `Assessment` type with tuple types for the fixed counts: `scale` a 5-tuple whose first and last
elements are the literal types `"Rarely"` and `"Almost always"`, `shifts` a 5-tuple of `Shift`, each with
`statements` a 3-tuple, `post` the template literal type `` `/writing/${string}/` ``. The rules a type cannot
hold (non-empty trimmed text, lower-case hyphenated ids, unique ids, all-different scale labels, the post
slug's character set, no unknown key at run time) are checked by `checkAssessment()` in the same types module
and by its unit test, which runs it on the module and on broken copies (FR-016). `resolveAssessment()` and
`loadAssessments()` go; `src/pages/interactive/wayfinder.astro` and `SelfAssessment.astro` import the module.
A unit test holds `statementSetVersion(wayfinder.shifts)` to **`ec56a808`**, computed on this branch from the
YAML with Astro's own js-yaml and the existing `statementSetVersion()` (FR-015, SC-006).

**Evidence.** `src/lib/assessment/version.ts` hashes `[id, statements]` per shift; the value above is from
the current file. `assessment-rules.ts` lists the rules (strict objects, exactly 5 scale labels from Rarely
to Almost always, all different, 5 shifts with unique ids, 3 statements each, post `/writing/<slug>/`). The
assessment's only readers are `wayfinder.astro`, `SelfAssessment.astro`, `lookup.ts` and their tests.

**Rationale.** Principle VI keeps feature definitions in Git; a TypeScript module needs no loader, no Zod at
run time and no `astro:content`, so it is the plainest typed form. The client island receives the same
props it does today.

**Alternatives considered.** A JSON file with a JSON Schema: no tuple or literal typing in the editor, and
a second validator. Keeping Zod (`astro/zod`) at run time on the module: adds a parser to the server bundle
for a constant; the unit test runs the checks once in the gate instead.

## R7. MDX, the Markdown processor and the sitemap integration **(checked fact)**

**Decision.** Remove `@astrojs/mdx`, `@astrojs/markdown-satteri`, `satteri` and `@astrojs/sitemap` from
`package.json`, `mdx()` from `integrations`, and the whole `markdown` block from `astro.config.mjs`. Nothing
on the site is Markdown after `src/content/` goes.

**Evidence (held: nothing else needs them).**
- `astro@7.4.12` lists `@astrojs/markdown-satteri@^0.4.10` as **its own dependency**
  (`node_modules/astro/package.json`), and Sätteri is the default with no installation
  (docs.astro.build/en/guides/markdown-content/#markdown-processors; docs.astro.build/en/guides/upgrade-to/v7/
  #new-default-markdown-processor-sätteri). The site's direct `@astrojs/markdown-satteri` and `satteri`
  entries exist only for `processor: satteri()` in `astro.config.mjs`; no source file imports either
  (`git grep satteri` finds only the config, the roadmap and three tests).
- `emdash@1.7.0` depends on `marked` and on none of the four; `@emdash-cms/cloudflare`, `@astrojs/cloudflare`,
  `@astrojs/react` and `@astrojs/rss` depend on none of them.
- `@astrojs/sitemap` is not registered since slice 9 (the site serves `/sitemap.xml` itself; comment above
  `integrations` in `astro.config.mjs`); only `tests/unit/site/sitemap.test.ts` and `config-mdx.test.ts`
  name the package.
- `mdx()` is only needed to render `.mdx` (docs.astro.build/en/guides/integrations-guide/mdx/); the only
  `.mdx` left is `src/content/now/now.mdx`, deleted here. `src/` holds no other `.md` or `.mdx`.
- `markdown.syntaxHighlight` applies only to Markdown and MDX
  (docs.astro.build/en/reference/configuration-reference/#markdownsyntaxhighlight); code blocks in bodies are
  EmDash's renderer, untouched.
- The migration CLI parses front matter with Astro's internal helper and js-yaml resolved from Astro's own
  dependencies (`scripts/migrate-content/entries.ts:18-22`), not from the removed packages.

The build test that proved the on-request routes reach no Sätteri import stays (its check becomes simpler:
nothing in the bundle can import it).

## R8. Removing content collections **(checked fact)**

**Decision.** Delete `src/content.config.ts` and everything under `src/content/`. Keep `src/live.config.ts`
(EmDash's live collection, `emdashLoader()`), which is the only remaining `astro:content` import.

**Evidence.** A project may have live collections without build-time ones: `src/live.config.ts` is
"separate from your `src/content.config.ts` for build-time collections, if you have one"
(docs.astro.build/en/guides/content-collections/#live-content-collections). The remaining
`getCollection()` callers are exactly the four readers FR-023 names (`src/lib/now.ts`,
`src/lib/reading-paths.ts`, `src/lib/career.ts`, `src/lib/assessment/lookup.ts`); a component test mocks
`astro:content` (`tests/component/cms/home-page-failure.test.ts`) and changes to mock the new readers.

## R9. Draft-asset pruning and the production build **(checked fact; it did not hold as hoped)**

**Decision.** Delete `pruneDraftAssets` / `src/lib/prune-unreferenced-assets.ts` and its unit test. Replace
the six Astro SVG-component icon imports (`src/icons/{github,linkedin,mail,menu,moon,sun}.svg`) with six
small `.astro` icon components holding the same `<svg>` markup, so the production build emits no file that
nothing loads. Add a production-mode build test (FR-024a) that fails on (a) any file under
`dist/client/_astro/` that no client file and no server file names, and (b) any `/_astro/` name in the
server code with no file in `dist/client/`. Keep `src/lib/build-mode.ts` (`site-origin.ts` uses it).

**Evidence.** A preview-mode build of this branch (`WORKERS_CI=1`, `WORKERS_CI_BRANCH=research-preview`,
no prune) followed by a dry run of `pruneUnreferencedAssets()` on a copy of `dist/client` with the server
directory and the keep-stems the integration passes removed exactly six files:
`github.*.svg`, `linkedin.*.svg`, `mail.*.svg`, `menu.*.svg`, `moon.*.svg`, `sun.*.svg`. These are Astro SVG
components (`import Icon from "../icons/x.svg"`), drawn inline as `<svg>`; Vite still emits each file, and
the bundled `createSvgComponent({ src: "/_astro/<name>" … })` names it, so the server code names a file no
page ever requests. The Astro docs say an SVG import is inlined (docs.astro.build/en/guides/images/#svg-components)
and offer no option to skip the emitted file. Every other `_astro` file (scripts, stylesheets, the eight
font faces, the `src/assets` pictures the image endpoint reads) is named by built code and stays. Without
the prune step, the six icons would be fetchable and unused, which FR-024a forbids. Slice 9's lesson stands
the other way round: with no prune step nothing the server needs can be removed, and test (b) proves it.

**Rationale.** The icons are the site's own public icons, so nothing private leaks, but FR-024a is binding
and the inline markup can be made identical, so the change is invisible. The task first records the
rendered `<svg>` of each icon (attributes included) from the current build and holds the new components to
it in a component test; no visual baseline may move.

**Alternatives considered.** Keeping a narrow prune step for SVGs: FR-024 deletes the step. Moving the icons
to `public/`: they would still be fetchable and unused. `?raw` imports with `set:html`: loses the attribute
passing the components use. Accepting the six files: contradicts FR-024a; rejected, and the spec now
requires the components with exact markup parity (FR-024b).

## R10. Build tests without the file harness

**Decision.** Delete `tests/build/fixture-site.ts` and the build tests that only test content files
(`assessment-validation`, `career-timeline`, `home-sections`, `fixture-site`). Keep the build tests that
show what only the real build shows, through a much smaller helper, `tests/build/site-build.ts`: copy the
repository's site entries to `.cache/build-tests/<uuid>`, run `run-astro.ts` with the given environment
(`WORKERS_CI`, `WORKERS_CI_BRANCH`) and optional whole-file overrides, and return `dist`/`server` paths and
a cleanup. No fixture content option. Users: `on-demand-routes.test.ts` (production mode, plus the
`wrangler.jsonc` override block), `drafts.test.ts` (renamed `production-build.test.ts`: production and
preview builds both build; FR-024a checks), and `local-site.test.ts` (fonts, `_headers`, no built page).
`test:build:content` keeps `on-demand-routes.test.ts` and `production-build.test.ts` until slice 12 retires
the tier.

**Evidence.** `buildFixtureSite()` callers listed in `tests/build/*.test.ts`; only five of its options are
about content files (`assessments`, `readingPaths`, `career`, `now`, `write` for now files).

**Alternatives considered.** Building the repository root in place: collides with `pnpm run build` in the
same gate and leaves a production-mode `dist/`. Deleting the `build` project now: slice 12's (spec
Assumptions).

## R11. One Playwright server on port 4321

**Decision.**
- `playwright.config.ts` keeps one `webServer`: today's fixture command with `--port 4321`, readiness URL
  `http://localhost:4321/writing/`, `timeout` 300 s; `use.baseURL` becomes `http://localhost:4321` and the
  per-project `baseURL`s go. The host stays `localhost` (the seeded server's EmDash setup and every seeded
  spec already use it). The `sections` and `e2e` project names stay (CI and scripts name them); both now
  reach the one server, and folding them is slice 12's test consolidation.
- The specs that ran on the empty server move as follows: `admin.spec.ts` keeps its L1/L2 rows on the seeded
  server (data routes refused, no admin page; after setup EmDash refuses `/_emdash/admin` with no Access
  token instead of sending it to setup, which the row already allows); the "sent to first-time setup" branch
  is no longer reachable and is dropped with a comment (the constitutional reason, Access before first
  serve, is a setup-check item, not a site behaviour). `header-contract.spec.ts` compares a static file
  (`/og-default.png`, answered by the asset layer with `public/_headers`) and the probe page on the one
  server. `blog-fixture.a11y.spec.ts`'s four empty-listing targets move to seeded listings that are empty
  where the seed has one (a topic and a series with no published post; the task checks the seed and adds a
  term with no post if none exists); the landing and all-posts empty states share that empty-state component,
  so the scan of the empty topic page covers its markup (written reason in the spec file).
  `menu.spec.ts`, `no-js.spec.ts`, `shell.spec.ts`, `contact.spec.ts`, `theme-tokens.spec.ts` change only in
  their addresses.
- `scripts/e2e-wrangler-config.ts`, `scripts/lib/e2e-wrangler-config.ts` and their rows in
  `tests/unit/site/config-files.test.ts` go (nothing else uses them); `tests/fixtures/worker/e2e.env` stays
  (the seeded server reads it). The questions database migrations no longer run under Playwright; the
  questions API keeps its Worker integration tests (`pnpm run test:worker`), and the panel tests stub it.
- CI's e2e job keeps `pnpm run build`: it is the CI check that the production build compiles, as `verify`
  runs it locally.

**Ordering (the mechanical step).** The move is one commit on its own, after the readers change and before
the file deletion: (1) retire the first `webServer` and move `baseURL`; (2) change every `4322` to `4321` and
every `127.0.0.1:4321` to `localhost:4321` in tracked text files in one pass; (3) rewrite the three specs
above; (4) run the guarded seeded projects once; (5) commit. `tests/e2e/visual.spec.ts-snapshots/
contact-form-phone-dark-visual-darwin.png` contains the bytes `4322` by chance (binary; SC-011 excludes
binaries) and is not touched. The 51 tracked files that name `4322` today (`git grep -l 4322 -- ':!specs'
':!.specify'`) are listed in `plan.md`.

**Evidence.** `playwright.config.ts` (two servers; the empty one polls `/writing/` because it holds no page);
slice 9 status ("the 4321 server holds no page"); `tests/e2e/admin.spec.ts` comment on EmDash's setup check.

## R12. Don's migration round script

**Decision.** `scripts/operations/migrate-home-about.sh`, shaped like `migrate-pages.sh` with no model step:
guards (a branch preview alias, or `https://www.doncoleman.ca` only, with a typed pause before each round),
reads one commit of `main` with `git archive` of `src/content/career`, `src/content/reading-paths` and
`src/content/now` into a temporary folder, runs the CLI with `--collection career_steps --collection
reading_paths --collection now --content-root <tmp>/src/content` per round, prints and logs (redacted) one
summary line per round and the CLI report's lines Don must act on, records the preview round's commit and
refuses production otherwise, and refuses after the merge unless given a commit. `scripts/operations/lib/
migrate-round.sh` gains two small generalisations: `mr_source` already accepts extra paths (the two other
folders are passed as extras), and `mr_round` accepts more than one collection (a space-separated list
expanded into repeated `--collection` flags); `migrate-posts.sh`, `migrate-pages.sh` and `migrate-projects.sh`
call it as before and their round tests stay green.

The CLI gains one report kind, `path-item`: for each reading-path item, the target is looked up by kind and
slug on the target site (the lookup `write.ts` already does for relation targets) and a missing one is
reported, not dropped (FR-018a). Career related posts already report a missing target (`write.ts:304`).
Award links are `https://` in every real file (the file schema enforced it), so none is lost; the CLI
reports a non-https link anyway (`award-link`) for completeness.

**Evidence.** `scripts/operations/lib/migrate-round.sh` (`mr_source`, `mr_round`); CLI `--collection` is
repeatable (`scripts/migrate-content/cli.ts:38,64`); mappers for all three collections exist
(`entries.ts:534-610`).

## R13. Capturing the reference set from `/sitemap.xml`

**Decision.** `scripts/site-check` `capture` gains `--sitemap <path>` (default stays
`/sitemap-index.xml` for the old references) and `--redirects-config` (read the sources from
`src/config/redirects.ts` instead of a `_redirects` file). Slice 11 runs
`capture --base https://www.doncoleman.ca --sitemap /sitemap.xml --redirects-config --out
specs/057-last-content-from-emdash/reference`. The reference holds `sitemap.xml` and `answers-before.tsv`
(every address the sitemap lists, `/sitemap.xml`, `robots.txt`, every redirect source, the three old
sitemap addresses as 301s and the retired sample post's 404), which is slice 9's shape after its switch.
`compare` needs no acceptance for this slice.

**Evidence.** `capture()` (`scripts/site-check/reference.ts:123`) throws unless `/sitemap-index.xml` answers
200, and production now answers it 301 (slice 9 status), so today's capture cannot run.

## R14. The constitution amendment

**Decision.** Run the `speckit-constitution` skill with this input: remove the "Transition to the CMS"
section; in Principle I remove "the schemas of content still in files" and ", and schema tests for content
still in files"; in Principle III remove "Content still in files changes by pull request, as above."; in
Principle IV remove "and, for content still in files, content collections with schemas and the official MDX
and sitemap integrations" from the examples; remove the follow-up TODO that asked for this; record issue
#243 as moot. Bump: **PATCH (5.0.1)**, settled in spec FR-030 under the constitution's Governance rule
(MAJOR is removing or redefining a principle; none is): every removed sentence names content in files or
a stage the roadmap has finished, so no plan that met 5.0.0 fails 5.0.1 and none that failed passes. The
skill is given 5.0.1 as input and writes the Sync Impact Report; if its analysis reaches another category
it stops and the PR asks Don.

**Evidence.** Constitution 5.0.0, Sync Impact Report follow-up ("Remove the Transition section … when no
content is left in files (roadmap slice 11)"); the Transition section's own last line.

## R15. CI tiers and the release gate

**Decision.** `scripts/ci/changed-paths.ts` loses its content-file pattern, so no path is content-only
(FR-028); a unit test asserts a former content path is `full`. The tier, `test:build:content` and the CI
step that calls it stay for slice 12. `verify` keeps every step (`lint:secrets`, `lint`, `typecheck`, `test`,
`build`, `test:e2e`); `verify:quick` unchanged. `test:e2e:parallel` keeps its project list.

**Gate time (SC-010).** Removing the second server takes one Worker start (about 2 s) and one D1 migration
run off every Playwright run, and the deleted build tests remove four harness builds (sync mode) from
`test:build`; no new suite is added. The measure is taken from CI, with no local full gate (SC-010): the
median wall time of the last three green `verify` runs on `main` before the branch's first push, against
the PR's last green `verify` run; it passes within 10%. Both figures are recorded in this file and the PR.

**Measured (T066, 2026-12-07).** `main` before the branch: full-tier CI runs 47748248991 (674 s), 47697584176
(610 s) and 47579298618 (523 s), median 610 s; docs-tier runs are left out because they skip the gate. PR #251,
run 47833493786: 578 s from the first job starting to `verify` finishing, 5% under the median, so SC-010
passes. The local full `pnpm run verify` took 292 s (3,335 unit and component tests, 247 worker and build
tests, 2,028 Playwright tests), peak memory 6.5 GB under the guard.

## R16. Cost (Principle IX)

**Decision.** USD 0 a month added. The home and About pages are already drawn on request and cached
(slice 9); this slice adds two list queries to an uncached home render and two queries to an uncached About
render, one purge tag each per publish of the three collections (a handful a month), about 10 rows in D1 and
nothing in R2. The site stays on Workers Free.

## R17. Seed fixture additions (FR-026)

**Decision.** `seed/fixtures.json` changes only as needed by a test:
- **Now:** a second published entry with an earlier `updated` (the older is ignored), and a draft with the
  latest `updated` (never shown). The "none" case and the `publishedAt` tie are unit-tested on the reader
  (a seeded server always has its published entry).
- **Reading paths:** `fixture-path-one` items become today's file fixture's items (`fixture-post-02`,
  `fixture-old-address` (followed by the rename), `fixture-missing-post` (left out), `every-part`) plus
  `fixture-post-02` again (shown once); `fixture-path-two` keeps the project items (`fixture-old-project`
  rename, `draft` project left out); add `fixture-path-three` at position 2 and `fixture-path-four` and
  `fixture-path-five` at positions 3 and 4, so two paths share a position (ordered by title) and a fifth is
  dropped; add a path whose every item is missing (left out) and a draft path (never shown).
- **Career steps:** `02-second-role` gains a related post that is a draft (left out) and a repeated one
  (shown once), and an award whose link is `http://` (shown without a link); `03-current-role` gains a
  `next_move` (drawn, since it is no longer the newest); a fourth published step, `04-newest-not-present`,
  newest by `start`, with an `end` month instead of `present` and a `next_move`, is still drawn as the current
  role with its next move left out (rule 25). A draft step is never
  shown.
- Nothing is added to `seed/seed.json` (no model change, spec Assumptions).

**Consequence.** The seeded counts the existing specs assert (home sections, timeline length, categories)
change once and are rewritten with fixed expectations in the same task.

## R18. What the readers' callers and helpers lose

**Decision.** Deleted with no importer left (each search recorded in the task, FR-024): `src/content/
collections/*-rules.ts` (constants the seed tests need move to `src/lib/content-model.ts`, as slice 10 did
for projects), `src/lib/now.ts`, `src/lib/reading-paths.ts`, `src/lib/career.ts`, `src/lib/assessment/
lookup.ts` (its two id helpers move to `src/lib/assessment/ids.ts`), `src/lib/content/file-format.ts`,
`src/lib/content/dates.ts`, `src/lib/content/schema-fields.ts`, `scripts/fixture-images.ts` (the image-folder
check's last remnant, with `tests/unit/site/fixture-images.test.ts`). Kept: `src/lib/content/errors.ts`
(the migration path helpers in `addresses.ts` still use it until slice 12), `career-view.ts`,
`career-filter.ts`, `reading-path-view.ts` (rewritten on the new shapes), `build-mode.ts`.

## R19. Visual baselines

**Decision.** Refreshed, on both platforms (`.claude/skills/_shared/visual-baselines.md`), only if their
visual test fails after the change: `home-now-start-here-*` (the seeded Now line and Start here paths now
come from the seed, not the file fixtures) and `career-timeline-*` (the added seeded step). The
`self-assessment-page-*` shots must stay byte-identical (FR-015); the port move and the icon change move no
shot (R9, R11). Every other baseline waits for slice 12.
