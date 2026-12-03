# Plan: fixture seed, seeded test server and content migration scripts

Chore slug `fixture-seed-migration-tools`, branch `chore/fixture-seed-migration-tools`.
Issue: [#219](https://github.com/drcdev/dcc-web/issues/219), slice 6 of `docs/emdash-roadmap.md`.
Plan written 2026-12-03 against `origin/main` 3307e89f, EmDash 1.7.0, `@astrojs/cloudflare` 14.4.9,
Astro 7.4.12, Wrangler 4.169.1, `@playwright/test` 1.65.1.

## Goal

Prepare the tests and tools that the content move (slices 8 to 11) needs, with no change a visitor
can see. The fixture posts, projects, pages, career steps, reading paths and Now entry under
`tests/fixtures/` gain an EmDash twin in a committed fixture seed, `seed/fixtures.json`, which is
loaded into a fresh local D1 on the Playwright fixture server through EmDash's own setup call. The
seed also holds one of each built-in block the site will use (a code block with a file name, a table
and a captioned image), drawn by EmDash's `<PortableText>` on a fixture-only page, so the visual,
accessibility and CSP checks run on EmDash's renderers from now on and an EmDash upgrade that changes
their markup fails the gate. One-off migration scripts under `scripts/migrate-content/` read the
current content files, convert the bodies with `emdash/client`, upload and relink the images, and
write drafts, matched by slug so a re-run is safe. Don runs them against production in slices 8 to
11; agents never do (decisions 4 and 14). The scripts are deleted in slice 12.

## What "one Playwright server" means in this slice

Verified against the code, not assumed:

- EmDash's setup route (`node_modules/emdash/src/astro/routes/api/setup/index.ts`) applies only the
  seed bundled at build time by `virtual:emdash/seed`
  (`src/astro/integration/virtual-modules.ts`, `generateSeedModule`), resolved in the order
  `.emdash/seed.json`, `package.json` `emdash.seed`, `seed/seed.json`, from the project root. Content
  entries are applied only with `includeContent: true`, at most 500 queries and 5 media downloads a
  request (`seedComplete: false` means "post again"), and a second call answers 409
  `ALREADY_CONFIGURED`.
- So fixture content reaches a database through the setup call only in a build whose bundle holds
  the fixture seed. The production build bundles `seed/seed.json` (model only), and the roadmap's
  slice 0 result says fixture content stays out of it. The real-site E2E server on port 4321 serves
  the production build and cannot be seeded with fixtures through setup.
- The fixture site on port 4322 is already a separate test build of the same code
  (`scripts/build-fixture-site.ts` copies `src/` into `.cache/fixture-site`). Writing the fixture
  seed to `.cache/fixture-site/.emdash/seed.json` bundles it there and nowhere else, because
  `.emdash/seed.json` is resolved against that build's own root.
- Public routes still read files until slices 8 to 11, and about 33 specs still assert real-content
  pages on 4321. Neither server can be removed in this slice without rewriting those specs, which
  is the content slices' work.

So in this slice: **the fixture server on 4322 becomes the one seeded server.** It serves the
file-based fixture pages as today and, beside them, the EmDash fixture content in a fresh local D1.
No third server is added, the 4321 server is unchanged, and the server count stays at two. Each
content slice moves its specs from 4321's real content onto the seeded fixture content; when slice
11 removes the last file content, the 4321 real-content server has nothing left to test and goes,
leaving the seeded server. That reverses the roadmap's sentence that the 4322 build "is deleted in
slice 11": what slice 11 deletes is the builder's file copying, while a test build that bundles the
fixture seed stays. This is the fork recorded under "Decisions" below.

## Decisions

- [x] **Which server survives as the single Playwright server. Decided by Don on 2026-12-03:
  option A**, the fixture build on 4322, with the fixture seed bundled as `.emdash/seed.json` and
  applied by the setup call. The two options and their costs are kept below as the record.
  - **(A, recommended, and the one this plan builds)** The fixture build on 4322, with the fixture
    seed bundled as `.emdash/seed.json` and applied by the setup call. It follows the roadmap's
    recorded slice 0 result ("seeds through the setup call, not `emdash seed`"), uses only
    EmDash's own setup route, and keeps fixture content out of the production bundle. Cost: the
    end-state server is a test build, not the production build; it differs from production in
    the bundled seed, the fixture-only probe pages and the lowered project filter threshold, as
    the fixture site does today. The roadmap's slice 6 and 11 wording is corrected to match (W8).
  - **(B)** The production build on 4321. Setup applies the real model, then a loader writes the
    fixture content through EmDash's REST API with an API token inserted into the local D1 by SQL
    (Access mode has no other local sign-in on a built Worker; `devBypass` works only under
    `astro dev`, `src/astro/routes/api/auth/dev-bypass.ts`). Keeps one build identical to
    production. Cost: the harness depends on EmDash's internal token table and hashing, which can
    change in any minor release, and W5 and W6 are rebuilt around 4321.
  - The work items below are written for (A), the option Don chose.

Judgment calls made in this plan (no decision needed; listed for the PR body):

1. **Seed validation runs in the unit tests, not a new CI step.** `emdash seed <path> --validate`
   (`src/cli/commands/seed.ts`) only calls `validateSeed` from `emdash/seed` and exits; it ignores
   warnings. The new unit test calls the same `validateSeed`, requires no errors and no warnings, and
   runs in CI's `static` job through `pnpm run test:unit`, as `tests/unit/content-model/seed.test.ts`
   already does for `seed/seed.json`. No new script or workflow step, so no change to the
   `workflows.test.ts` job map. The roadmap line is reworded in W8.
2. **`seed/fixtures.json` is a whole seed** (the model plus fixture content), so `validateSeed` checks
   it whole and the builder copies it as is. A unit test holds everything in it except `content`
   and taxonomy `terms` equal to `seed/seed.json`, so the model keeps one source.
3. **Seed images are files the fixture site serves itself, not `$media`.** `$media.file` does not load
   under workerd (roadmap slice 0, question 8), and `$media.url` refuses loopback and private
   addresses (`validateExternalUrl` in `src/security/ssrf.ts`). Image fields hold the value shape
   EmDash itself writes for an external picture (`provider: "external"`, `src`, as `applySeed` does
   with `skipMediaDownload`), and body images hold `asset.url`, both pointing at
   `/fixture-media/...`, which the builder copies into the fixture site's `public/`. The media
   library upload path is exercised by the migration scripts' local dry run (W4), not by the seed.
4. **The table gets its site renderer now.** EmDash's `Table.astro` writes `style="min-width: …"`
   and `<col style>` (lines 137 and 143), which the CSP blocks. Decision 15's exception gives the
   table a site renderer "in the slice that first needs it", and this slice is the first to put a
   table under the CSP check. It lives in `src/components/portable-text/` so slice 8 imports it;
   no page imports it yet, so the production build does not change.
5. **The seed's content is generated once by the migration converter from the fixture files,** then
   committed and edited by hand afterwards. There is no test that pins the seed to the files: each
   content slice deletes the file fixtures it replaces, so the two are meant to drift apart.
6. **The migration scripts never update an existing entry.** An entry whose slug exists is skipped
   and reported, so a re-run fills gaps only and never overwrites Don's hand repairs or a published
   entry. Media uploads are not duplicated on a re-run: EmDash's upload handler reuses a file with
   the same content hash (`api/handlers/media-upload.ts`, `findByContentHash`).
7. **The seeding step is a Playwright setup project** (project dependencies), not a shell wrapper
   around `wrangler dev`, because it is Playwright's documented way to prepare state before tests,
   and it runs after the web servers are up.
8. **One pull request.** The scope is L, as the roadmap sizes it. W1 to W4 (migration scripts) touch
   nothing W5 to W7 touch, so if the verify gate stalls on the Playwright work, W1 to W4 can be cut
   into their own pull request without rework.

## Acceptance

Before-measurements and their sources:

| Measurement | Before | Source |
|---|---|---|
| Fixture-site build (`pnpm run build:fixtures`) | 11 s, 3.3 GB peak | `specs/053-emdash-install/research.md` (R16, 2026-12-02) |
| Seeding a fresh local D1 through setup on a production build | about 4 s | roadmap, slice 0 question 8 |
| CI `e2e` job | 10 min 7 s (build 23 s, `test:e2e:parallel` 7 min 10 s, `test:budget` 1 min 14 s) | CI run 47164578971 on `main`, 2026-12-03 |
| Visual baselines | 66 per platform (132 files) | `tests/e2e/visual.spec.ts` header |

Criteria:

1. `seed/fixtures.json` exists. `validateSeed` returns no errors and no warnings for it, and the
   conformance test (W5) passes: every content collection and field it uses is in `seed/seed.json`,
   every required field is set, only `category` and `tag` terms are used, every relation names a
   seeded entry, and there is at least one entry in each of `posts`, `pages`, `projects`,
   `career_steps`, `reading_paths` and `now`. It holds the 16 fixture posts the fixture site has
   today (13 generated, `text-only`, `long-title`, `every-part`), the 5 fixture projects, the
   `sections` and `contact-form` pages, the 3 valid career steps, the 2 fixture reading paths, the
   Now entry, and one post, `built-in-blocks`, with exactly one code block with a file name, one
   table and one image with a caption.
2. `seed/seed.json` is unchanged and `tests/unit/content-model/seed.test.ts` still passes (the
   production bundle holds no fixture content).
3. Every Playwright run starts the 4322 server on a fresh D1 and the `fixture-seed` setup project
   reports `seedComplete: true`; `/built-in-blocks/` on 4322 answers 200 with the three blocks.
4. On `/built-in-blocks/`: no CSP violation is reported, the policy carries no `'unsafe-inline'`,
   axe finds nothing at 390 and 1280 px in both themes, and 4 new visual baselines per platform
   (`built-in-blocks-{phone,desktop}-{dark,light}`) match.
5. **No existing baseline changes.** `git diff --stat origin/main -- tests/e2e/visual.spec.ts-snapshots/`
   lists only the 8 added files (4 `-darwin.png`, 4 `-linux.png`). Budget and API tests pass
   unchanged (roadmap "Done when" for every slice).
6. **The production build does not change.** `dist/client` from `pnpm run build` on this branch and
   on `origin/main` hold the same file list and byte-identical HTML.
7. The migration unit tests pass (W1 to W3), and the local dry run (W4) against `astro dev` on the
   real content model creates drafts only, and a second run creates and uploads nothing.
8. The fixture build stays within 15 s and 3.6 GB peak (about 10 percent over the before figure);
   the setup project seeds in under 15 s. The CI `e2e` job grows by no more than 1 minute.
9. `pnpm run lint`, `pnpm run typecheck`, `tests/unit/site/no-content-reads.test.ts` and
   `tests/unit/content/no-real-content-in-tests.test.ts` pass: no route under `src/` imports
   `emdash`, and no test names a real entry.

**The review phase re-runs under the guard:** the fixture build time and peak
(`/usr/bin/time -l bash scripts/run-guarded.sh 300 pnpm run build:fixtures`), criterion 6 (two
`pnpm run build` runs, one in a temporary `git worktree` of `origin/main`, sequentially, each under
`bash scripts/run-guarded.sh 600`), and the W4 dry run. The CI `e2e` time is read from the pull
request's run.

## Scope

**In:**

- `seed/fixtures.json`, its generator and its conformance test.
- The fixture builder bundling it, a fixture-root Wrangler config with `CONTENT_DB` and `MEDIA`, the
  fixture media files and a fixture-only `/built-in-blocks/` page.
- The 4322 web server on fresh persisted state; a `fixture-seed` Playwright setup project that every
  project depends on.
- The table site renderer (component only, used by the fixture page) and the checks on
  `/built-in-blocks/` (one new spec, a11y and visual subjects, 4 new baselines per platform).
- `scripts/migrate-content/`: body converter, entry mapping for the six collections, idempotent
  draft writer over `emdash/client`, a CLI with `--collection` and `--dry-run`, and the local dry run.
- Docs: `docs/testing.md` (servers, setup project, visual coverage), the roadmap's slice 6 section
  and the slice 6 and 11 sentences on the fixture build, and a pointer in `docs/content-model.md`.

**Out (follow-ups for the PR body):**

- Moving any 4321 spec onto seeded content, and any template reading EmDash: slices 8 to 11.
- Site CSS for the built-in blocks in both themes, beyond what axe needs on the probe page: slice 8,
  which then refreshes the 4 `built-in-blocks` baselines (a predicted diff).
- Menus (`nav` to the `header` and `footer` menus): the scripts report them; slice 9 writes them.
- Project-story specifics beyond the generic conversion (parts as headings are already plain
  Markdown headings; the Options table's ticks and the chosen-option bold, the SVG diagrams through
  the `diagram` field): the scripts report them; slice 10 extends the mapping.
- The Wayfinder post's six component lines and `<SelfAssessment />`: reported for hand repair
  (decision 15); slice 8.
- `docs/operations.md` belongs to slice 7 (#220, running alongside); this slice does not create or
  touch it, to avoid a conflict. How Don runs the scripts lives in the CLI's `--help` and in the
  roadmap's slice 6 section.
- Deleting `scripts/migrate-content/`: slice 12.

**What slices 8 to 11 pick up:** each one (1) writes its tests against the seeded fixture entries on
4322, moving its specs off 4321; (2) Don runs `node scripts/migrate-content/cli.ts --collection <name>`
against production with his own token and checks the drafts (roadmap step 3); (3) the switch-over
deletes that collection's file fixtures from the builder.

## Constitution Check

- **I. Test-First:** every code item starts with a failing test at one named layer (below). The seed
  is the committed fixture file Principle I names for integration tests against seeded content.
- **II. Automated Release Gate:** no check is skipped or loosened; one setup project and one spec
  are added; criterion 5 forbids changing a baseline.
- **III. Human Review:** one pull request from `drc-agents`, Don approves. No agent writes to
  production or the preview database; Don runs the migration scripts later (decisions 4 and 14).
  The scripts write drafts only and never publish or update an entry.
- **IV. First-Party Before Custom:** EmDash's own setup route, seed format, `validateSeed`,
  `emdash/client` (`EmDashClient`, `markdownToPortableText`, the Access header helpers) and
  `<PortableText>`; Playwright project dependencies; Astro's adapter-read `wrangler.jsonc`. Custom
  code, with the first-party option considered: the body repairs (`markdownToPortableText` does not
  split a code info string, unwrap `<Figure>` or upload images; `emdash import` handles WordPress
  only); the model-conformance test (`validateSeed` does not check content against fields); the
  table renderer (decision 15's CSP exception). The CLI `emdash content create` was considered for
  the writer and falls short: it has no conversion or relinking step, so the script would shell out
  per entry with no shared slug lookup.
- **V. Cached by Default:** no public route changes; the probe page is server-rendered in the
  fixture build only, like `header-probe.astro`. The production build is unchanged (criterion 6).
- **VI. Content in the CMS, Code in Git:** bodies in the seed and from the scripts hold built-in
  blocks only; the table's site renderer is the one exception decision 15 allows.
- **VII. Private Data:** no visitor data; fixture text is neutral; the scripts write no personal data
  and print no token.
- **VIII. Cloudflare Best Practices:** local D1 and R2 only, through `wrangler dev --persist-to`;
  no binding, account resource or production configuration changes; the content model is not
  changed.
- **IX. Cost Ceiling:** $0 added.
- **X. Accessible, Fast and Private:** the new probe page is under axe and the CSP check; budget
  pages and their bytes are unchanged.
- **XI. Spec Kit Workflow:** `/chore` pipeline on its own branch; parallel slice 7 (#220) edits
  `docs/operations.md`, which this plan does not touch; `docs/emdash-roadmap.md` may be edited by
  both, so the slice 6 section is the only part this branch changes.
- **Transition to the CMS:** every collection stays in files and is served from files; nothing is
  served from both places; prerendering unchanged; no public page reads the CMS (backups-first rule
  untouched). The seed and scripts are the tools the Transition section expects before each move.

## Work items

Every test command runs under the guard, foreground, from the worktree root, with the named files
only. A Playwright command starts both web servers (it needs `pnpm run build` first for 4321, run as
`bash scripts/run-guarded.sh 600 pnpm run build`). Before any Playwright run, check that ports 4321
and 4322 are free (`lsof -iTCP:4321 -iTCP:4322 -sTCP:LISTEN`): a sibling worktree's server would be
reused and test the wrong code. If either is held, stop and leave that run to the orchestrator or
CI.

### W1 Body converter

- **Files:** `scripts/migrate-content/body.ts` (new), `tests/unit/migrate-content/body.test.ts` (new).
- **What:** `convertBody(source, { resolveImage })` turns a Markdown or MDX body into Portable Text
  with `markdownToPortableText` from `emdash/client`, then repairs what it does not do: removes MDX
  `import` lines; splits a code fence's info string (`ts caption="x"`) into `language` and `filename`
  (a caption that does not look like a path is still the file name, with a report line); replaces a
  `<Figure caption="…">` around one image with that image block carrying the caption; hands every
  image reference to `resolveImage` and writes the result into the block; drops any other component
  line (`<PracticalApplication>`, `<SelfAssessment />`, `<CareerTimeline />` and the rest) and reports
  its name and line; reports inline HTML that becomes plain text. Returns `{ blocks, report }`.
- **Test:** new-first. Primary layer **unit** (pure function). Inputs are inline neutral strings plus
  `tests/fixtures/posts/valid/every-part.mdx` (code with caption, table) and a `<Figure>` example.
- **Run:** `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/migrate-content/body.test.ts`
- [x] W1 done

### W2 Entry mapping for the six collections

- **Files:** `scripts/migrate-content/entries.ts` (new), `tests/unit/migrate-content/entries.test.ts`
  (new).
- **What:** reads a content root laid out like `src/content/` (front matter through Astro's own
  `parseFrontmatter` and `js-yaml`, loaded as `tests/helpers/content.ts` loads them; addresses from
  `src/lib/content/addresses.ts`) and maps each entry to `{ collection, slug, status: "draft", data,
  taxonomies, images, relations, report }` by the "From files" table in `docs/content-model.md`:
  posts (`topics` to `category`), projects (`status` to `project_status`, `themes` to `tag`,
  `replacedBy` to a relation by slug), pages (`path` from the file path, `template` from the address,
  `intro` fields, About's body split at `<CareerTimeline />` into `content` and `content_after`, `nav`
  reported for slice 9), career steps (`posts` to a `related_posts` relation by slug), reading paths
  and Now (`open_to` and `open_to_link_label` from the body's sentence and link). `draft` and
  `visible` become reported notes, since every written entry is a draft.
- **Test:** new-first. Primary layer **unit**. The content root in the test is `tests/fixtures/`
  (laid out per collection by a small helper), never `src/content/`, so no real entry is named.
- **Run:** `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/migrate-content/entries.test.ts`
- [x] W2 done

### W3 Idempotent draft writer and CLI

- **Files:** `scripts/migrate-content/write.ts` (new), `scripts/migrate-content/cli.ts` (new),
  `tests/unit/migrate-content/write.test.ts` (new).
- **What:** `writeEntries(entries, client)` over a narrow interface that `EmDashClient` satisfies
  (look up by slug, create, upload media, list and create terms). For each entry: if the slug exists
  in the collection, skip and report; else upload its images (field images and body images, through
  `mediaUpload` with alt and caption) and relink them, create any missing term, resolve relations to
  ids (an unresolved relation is reported and left out), and `create` with `status: "draft"`. It
  never calls `publish`, `update`, `schedule` or `delete`. SVG files are reported for hand upload
  through the `diagram` field (slice 10). `cli.ts` parses `--collection <name>` (repeatable),
  `--content-root` (default `src/content`), `--dry-run` (maps and reports, writes nothing) and
  `--dev-bypass` (local `astro dev` only); otherwise reads `EMDASH_URL` and `EMDASH_TOKEN` and, for
  Access, the `EMDASH_HEADERS` service-token headers through `emdash/client/cf-access`. It prints
  counts and the hand-repair report, writes it to `.cache/migrate-content/report.json`, and never
  prints the token. `--help` says who runs it against what (Don, with his own token, in slices 8 to
  11) and that it is deleted in slice 12.
- **Notes from W1:** `convertBody`'s `resolveImage` callback returns `{ url, mediaId? }`, so W3's
  upload step returns that shape (the uploaded file's URL and its media id). A code fence's file
  name is read from `caption=`, `title=` or `filename=` in the info string.
- **Test:** new-first. Primary layer **unit**, with an in-memory fake of the interface: a second run
  creates and uploads nothing; an existing entry is never changed; every create is a draft; no
  publish-like call is made; relations resolve within one run and across runs. The CLI's argument
  parsing is a pure function tested in the same file; the network path is proven by W4, not here.
- **Run:** `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/migrate-content/write.test.ts`
- [x] W3 done

### W4 Local dry run of the migration scripts

- **Files:** none committed beyond a results paragraph in the roadmap (W8).
- **What:** against `astro dev` on the real site (port 4330, `.wrangler/` state moved aside first),
  POST `/_emdash/api/setup` with `{"title":"dcc-web","includeContent":false}` (quickstart section 3
  of `specs/053-emdash-install/`), then run
  `node scripts/migrate-content/cli.ts --dev-bypass --collection posts` twice, then all collections.
  Under `astro dev` EmDash's Access mode falls back to sessions and dev bypass
  (`src/astro/middleware/auth.ts`, `handleEmDashAuth`), so no token exists. Record: entries created
  per collection, images uploaded, the report's hand-repair lines, and that the second run created
  and uploaded nothing. Real content is read but stays local; nothing is committed from it.
- **Test:** `no behaviour: n/a (a one-time end-to-end check of W1 to W3 against EmDash's real API; its
  result is recorded, and the unit tests are the gate)`.
- **Run:** `bash scripts/run-guarded.sh 900 pnpm exec astro dev --port 4330` in the background,
  stopped afterwards; the CLI calls each under `bash scripts/run-guarded.sh 300`. The review phase
  re-runs it.
- **Results (2026-12-03):**
  - Run 1 (empty local database, `--dev-bypass`, posts then all): created posts 5, projects 6,
    pages 8, career_steps 7, reading_paths 2, now 1 (29 drafts; all stored as `draft`). 24 uploads
    (13 with the posts, 11 with the rest), 22 media items stored (the library reused 2 by content
    hash), 17 terms created (6 with the posts, 11 with the rest).
  - Report lines by kind and collection: component 8 (posts) and 9 (pages: `<SideImage>` dropped
    from the About body); inline-html 11 (posts) and 3 (pages, the contact `<div slot="note">`);
    nav 7 (pages, "menu header, position N: slice 9 writes the menus"); story-visuals 6 (projects);
    draft 1 (posts) and 1 (pages); visible 1 (pages: `visible: false` written as a draft);
    code-caption 1 (posts). Examples: "component <WideImage> dropped",
    "2 story visuals (today, architecture) are not carried".
  - Run 2 (same database, all collections): created 0, skipped 29, uploaded 0, terms created 0.
  - W3 questions, checked in the stored entries: `references: { replaced_by: [id] }` on the child
    works (Tempo's `replaced_by` reads back as Cadence); `references: { related_posts: [ids] }` on
    the parent works (a career step reads back its posts); `taxonomies: { category|tag: [slug] }`
    works (checked through `/content/<collection>/<id>/terms/<taxonomy>`); the image field shape
    `{ provider: "local", id, src, alt, caption }` is stored and EmDash fills in filename, size and
    mime type; body images `asset: { url, _ref }` are kept as written.
  - Two defects found and fixed test-first in `write.ts` (red run: 2 failed, then 14 passed):
    (1) `createTerm` answers `{ term }` but the client's type says a bare term, so the new term's
    slug was undefined and the create was rejected; the writer now accepts both. (2) A picture in
    the second body field (`content_after`, the About page) replaced that whole field with an
    image object, which the server rejected; pictures in any array (body) field are now only
    swapped in place.
  - Minor, not changed: a new category label is title-cased from its slug, so `agentic-ai` is
    stored as "Agentic Ai"; Don can rename it in the admin when he checks the drafts.
- [x] W4 done

### W5 Fixture seed and the fixture build that bundles it

- **Files:** `seed/fixtures.json` (new, generated), `scripts/migrate-content/fixture-seed.ts` (new
  generator), `tests/fixtures/seed/built-in-blocks.md` (new source of the blocks post),
  `scripts/build-fixture-site.ts`, `tests/unit/content-model/fixture-seed.test.ts` (new),
  `tests/unit/site/fixture-site-content.test.ts`.
- **What:** the generator builds a whole seed from `seed/seed.json` plus content converted by W1 and
  W2 from the fixture files the fixture site uses, the 13 generated posts (`generateFixturePosts`)
  and `built-in-blocks.md` (a code fence with a path caption, a table, a `<Figure>` around
  `tests/fixtures/assets/sample.png`), with every image resolved to a `/fixture-media/...` URL
  (judgment call 3) and the topic and theme terms the fixtures use. It is run once and the output
  committed; it is not run in the gate. `prepareFixtureSite` then also writes
  `.cache/fixture-site/.emdash/seed.json` (a copy of `seed/fixtures.json`), a fixture-root
  `wrangler.jsonc` that declares only `CONTENT_DB` (D1) and `MEDIA` (R2) for local use and leaves
  everything else to the adapter's defaults (so asset handling and the probe page behave as today),
  copies the images the seed references into `public/fixture-media/`, and copies the W7 probe page.
- **Test:** new-first. **Unit** for the seed (`fixture-seed.test.ts`: `validateSeed` with no errors
  or warnings; model part equal to `seed/seed.json` apart from terms; the conformance rules in
  Acceptance 1; the blocks post's three blocks). **Unit** for the builder's layout, extending
  `fixture-site-content.test.ts` (existing pattern: prepare into a temporary root, read files):
  `.emdash/seed.json` equals the committed seed, the root config declares exactly the two bindings
  and no `assets` rules, every `/fixture-media/` URL in the seed has its file. That only the fixture
  bundle holds content is already pinned by `seed.test.ts` (no change).
- **Run:** `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/content-model/fixture-seed.test.ts tests/unit/content-model/seed.test.ts tests/unit/site/fixture-site-content.test.ts`,
  then once `bash scripts/run-guarded.sh 300 pnpm run build:fixtures` to see the bundle build.
- [ ] W5 done

### W6 Seeded fixture server and the setup project

- **Files:** `playwright.config.ts`, `tests/e2e/fixture-seed.setup.ts` (new),
  `tests/unit/site/config-files.test.ts`.
- **What:** the 4322 command becomes
  `rm -rf .cache/fixture-state && pnpm run build:fixtures && pnpm exec wrangler dev --config .cache/fixture-site/dist/server/wrangler.json --ip 127.0.0.1 --port 4322 --persist-to .cache/fixture-state --env-file tests/fixtures/worker/e2e.env`
  (fresh D1 and R2 on every start; the dummy variables EmDash reads). A `fixture-seed` project
  (`testMatch: /fixture-seed\.setup\.ts$/`) posts `{"title":"dcc-web fixtures","includeContent":true}`
  to `http://localhost:4322/_emdash/api/setup` until `seedComplete` is true (bounded number of
  tries), accepts 409 only when `/built-in-blocks/` then answers 200 (a reused local server that is
  already seeded), and fails with the response otherwise. Every other project lists it in
  `dependencies`. The pin "every Playwright project exactly once across `test:e2e:parallel` and
  `test:budget`" counts a project that other projects depend on as covered, since Playwright runs
  dependencies of every selected project.
- **Test:** new-first, **unit over config** (`config-files.test.ts`): the 4322 command rebuilds,
  starts on fresh persisted state and passes the env file; every project but `fixture-seed` depends
  on it; the setup file is matched by no spec project; the coverage pin as above. The setup file is
  itself exercised by every Playwright run (W7's run).
- **Run:** `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/site/config-files.test.ts`
- [ ] W6 done

### W7 Built-in blocks page, table renderer and their checks

- **Files:** `src/components/portable-text/BlockTable.astro` (new),
  `tests/component/portable-text/BlockTable.test.ts` (new), `tests/fixtures/server/built-in-blocks.astro`
  (new, copied by W5 to `src/pages/built-in-blocks.astro` in the fixture build),
  `tests/e2e/built-in-blocks.spec.ts` (new, `sections` project), `tests/e2e/a11y.spec.ts`,
  `tests/e2e/visual.spec.ts`, `playwright.config.ts` (`FIXTURE_SITE_SPECS` gains the spec), 4 new
  `-darwin.png` baselines.
- **What:** `BlockTable` draws a Portable Text table node with no `style` attribute, inside a
  labelled scroll region that takes keyboard focus, reusing class names already in the site's CSS
  (as `ScrollTable` does) so the global stylesheet does not change. The probe page
  (`prerender = false`, `noindex`) reads the `built-in-blocks` post with EmDash's query API and
  draws its body with `<PortableText>` from `emdash/ui`, passing `BlockTable` for `table`, inside an
  `<article>` with the site's stylesheet. It imports no file-content code (the Sätteri bundling
  limit found in slice 4). If axe fails on EmDash's default styles, the smallest rules that fix it
  go in the probe page's own `<style>`, not in `src/styles/`; slice 8 owns the real block CSS.
- **Test:** new-first. **Component** (primary for the renderer): no `style` attribute, rows and cells
  kept, the scroll region's label and `tabindex`. **E2E** `built-in-blocks.spec.ts` (primary for the
  page, because only the running fixture Worker with its seeded D1 shows EmDash's renderers on the
  wire): code with its file name, the table through `BlockTable`, the image with its caption, no
  CSP violation (`csp-violations.ts`) and no `'unsafe-inline'` in the policy. **Accessibility**
  (`a11y.spec.ts`, fixture list) and **visual** (`visual.spec.ts`, element shot of the article,
  `built-in-blocks-{phone,desktop}-{dark,light}`): second layers with their reason, the template
  rule (Principle X; roadmap, "Built-in blocks are tested as a reader sees them"), written in the
  spec comments. Update the visual spec's header count (66 to 70 per platform).
- **Baselines** (`.claude/skills/_shared/visual-baselines.md`): this item adds subjects and changes
  no snapshotted surface. The implement subagent writes only the new macOS images:
  `bash scripts/run-guarded.sh 900 pnpm exec playwright test --project=visual -g "built-in-blocks" --update-snapshots=missing`.
  The **orchestrator** makes the Linux images with `pnpm run test:visual:update:linux` (whole visual
  project in `container`, or Docker) before the gate, and checks criterion 5: only the 4 new
  `-linux.png` files appear.
- **Run:** `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/component/portable-text/BlockTable.test.ts`;
  `bash scripts/run-guarded.sh 600 pnpm run build`; then
  `bash scripts/run-guarded.sh 900 pnpm exec playwright test tests/e2e/built-in-blocks.spec.ts`;
  `bash scripts/run-guarded.sh 900 pnpm exec playwright test --project=a11y -g "built-in-blocks"`;
  `bash scripts/run-guarded.sh 900 pnpm exec playwright test tests/e2e/header-contract.spec.ts`
  (the existing probe page still reaches the Worker under the new fixture config).
- [ ] W7 done

### W8 Documentation

- **Files:** `docs/testing.md` ("Servers and the build layout", "Layers", "Real content in tests",
  "Visual coverage"), `docs/emdash-roadmap.md` (the slice 6 section gains its results and the W4
  dry-run figures; the slice 6 bullet on `emdash seed --validate` and the slice 11 and "Test
  simplification" sentences on which server survives are corrected per the decision above),
  `docs/content-model.md` (one line: fixture content lives in `seed/fixtures.json`, never in
  `seed/seed.json`).
- **Test:** `tests/unit/site/docs-content-structure.test.ts` and the unit tests that read `docs/`
  (existing). `docs/content-model.md` is held equal to the seed by `description.test.ts`; the added
  line names no field.
- **Run:** `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/unit/site/docs-content-structure.test.ts tests/unit/content-model/description.test.ts`
- [ ] W8 done

Order: W1, W2, W3 (W4 after W3); W5 after W2; W6 after W5; W7 after W6; W8 last. W1 to W4 are
independent of W5 to W7 and may run in parallel subagents in separate worktrees only if they edit
no shared file (they do not).

## Docs citations (Principle IV)

- Astro Cloudflare adapter: a project-root `wrangler.jsonc` declares bindings and Astro generates
  the rest of the config ("Manual Install", step 3, and "Changed: Wrangler configuration file is now
  optional"), https://docs.astro.build/en/guides/integrations-guide/cloudflare/ (found through the
  Astro Docs MCP). On-demand pages with `export const prerender = false`:
  https://docs.astro.build/en/guides/on-demand-rendering/.
- Playwright project dependencies for setup before tests:
  https://playwright.dev/docs/test-global-setup-teardown#option-1-project-dependencies; `webServer`:
  https://playwright.dev/docs/test-webserver; `--update-snapshots=missing`:
  https://playwright.dev/docs/test-cli.
- Wrangler `dev --persist-to` and `--env-file`:
  https://developers.cloudflare.com/workers/wrangler/commands/#dev.
- EmDash 1.7.0, read in the installed source because the plan depends on exact behaviour: seed
  resolution (`src/astro/integration/virtual-modules.ts`), setup route
  (`src/astro/routes/api/setup/index.ts`), seed types and media handling (`src/seed/types.ts`,
  `src/seed/apply.ts`), validation (`src/seed/validate.ts`, `src/cli/commands/seed.ts`), SSRF rules
  (`src/security/ssrf.ts`), auth under `astro dev` and Bearer tokens
  (`src/astro/middleware/auth.ts`, `src/astro/routes/api/auth/dev-bypass.ts`), the client
  (`src/client/index.ts`, `src/client/portable-text.ts`, `src/client/cf-access.ts`) and the block
  renderers (`src/components/Table.astro`, `Code.astro`, `Image.astro`). Seed file reference:
  https://docs.emdashcms.com.

## Risks

- **Setup on `wrangler dev` may refuse the site URL.** The route needs `EMDASH_SITE_URL`, a loopback
  host under `astro dev`, or a Workers user agent. The spike seeded a built site, so the local
  workerd agent is expected to pass; if not, the 4322 command adds `--var EMDASH_SITE_URL:http://localhost:4322`.
- **An image block given only `asset.url` may not render as expected** (`Image.astro` builds the
  source through `buildRenderMediaUrl`). W7 sees this at once; the fallback is the external
  provider shape used for image fields.
- **EmDash's default block styles may fail axe** in one theme. Handled in the probe page only
  (W7); slice 8 writes the real CSS and refreshes the 4 shots.
- **Adding a server-rendered page or bindings changes other fixture pages.** The header probe's
  comment warns a page with scripts or styles can change CSP hashes. Criterion 5 (no existing
  baseline changes) and the budget run catch it; the probe keeps any style local.
- **Port collisions with sibling worktrees** (slice 7 may run alongside): a reused sibling server
  tests the wrong code. Every Playwright step checks the ports first; the setup project refuses a
  reused server that lacks the seeded page.
- **Seeding time on CI.** Two server starts per CI run (parallel projects, then budget) each seed
  once. Criterion 8 bounds it.
- **EmDash minor releases change internals** the scripts rely on (client methods, upload dedupe).
  The scripts live only until slice 12 and are re-run by W4's procedure before Don's first run.
- **Memory.** Each Playwright run builds the fixture site (3.3 GB peak) and starts two Workers; one
  run at a time, under the guard, named specs only.

No `[PREVIEW-CHECK]` items: nothing in this slice is served by the preview or production, and every
check above runs locally or in CI.
