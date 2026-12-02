# Contract: configuration after slice 5

This page lists the invariants that the unit tests hold. They are written as rules, not as
copies of the files (docs/testing.md "Invariants, not mirrors"). Research references are given
in brackets.

## `wrangler.jsonc`

| # | Invariant | Test |
|---|---|---|
| W1 | `assets.run_worker_first` is exactly `["/api/*", "/_emdash/*"]`. `not_found_handling` is `"404-page"`. [R9] | `config-files.test.ts` |
| W2 | Top level: `d1_databases` binds `DB` (`dcc-web`, unchanged) and `CONTENT_DB` (`dcc-web-content`). `r2_buckets` binds `MEDIA` to `dcc-web-media`. `kv_namespaces` binds `SESSION`. `CONTENT_DB` has no `migrations_dir`, because EmDash migrates its own tables. [R6] | same |
| W3 | `previews` equals `env.preview` on each key `env.preview` has. Within `d1_databases` that comparison is by the `DB` entry. [R11] | same |
| W4 | `previews` adds exactly `CONTENT_DB` (`dcc-web-content-preview`), `r2_buckets` (`MEDIA` on `dcc-web-media-preview`) and `kv_namespaces` (`SESSION`). Each differs from its production twin by name and ID. [R6, R11] | same |
| W5 | `env.preview` has no `CONTENT_DB`, no `r2_buckets` and no `kv_namespaces` (FR-024). [R11] | same |
| W6 | Each D1 `database_id` and KV `id` is real: a UUID for D1, 32 hex characters for KV, not a placeholder (the first 28 hex digits all zero). All are distinct. **This is red until the hand-off** (handoff.md). | same |
| W7 | `compatibility_flags` includes `nodejs_compat`, at the top level only. [R5] | same |
| W8 | Top-level `secrets.required` lists `TURNSTILE_SECRET_KEY`, `EMDASH_ENCRYPTION_KEY` and `CF_ACCESS_AUDIENCE`. `env.preview` still lists only `TURNSTILE_SECRET_KEY`. No `secrets` key under `previews`. [R6] | same |
| W9 | Top-level `vars.EMDASH_SITE_URL` is the production origin from `setup/config.json` and `src/lib/site-origin.ts`. `previews.vars` has no `EMDASH_SITE_URL`. No var looks like a secret (the existing test). [R6] | same |
| W10 | `triggers.crons` is `[]` in both environments (FR-020, existing test). | same |
| W11 | No `images` binding, no `worker_loaders`, no Durable Object binding and no `exports`, because there is no image binding until slice 8, no sandbox and no co-editing. [R2, R5] | same |
| W12 | The generated E2E config keeps `CONTENT_DB`, `MEDIA` and `SESSION`, which are local under `wrangler dev`. It still drops `ai`, `routes` and `previews`. | same |

## `astro.config.mjs`

| # | Invariant | Test |
|---|---|---|
| A1 | `output: "server"`. The adapter keeps `prerenderEnvironment: "node"`, `remoteBindings: false` and `imageService: "compile"`. `session: false` is gone, so sessions are on. [R6] | `config-files.test.ts`, `astro-config.test.ts` |
| A2 | Integrations include `@astrojs/react` and `emdash`. | `astro-config.test.ts` |
| A3 | EmDash options: `database` is D1 on `CONTENT_DB`, `storage` is R2 on `MEDIA`, `auth` is Access with `teamDomain` from `setup/config.json`, `audienceEnvVar: "CF_ACCESS_AUDIENCE"` and `defaultRole: 10`. Also `mcp: false`, `coEditing: false`, `registry: false`, `toolbar: false`, `fonts: false`, `imagePlaceholders: false`, `admin.locales: ["en"]` and `updateCheck.minimumReleaseAge: "24h"`. There is no `plugins`, `sandboxed`, `sandboxRunner` or `siteUrl`. `middleware.outer` names the header module. [R2, R8] | `astro-config.test.ts` |
| A4 | `image.remotePatterns` authorise `/_emdash/api/media/file/**` on `www.doncoleman.ca` and `**.drc-dev.workers.dev`, both over https. [R6] | same |
| A5 | A Vite plugin replaces `cloudflare:workers` in the `prerender` environment only, pointing at `src/lib/prerender/cloudflare-workers-stub.mjs`. [R5] | same, plus the real build |
| A6 | The CSP config is unchanged. | the existing `csp.test.ts` |
| A7 | The sitemap filter drops every path under `/_emdash/`. **Found in 1.7.0:** EmDash injects a server-rendered `/_emdash/visual-editing/comments` route and the sitemap integration lists it, which put an address that answers 401 in `sitemap-0.xml`. | `sitemap.test.ts`, E2E `seo.spec.ts` |
| A8 | `build.inlineStylesheets` is `"never"`, so no route's stylesheet is inlined and hashed into the build-wide policy (spec FR-016). **Found at T025:** the admin page's 785-byte boot-loader stylesheet was inlined, and its hash, `sha256-LjBEvc+R4k5P9fm4EpbBaPGGyoEoBGXwqFGICehcK44=`, was in the `style-src` of every public page. | build test P1 |

## Worker entry and middleware

| # | Invariant | Test |
|---|---|---|
| E1 | `src/worker.ts` builds its export with `createWorkerEntry`. `/api/*` goes to the API router, and everything else goes to `@emdash-cms/cloudflare/worker`'s `fetch` (the default export's `fetch` only: 1.7.0's default export also carries a `scheduled` handler, which this site does not re-export). It exports no `scheduled` handler and no `PluginBridge`, `EmDashRoom` or `EmDashRoomSite`. [R5] | `worker-entry.test.ts` |
| M1 | The outer middleware leaves a prerendered response and any response under `/_emdash/`, the media route included, unchanged. [R8] | `middleware.test.ts` |
| M2 | On any other server-rendered response, error responses included (FR-014), it applies the `public/_headers` contract, replacing what EmDash set, and removes `Server-Timing`. [R8] | same, and E2E `header-contract.spec.ts` |
| M3 | `src/middleware.ts` does not exist, so the contract is applied once. | `middleware.test.ts` |

