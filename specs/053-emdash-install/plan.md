# Implementation Plan: EmDash installed, with its content model, admin and resources

**Branch**: `053-emdash-install` | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/053-emdash-install/spec.md` (issue #218, roadmap
slice 5)

## Summary

This slice installs EmDash 1.7.0 in the existing Astro site and Worker:

- **The admin** is served under `/_emdash/` and signed in through Cloudflare Access. On
  production that is two Access applications on `www.doncoleman.ca`; on previews it is the
  "Previews only" Access from slice 2.
- **New resources:** a content database, a media bucket and a session store, each with a preview
  twin, and two Worker secrets.
- **The full content model** is committed as a model-only seed (`seed/seed.json`). It sits beside
  a plain-language description (`docs/content-model.md`) and EmDash's generated types
  (`emdash-env.d.ts`), and a test holds all three equal.
- **No public route reads the content database.** The Worker still runs only for `/api/*` and,
  now, `/_emdash/*`. Every public page stays a prerendered static asset.
- **Turned off:**
  - comments, co-editing, sandboxed plugins and the MCP endpoint
  - the plugin registry, the editor toolbar on public pages, and Google font injection
  - image placeholders
  - scheduling
- **Headers.** EmDash's `Server-Timing` and its weaker headers are kept off any public
  server-rendered response by an outer middleware.

The build has **one hand-off point**:

1. Everything is built and tested locally with placeholder IDs.
2. Don creates the two Access applications in the dashboard, then runs one guarded script that
   creates the six resources and sets the four secrets.
3. The four IDs and the team domain come back into the branch.
4. Only then is the branch pushed and the PR opened.

## Technical Context

**Language/Version**: TypeScript (strict) on Node 24 (`.nvmrc`), Astro 7.4.12.

**Primary Dependencies**:

- New: `emdash` 1.7.0, `@emdash-cms/cloudflare` 1.7.0, `@astrojs/react` 7.1.9, `react` and
  `react-dom` 19.3.1, and `@types/react` and `@types/react-dom` (dev).
- Unchanged: `@astrojs/cloudflare` 14.4.9 and Wrangler 4.169.1. See research R1 for why they are
  not bumped, and for the release-age timing: install at or after 2026-12-02 19:42 UTC.

**Storage**:

- New: D1 `dcc-web-content` (`CONTENT_DB`), R2 `dcc-web-media` (`MEDIA`) and KV
  `dcc-web-session` (`SESSION`), with `-preview` twins under `previews`.
- The questions database `DB` is untouched (decision 10).

**Testing**:

- Vitest unit and setup-check tests.
- The Worker pool, unchanged.
- Playwright E2E on the `wrangler dev` E2E server, and the fixture site.
- The existing budget, visual, a11y and CSP projects, unchanged.
- Layers per behaviour are in research R12.

**Target Platform**: Cloudflare Workers Free, one Worker (`dcc-web`) with static assets. Worker
Previews, plus the old `dcc-web-preview` Worker, which is left untouched until slice 3.

**Project Type**: an Astro web site with one Worker entry.

**Performance Goals**: public pages unchanged, with the same budget thresholds. Admin requests
must not be refused on Workers Free. They are measured on production (research R10).

**Constraints**:

- $0 a month added (research R6 table).
- Hash-based CSP, with no `'unsafe-inline'` on public pages.
- Visual baselines unchanged.
- No agent token (decision 14).
- Access is in place before any content database is first served.

**Scale/Scope**: six collections, two relations, two taxonomies and two menus, all empty. Six
new setup items. About 15 source files touched. No public page markup changes.

No item needs clarification. The spec's three clarifications (no scheduling, resources before
the PR, themes as a taxonomy) are applied, and research R1 to R15 settle the rest.

## Constitution Check

*GATE: checked before Phase 0 research, and re-checked after Phase 1 design. Result: **pass**, with
no violations to justify.*

| Principle | How this plan complies |
|---|---|
| **I. Test-First** | Every change to code or configuration has a test written first and seen to fail (research R12, "Test-first order"). The seed, the committed baseline of the content model, is tested for validity, for having no content, and for matching its description and generated types. The schemas of content still in files are untouched, and their tests stay. No integration test against seeded content is needed yet, because no template reads the CMS (slice 6 builds the seeded harness, and slice 8 is the first template to read the CMS). The layers are unit, E2E and setup-check unit. The behaviour only the deployed site can show is listed as preview checks, not faked. |
| **II. Automated Release Gate** | Configuration reaches production only through the full `verify` gate in CI and the deploy from `main`. No check is skipped or weakened. `config-files.test.ts` is changed to state the new invariant in R11, which keeps every old assertion for shared keys and adds more. Two other existing assertions that this configuration contradicts are rewritten, not dropped: the drift test's "both environments require the same secrets" (S1, the old preview Worker needs no CMS secret) and the read-only provider test's "one fixed SELECT" (S2, a fixed set of SELECTs). Each keeps its guarantee for everything it covered before. Previews still build for the branch. They already require sign-in (slice 2), which II allows. The `verify` script is unchanged. |
| **III. Human Review** | The PR opens from `drc-agents`, Don approves, and auto-merge is armed after the final push. No content is published. Only Don holds an account, and he is its only Admin. There is no agent account and no token (decision 14). `defaultRole: 10` gives any unexpected second identity the lowest role (R2). |
| **IV. First-Party Before Custom** | See the table below. EmDash is the recorded exception to content collections and needs no argument. Inside EmDash: no plugin, no custom block, built-in fields only. Custom code: the outer header middleware, the 12-line prerender stub, the setup script and three setup-check reads. Each names the first-party option and why it falls short. |
| **V. Cached by Default** | No public page shows CMS content, so every public page stays prerendered (Transition: Prerendering). The new server code is the CMS admin under `/_emdash/`, which V names, and its one open route, media. EmDash's injected `/sitemap.xml`, `/sitemap-[collection].xml` and `/.well-known/*` routes are unreachable, because `run_worker_first` lists only `/api/*` and `/_emdash/*` (R9). No client JavaScript is added to a public page: `toolbar: false`, and React is used only by the admin. |
| **VI. Content in the CMS, Code in Git** | The content database is used for nothing else, and media goes to R2. The model baseline is committed (seed, generated types and description), so a later model change shows as a diff. Bodies are built-in blocks only. Everything still in files stays in files (Transition: Content in files). **Backups first:** no public page reads from the CMS, and a test (N1, N2) keeps it that way until slice 7's restore drill. |
| **VII. Private Data** | The CMS holds Don's account, sessions and admin activity only. Comments are off on every collection, and there are no forms or plugins. The setup-check SQL reads no email (setup-items.md). Secrets live only in Cloudflare: the script pipes them and never prints them. The privacy policy is unchanged, because nothing about visitors changes. |
| **VIII. Cloudflare Best Practices** | One Worker. Worker code runs for `/api/*` and `/_emdash/*` only. Configuration is committed and applied through CI. Creating the D1, R2 and KV resources and the Access applications is one-time account setup by Don, confirmed by the setup check, as VIII allows. Don, not an agent, changes the model: the seed is applied by EmDash on Don's first setup. Access with a policy that admits Don alone is in place before either content database is first served. The handoff orders Access, then resources, then secrets, then the push. EmDash checks the Access token on every admin request (Access mode). Previews bind only preview twins (W4, W5). Workers Free: the risk is accepted, the measurement is R10, and the fallback is Workers Paid with no amendment. Queries the site writes: none new (EmDash's tables are EmDash's). |
| **IX. Cost Ceiling** | **Expected added cost: $0 a month.** D1 (4 of 10 databases), R2 (empty buckets, 10 GB free), KV (session writes far under 1,000 a day), Access (1 of 50 users, Don; the service token is not a user) and Images (none) are all inside free allowances (R6 table). Fallback: Workers Paid at $5 a month if a save or publish is refused, inside the $13 ceiling. The PR body states both. |
| **X. Accessible, Fast and Private** | Public pages are unchanged: proven by the visual and budget projects with unchanged thresholds and baselines, and by the HTML comparison (R14), whose one accepted difference is the assessment loader's new file name (FR-016). The admin is outside these standards, and nothing it needs weakens a public page. Its CSP is scoped to `/_emdash/`, and no font, toolbar or script is injected into public HTML. |
| **XI. Spec Kit Workflow** | `/deliver` pipeline on the Spec Kit branch `053-emdash-install`. Parallel worktrees: none edits these files. If another slice is open, the hand-off message names any shared file. |
| **Transition to the CMS** | *Content in files:* every collection stays in files, with its schema. *One home:* no collection switches. *Prerendering:* every page stays prerendered, and the adapter is in place since slice 4, so the rule "only `/api/*` runs Worker code" is replaced by V's admin group (`/_emdash/*`), which this slice adds. *Backups first:* no public read (N1, N2). *Previews:* served by `dcc-web` since slice 2 and behind Access. The old `dcc-web-preview` binds no CMS resource (W5). *Stack:* EmDash, R2, KV and Access arrive now because this is the slice that first needs them. The `IMAGES` binding waits for slice 8. |
| **Security Baseline** | The header contract holds on both serving paths (M1 to M3), with `Server-Timing` stripped. `/_emdash/` carries EmDash's headers and its admin policy only there (L3). The admin and every preview are behind Access. Dependabot alerts already cover the new npm packages through the lockfile (R13). Nothing a visitor submits is stored. |
| **Development Workflow** | Astro choices cite the docs pages found through the Astro Docs MCP (research R5, R6, R8, R9). Each test names its layer, and second layers have reasons (R12). Out-of-scope work is listed below. |

### Principle IV: first-party option per capability

| Capability | First-party option | Used? Why custom where not |
|---|---|---|
| CMS | EmDash, recorded in the constitution | Yes |
| Admin sign-in | EmDash's Access mode (`access()` from `@emdash-cms/cloudflare`) with Cloudflare Access applications | Yes |
| Content storage | D1, R2 and KV through EmDash's `d1()`, `r2()` and the adapter's KV sessions | Yes |
| Live content loader | Astro live collections (`defineLiveCollection`) with EmDash's `emdashLoader()` | Yes |
| Worker entry | `@emdash-cms/cloudflare/worker` | Yes, wrapped by the existing `createWorkerEntry`, which keeps `/api/*` on the site's own router |
| Headers on server-rendered responses | Cloudflare `_headers` applies to static assets only. EmDash's set-if-absent headers cannot remove `Server-Timing`, and has no switch for it | Custom: the existing `applyHeaderContract`, moved into EmDash's documented `middleware.outer` hook (R8) |
| Prerender in Node with EmDash | The adapter's `prerenderEnvironment`. "workerd" fails on the site's own code, and "node" cannot load `cloudflare:workers` | Custom: the spike's 12-line stub plugin, needed until slice 10 (R5) |
| Seed validation | `validateSeed()` from `emdash/seed`, which is what `emdash seed --validate` calls | Yes |
| Model baseline | EmDash's dev typegen (`emdash-env.d.ts`) | Yes. `emdash types` needs a token (R4) |
| Resource creation | Wrangler commands | Yes, in a guarded script, because the steps must be one command that Don runs (handoff.md) |
| Setup confirmation | The Cloudflare API, through the existing `CloudflareReader` | Yes, with three new read methods |
| Image resizing authorisation | Astro `image.remotePatterns` | Yes |
| Sessions | The Astro Sessions API with the adapter's KV driver | Yes |
| Keeping the admin's style hash off public pages | Astro's `build.inlineStylesheets: "never"` (docs.astro.build/en/reference/configuration-reference/#buildinlinestylesheets). Astro's CSP has no per-route hash list and its runtime API can only add hashes, and EmDash has no option for it | Yes. No public page had an inlined stylesheet, so public HTML is unchanged |

## Project Structure

### Documentation (this feature)

```text
specs/053-emdash-install/
├── spec.md
├── plan.md              # this file
├── research.md          # R1 to R15
├── data-model.md        # the content model
├── quickstart.md        # scenarios and Don's preview checks
├── contracts/
│   ├── configuration.md # W, A, E, M, N, L, D and F invariants
│   ├── setup-items.md   # items 19 to 24
│   └── handoff.md       # the one pause
├── checklists/
└── tasks.md             # /speckit-tasks
```

### Source code (repository root)

```text
package.json                          # five dependencies and two dev dependencies added (exact pins)
pnpm-lock.yaml
.gitignore                            # + .emdash/migrations.json
astro.config.mjs                      # react(), emdash({...}), remotePatterns, stub plugin, no session:false
wrangler.jsonc                        # CONTENT_DB, MEDIA, SESSION (+ previews twins), nodejs_compat,
                                      #   run_worker_first, secrets.required, vars.EMDASH_SITE_URL
setup/config.json                     # + accessTeamDomain
seed/seed.json                        # new: the model only
emdash-env.d.ts                       # new: generated by EmDash, committed baseline
src/live.config.ts                    # new
src/worker.ts                         # site handler = EmDash's worker fetch
src/middleware.ts                     # deleted (moved)
src/lib/header-middleware.ts          # new: outer middleware (contract + strip Server-Timing)
src/lib/prerender/cloudflare-workers-stub.mjs   # new
src/lib/content-model.ts              # new: shared patterns and limits for the seed and its test
scripts/deploy/preview.ts             # --var EMDASH_SITE_URL
scripts/setup/cms-resources.sh        # new: Don's guarded script
scripts/setup-check/items.ts          # items 19 to 24
scripts/setup-check/checks/{content-database,media-bucket,session-store,emdash-secrets,admin-access,admin-sign-in}.ts
scripts/setup-check/providers/cloudflare.ts     # listR2Buckets, listKvNamespaces, listAccessApplications
scripts/setup-check/types.ts          # reader interface
scripts/setup-check/secrets.ts        # manifest: two CMS secrets, EMDASH_SITE_URL, token permissions
vitest.config.ts                      # plugin filter widened only if EmDash plugins break Node tests
tests/fixtures/worker/e2e.env         # test-only EMDASH_ENCRYPTION_KEY, CF_ACCESS_AUDIENCE
docs/content-model.md                 # new
docs/setup.md                         # "Content management" part, items 19 to 24; item 2 token permissions
docs/emdash-roadmap.md                # slice 5 results after the preview checks (FR-025, FR-026)
.claude/skills/setup-walkthrough/SKILL.md      # sections for items 19 to 24 and the hand-off
tests/unit/site/{config-files,astro-config,middleware,worker-entry,deploy-preview,no-content-reads}.test.ts
tests/unit/content-model/{seed,description}.test.ts
tests/unit/setup-check/checks/<six new>.test.ts
tests/unit/setup-check/providers/{read-only,behaviour}.test.ts  # S2, permission errors
tests/unit/setup/{items,drift,docs-structure,skill-behaviour}.test.ts  # 24 items, S1, docs, walkthrough
tests/unit/site-check/crawl.test.ts   # no /_emdash/ address in the crawl
tests/unit/setup/cms-resources.test.ts
tests/e2e/{admin,no-content-reads}.spec.ts      # new (e2e project)
tests/e2e/header-contract.spec.ts     # + no Server-Timing
```

**Structure Decision**: the existing single-site layout. EmDash lives in configuration and three
small modules. No new top-level directory except `seed/`, which is EmDash's conventional path.

## Build phases and the hand-off point

| Phase | What | Gate |
|---|---|---|
| **A. Local, test-first** | Tests first (R12), then the install at or after 19:42 UTC, the config with placeholder IDs, the Worker entry, the live config, the stub, the outer middleware, the seed and `content-model.ts`, the generated `emdash-env.d.ts` (quickstart step 3), and `docs/content-model.md`. Then the HTML comparison (R14). | Changed-paths tier green except W6 |
| **B. Setup tooling** | The six setup-check items and the three reader methods, `docs/setup.md`, the walkthrough skill, `scripts/setup/cms-resources.sh` with its test, the item 2 token note, and the preview deploy `--var` | Same |
| **Hand-off** | `contracts/handoff.md`. Don: the two Access applications, then the script. The branch is not pushed. | Five setup items complete |
| **C. Real IDs** | Four IDs plus the team domain committed. W6 green. Full gate: ask Don before a local full `verify`, or let CI run it (memory). Push, open the PR from `drc-agents`, arm auto-merge. | CI `verify` green |
| **D. Preview, merge, production** | `[PREVIEW-CHECK]` items 1 to 5 before approval; Don approves only when he can set up production the same day (spec FR-012a, FR-022c). After the merge, items 6 to 10, the anonymous Access check first, then the roadmap update (FR-025, FR-026) in a docs-only follow-up PR (FR-034; memory: auto-merge beats a late push). Recovery and rollback: spec FR-012b, FR-028 to FR-031. | Don |

The results of the measurement and the re-tests are written into the roadmap after the merge,
because they come from production. That docs-only follow-up PR is part of this slice's
completion, not new scope.

## Risks

| Risk | Plan |
|---|---|
| An admin save or publish is refused on Workers Free (spike: 37 to 56 ms CPU, 46 to 51 queries) | Measured in R10. Workers Paid at $5 a month is the stated fallback, one dashboard change |
| 1.7.0 differs from the spike (Worker export, `Server-Timing`, setup routes) | Read in source (R15). E2E `admin` and `header-contract` run the real build |
| EmDash adds bytes or hashes to public HTML | `fonts: false`, `toolbar: false` and `build.inlineStylesheets: "never"` (the admin page's small inline stylesheet otherwise puts its hash in every public policy). The HTML comparison fails the slice if any difference other than the one FR-016 names remains (R14), and build test P1, P2 holds it |
| A self-relation (`project_replacement`) is refused by the validator | Fallback in data-model.md (a slug string), recorded in `docs/content-model.md`. Checked in T021: 1.7.0 accepts it, so the fallback is not used |
| Someone other than Don completes setup first | Access admits only Don (and on previews the service token, which gets 401 on the admin). Setup is completed the moment each database is first served. 1.7.0 refuses a new identity while setup is open once a user exists |
| The release-age window is not over when installing | Wait. Never add an exclusion |
| Don's script stops partway | It stops at the failing step, deletes nothing, and a re-run completes only what is missing (spec FR-022b) |
| Setup is completed by the wrong identity or left half-done | Detected by setup item 24 and Don's own check in the admin; the empty database is emptied and set up again (spec FR-012b) |
| Sibling worktrees hold ports 4321 and 4322 during the E2E run | Let CI run the gate (memory) |
| Fixture builds scan EmDash's sources through a `node_modules` link or caches in the site root (about 10 GB a build; a whole build-project run restarted the machine) | No link, caches beside the site root, and the build project capped at two workers (research R16). Unit, `sync` and build tests hold each part |

## Out of scope (follow-up)

- Fixture seed, seeded test server and migration scripts: slice 6 (#219). CI's
  `emdash seed --validate` is covered here by the unit seed test.
- Backups and the restore drill: slice 7 (#220).
- Templates reading the CMS, the `IMAGES` binding, route caching, the toolbar setting and
  `EmDashWorker` for purges: slices 8 to 10.
- Topic and theme terms and menu items: slices 8, 9 and 10.
- Retiring `dcc-web-preview`: slice 3 (#216).
- Agent token: slice 13 (#226).
- `@astrojs/cloudflare` 14.4.10 and Astro 7.4.14: a separate dependency change.
- The roadmap's `.emdash/schema.json` wording: slice 13 (R4).

## Complexity Tracking

No Constitution Check violations. The custom code (outer middleware, prerender stub, setup
script) is justified under Principle IV above.