## No public reads (FR-015)

| # | Invariant | Test |
|---|---|---|
| N1 | No module under `src/pages`, `src/components`, `src/layouts`, `src/lib` or `worker/src` imports `emdash`, any `emdash/*` subpath or any `@emdash-cms/*` package, calls `getLiveCollection` or `getLiveEntry`, or names `CONTENT_DB` or `MEDIA`. The exceptions are `src/live.config.ts`, `src/worker.ts`, the header middleware, which imports no EmDash runtime, the prerender stub and, if it exists, `src/lib/emdash-options.ts`, the configuration module that `astro.config.mjs` imports and no route does. | `no-content-reads.test.ts` |
| N2 | On the E2E server, every sitemap page, `/robots.txt`, `/sitemap.xml`, `/sitemap-posts.xml`, `/.well-known/oauth-protected-resource` and one unknown path answer with no `Server-Timing` header. `/sitemap.xml`, `/sitemap-posts.xml` and `/.well-known/oauth-protected-resource` answer the site's 404 page (FR-015). | E2E `no-content-reads.spec.ts` |

## Public output beside the admin (FR-016)

The admin is built with the public pages, so these rows are held by a build test on the real
`astro build` (only the build shows Astro's build-wide hash list and Vite's shared chunks).

| # | Invariant | Test |
|---|---|---|
| P1 | Every hash in a public page's `style-src` is the hash of a `<style>` that some public page renders, or of Astro's own island style. A stylesheet that only the admin renders adds no hash. | build `local-site.test.ts` "public pages and the CMS admin in one build" |
| P2 | No public page loads, directly or through a script's imports, a `/_astro/` script or stylesheet that holds the admin's code (a script containing `emdash`, or a stylesheet containing `emdash` or `kumo`, the admin's component library), and the build does carry such files, so the guard can fail. The site's own stylesheet is among the files checked, so it carries no admin class (research R16). The shared preload helper is not admin code. | same |
| P3 | The HTML comparison against `main` (quickstart step 4) finds only the difference spec FR-016 names. Done once, at T025. | quickstart step 4 |

## Admin, locally (FR-009)

| # | Invariant | Test |
|---|---|---|
| L1 | With no Access token, `/_emdash/api/manifest` and `/_emdash/api/content/posts` return no data and answer 401. `/_emdash/admin` returns no admin page: on an empty content database (the E2E state) EmDash 1.7.0 answers 302 to `/_emdash/admin/setup` before it checks sign-in, and that setup page is served to anyone (EmDash does not authenticate first-time setup), so Access must be in front of `/_emdash/*` before a database is first served. Once setup is done it is 4xx. **Found in 1.7.0:** an earlier draft of this row said 4xx for the admin page too. | E2E `admin.spec.ts` |
| L2 | `/_emdash/api/mcp` answers 404, because the MCP route is not injected. | same |
| L3 | A response under `/_emdash/` that reaches EmDash's auth or setup middleware (`/_emdash/api/manifest`, `/_emdash/admin/setup`) carries EmDash's admin CSP. The 302 from `/_emdash/admin` does not. No public response carries `'unsafe-inline'`. | same, plus the existing CSP suites |

## Deploy scripts

| # | Invariant | Test |
|---|---|---|
| D1 | `previewDeploySteps` ends with `["preview", "--name", alias, "--var", "EMDASH_SITE_URL:<previewOrigin(alias)>"]`. The migrations step is unchanged and targets `DB` only. [R6] | `deploy-preview.test.ts` |
| D2 | The production deploy steps are unchanged. Migrations target `DB` only. | `deploy-production.test.ts` |

## Repository files

| # | Invariant | Test |
|---|---|---|
| F1 | `.emdash/migrations.json` is gitignored. `emdash-env.d.ts` is committed. | `config-files.test.ts` |
| F2 | `tests/fixtures/worker/e2e.env` gains test-only values. `EMDASH_ENCRYPTION_KEY` is `emdash_enc_v1_` followed by 43 `A`s, which is canonical for 32 zero bytes. `CF_ACCESS_AUDIENCE` is a fixed dummy. The existing "public test values only" test lists both. If secretlint flags the key, add a `.secretlintignore` entry for that one file. | `config-files.test.ts` |
| F3 | Every dependency and dev dependency in `package.json` is an exact version, `emdash` and `@emdash-cms/cloudflare` are dependencies, and no `minimumReleaseAgeExclude` entry names a package this slice installs (FR-001). | `config-files.test.ts` |

## Setup-check tests that change

These existing assertions contradict this slice's configuration, so each is rewritten to the
rule below. Every other assertion in their files stays as it is.

| # | Invariant | Test |
|---|---|---|
| S1 | `env.preview`'s `secrets.required` is exactly production's minus `EMDASH_ENCRYPTION_KEY` and `CF_ACCESS_AUDIENCE`, which the old preview Worker does not use (W8, FR-024). Every name in either list is a secret in the manifest (`scripts/setup-check/secrets.ts`). This replaces "both require the same names". | `tests/unit/setup/drift.test.ts` |
| S2 | The D1 query endpoint in `providers/cloudflare.ts` receives only a fixed set of SELECT constants: `APPLIED_MIGRATIONS_SQL` and item 24's two (setup-items.md). Each is a `SELECT`, and none names an email column. This replaces "only sends the one fixed SELECT". | `tests/unit/setup-check/providers/read-only.test.ts` |
