# Research: EmDash installed, with its content model, admin and resources

**Feature**: `053-emdash-install` (issue #218, roadmap slice 5) | **Date**: 2026-12-02

Each entry gives the decision, why, and what else was weighed. Facts about EmDash come from
three places, read on 2026-12-02. Where they disagree, the entry says so.

- **The installed source.** The published `emdash@1.7.0` and `@emdash-cms/cloudflare@1.7.0`
  tarballs, unpacked and read but never run. Their `dist/` type declarations and modules are the
  final word on option names and behaviour.
- **The EmDash docs source.** `github.com/emdash-cms/emdash` at main `138d3b67` (2026-12-02
  06:51Z), folder `docs/src/content/docs/`. It is served as docs.emdashcms.com.
- **The spike.** The local branch `spike/emdash-214`, read with `git show` and never checked
  out. It ran EmDash 1.6.0 with `@astrojs/cloudflare` 14.4.9.

Astro facts come from the Astro Docs MCP server (`astro-docs`). Cloudflare facts come from
developers.cloudflare.com, read as raw `index.md` pages; each page's `dateModified` is given.

## R1. Versions

**Decision**: install these exact pins, with no `minimumReleaseAgeExclude` entry:

- `emdash` 1.7.0
- `@emdash-cms/cloudflare` 1.7.0
- `@astrojs/react` 7.1.9
- `react` 19.3.1
- `react-dom` 19.3.1
- `@types/react` 19.3.3 and `@types/react-dom` 19.3.0 (dev)

The adapter, Astro and Wrangler stay where slice 4 left them: `@astrojs/cloudflare` 14.4.9,
`astro` 7.4.12 and `wrangler` 4.169.1.

**Rationale**:

- **What the registry shows.** `pnpm view <pkg> time --json`, run at 19:06 UTC on 2026-12-02,
  dates `emdash` 1.7.0 at 2026-12-01T19:41:42Z and `@emdash-cms/cloudflare` 1.7.0 at
  19:37:14Z. It also lists their 1.7.0 dependencies: `@emdash-cms/admin`, `auth` and `blocks`,
  published from 19:35Z to 19:38Z.
- **When pnpm admits them.** pnpm 11's one-day `minimumReleaseAge` (`pnpm-workspace.yaml`)
  admits all of them from **2026-12-02 19:42 UTC**. The install task runs at or after that time.
  If it runs earlier, pnpm refuses, and the fix is to wait, never to add an exclusion.
- **No newer release.** 1.7.0 is the newest release. The open changesets on main are patches.
- **No breaking change in 1.7.0.** It adds `matchGroupsBy` and the `EmDashWorker` export, and
  the older object-style Worker export still works.
- **What 1.7.0 fixes.** It closes two spike findings that matter here: passkey setup refused in
  Access mode (spike question 16) and the first-admin race. See R7.
- **React.** 19.3.1 is `latest` (2026-10-14), and `@astrojs/react` 7.1.9 is the spike's version.
- **Optional peer.** `@emdash-cms/auth-atproto` is optional (`peerDependenciesMeta`) and is not
  installed.
- **Peers of `@emdash-cms/cloudflare`.** `@cloudflare/kumo` 2.19.0 (2026-11-24) and `kysely` are
  installed by pnpm's automatic peer install. The install task records any peer warning
  pnpm prints.

**Alternatives considered**:

- **`@astrojs/cloudflare` 14.4.10** (2026-12-01T18:53Z, admitted today). No EmDash requirement
  needs it; the peer range is `>=12.0.0`. Slice 4 and the spike both proved 14.4.9. An adapter
  bump is a separate change, so it is left as follow-up rather than done in passing.
- **Astro 7.4.14**: not needed, for the same reason.
- **EmDash 1.6.0**, the spike's release. It is older and lacks the Access-mode setup fix. FR-001
  asks for the current release the age rule allows.

## R2. EmDash configuration

**Decision**: the `emdash()` call in `astro.config.mjs`:

- **Storage and sign-in:**
  - `database: d1({ binding: "CONTENT_DB" })`
  - `storage: r2({ binding: "MEDIA" })`
  - `auth: access({ teamDomain, audienceEnvVar: "CF_ACCESS_AUDIENCE", defaultRole: 10 })`
- **Features off:**
  - `mcp: false`
  - `coEditing: false`, said explicitly
  - no `plugins`, `sandboxed` or `sandboxRunner`
  - `registry: false`
  - `toolbar: false`
  - `fonts: false`
- **Admin:** `admin: { locales: ["en"] }`
- **Images:** `imagePlaceholders: false`
- **Updates:** `updateCheck: { minimumReleaseAge: "24h" }`
- **Header contract:** `middleware: { outer: "./src/lib/header-middleware.ts" }` (R8)
- `teamDomain` is read from `setup/config.json` (`accessTeamDomain`).

**Rationale, option by option**. Each is read from `dist/config-*.d.mts` and the option schema in
`dist/astro/index.mjs`, which warns on an unknown option:

- **`mcp`** defaults to `true` and injects `/_emdash/api/mcp`. `false` injects nothing (decision
  14).
- **`coEditing`** defaults to `false` and needs an `EMDASH_ROOMS` Durable Object. None is bound
  and no room class is exported, so the editor uses single-editor mode with edit locks. Writing
  `false` makes the test in R12 read a real value.
- **Sandboxed plugins** are on only when `sandboxRunner` and a `LOADER` binding exist. There is
  neither. `registry: false` also stops plugin discovery from showing in the admin.
- **Comments** have no top-level switch. They are switched on per collection by
  `commentsEnabled` in the seed. Every seeded collection writes `commentsEnabled: false`, and
  the seed test checks it. 1.7.0's *editorial* comments are notes between admins, with no switch.
  They store nothing about visitors, so Principle VII is not touched.
- **`toolbar`** defaults to `"server"`, which injects the editor toolbar into public HTML for a
  signed-in editor. That would be a script on public pages outside the hash-based CSP. `false`
  keeps public HTML the same for everyone. Slice 8 can revisit it with `"client"`.
- **`fonts`** defaults to Noto Sans downloaded from Google at build time. `false` removes a
  network call from every build. The spike saw two extra style hashes in public CSP tags with
  EmDash installed. The fonts were the likely source and are checked at the HTML comparison in
  R14. The admin then uses system fonts. **Found at T025 (1.7.0):** with `fonts: false` one extra
  style hash remained, and it is not from the fonts: it is the hash of the admin page's inline
  boot-loader stylesheet (`admin.astro`), which Astro puts in its one build-wide hash list.
  `build.inlineStylesheets: "never"` keeps that stylesheet a file, so no hash is added (spec
  FR-016, contract A8).
- **`admin.locales: ["en"]`** keeps 8.9 MB of catalogues out of the Worker (spike, FR-003).
- **`imagePlaceholders: false`**: the blurhash placeholder is an inline `style` that the CSP
  blocks (spike question 6). It also saves CPU on upload.
- **`defaultRole: 10`** (Subscriber). The first person through Access always becomes Admin,
  whatever this value is (`createFirstAdmin` in `dist/astro/middleware/auth.mjs`). The default
  for any later identity is 30, Author, who can publish. The Access policy admits Don alone, so
  no second identity should ever arrive. If one does, it gets the lowest role. Defence in depth
  for Principle III.
- **`updateCheck`**: the admin banner checks npm once a day. Matching pnpm's 24-hour rule means
  the banner never offers a release the repository cannot install yet.
- **`siteUrl`** is left out of the config. The docs warn that it is built into every preview
  and breaks setup there. See R6 for `EMDASH_SITE_URL`.

**Alternatives considered**: no `access()` in local builds, as the spike did. It was rejected:
the shipped config must be the tested config, and outside `astro dev` local `wrangler dev` runs
Access mode the same way (1.7.0, commit 69a77ad). A test without an Access token then proves the
admin needs sign-in (R12).

## R3. Content model in the seed

**Decision**: `seed/seed.json` holds:

- **Collections:** `posts`, `pages`, `projects`, `career_steps`, `reading_paths` and `now`, each
  with every field.
- **Relations:** `project_replacement` and `career_posts`.
- **Taxonomies:** EmDash's built-in `category` (Categories) and `tag` (Tags), each on `posts`
  and `projects`, with no terms. (Changed on 2026-12-02 from custom `topics` on `posts` and
  `themes` on `projects`; see the spec's Clarifications.)
- **Menus:** `header` and `footer`, with no items.

It holds no `content`, `bylines`, `sections`, `redirects`, `widgetAreas` or `settings`. Every
collection is marked `no-scheduling` and `commentsEnabled: false`. The field-by-field design is
in `data-model.md`.

**Why no terms, menu items or sections**:

- **The seed is applied once.** In `dist/astro/routes/api/setup/index.mjs` the setup call
  applies the seed only while setup is open.
- **Terms are not structure.** In `dist/apply-*.mjs`, terms, bylines and entries are applied
  only when the person running setup ticks "include sample content" (`includeContent`). Menus
  and sections are applied either way.
  - So topic or theme terms in the seed would reach production only if Don ticked the sample
    box at setup. Leaving it unticked is the right habit, because the seed must never be a
    source of content.
  - Once applied, terms are managed in the admin. A copy in the seed would stop describing them
    the first time Don adds a topic.
  - Assigning topics and themes is writing (decision 12). Slices 8 and 10 create the terms while
    moving the entries, from `src/config/topics.ts` and today's theme spellings.
- **Menu items would only be a second, unread copy.** Real menu items point at page entries,
  which do not exist until slice 9. Custom-URL items (`/writing/`, `/projects/`) could be
  seeded, but slice 9 owns the switch from the `nav` fields to menus. The menus are seeded empty
  so the admin shows the two menus slice 9 fills.
- **The project section is content.** The spec names the reusable section with the four
  headings and the table as content for slice 10.
- **The seed is built into the production bundle**, as a virtual module that the Worker reads
  at setup. Fixture content stays out of it (slice 6 builds `seed/fixtures.json`, roadmap "Slice
  0 results").

**Where EmDash finds the seed**: `seed/seed.json` is one of its three conventional paths
(`dist/virtual-modules-*.mjs`; docs `themes/seed-files.mdx`). No `package.json#emdash.seed` is
needed. Nothing may create `.emdash/seed.json`, because that path is read first.

**Alternatives considered**:

- **Seeding the six topics and the 13 theme spellings.** Rejected for the reasons above.
- **One collection per page template.** Rejected: one `pages` collection with a template choice
  keeps one address space for `path`, and the spec settles it.

## R4. Model baseline (FR-021)

**Decision**: the committed baseline has three parts:

- **`seed/seed.json`**, the source.
- **`emdash-env.d.ts`** at the repository root, generated by EmDash.
- **`docs/content-model.md`**, the description.

`emdash-env.d.ts` is produced by running `astro dev` on an empty local content database and
completing setup, after which EmDash writes the file. The plan does not commit
`.emdash/schema.json`.

**Rationale**:

- **How 1.7.0 writes `emdash-env.d.ts`.** `dist/astro/index.mjs` (`writeDevTypes`) writes it
  whenever `astro dev` starts or the model changes. It calls the dev-only `/_emdash/api/typegen`,
  which returns 403 outside development. No token is needed. The spike committed the same file.
- **Why not `.emdash/schema.json`.** `emdash types` writes `.emdash/schema.json` and
  `.emdash/types.ts`, but it fetches them from a running site with an authenticated client
  (`connectionArgs` in `dist/cli/index.mjs`). That needs a token, and decision 14 says no agent
  holds one. **This differs from the roadmap's "Target state" row**, which names
  `.emdash/schema.json`. The generated types are the baseline that needs no token. The
  difference is recorded for slice 13, which rewrites the roadmap's lasting content.
- **`tsconfig.json`** already includes `**/*`, so the file is type-checked.
- **The test that holds them together** (R12) reads the seed, `emdash-env.d.ts` and
  `docs/content-model.md`, and checks that each names the same collections and fields.

**Other generated files**:

- **`.emdash/migrations.json`** is a deployment manifest written by every build
  (`writeMigrationManifest`). It is build output, so it goes in `.gitignore`. The spike branch
  committed it.
- **Migrations themselves.** EmDash's default `migrations.runtime` is `"auto"`: its tables are
  created on the first request. Principle VIII leaves EmDash's own tables to EmDash.

## R5. Worker entry, live config and the prerender stub

**Decision**:

- **`src/live.config.ts`** follows the docs (`existing-project.mdx`) and the spike:
  `defineLiveCollection({ loader: emdashLoader() })` as `_emdash`. Astro docs:
  [`defineLiveCollection()`](https://docs.astro.build/en/reference/modules/astro-content/#definelivecollection)
  and [Live content collections](https://docs.astro.build/en/guides/content-collections/#live-content-collections).
  The adapter that live collections need is already in place.
- **The Worker entry** keeps `createWorkerEntry` (`src/lib/worker-entry.ts`), with `/api/*`
  going to the API router as today. The site handler changes from the adapter's `handle` to the
  default export's `fetch` from `@emdash-cms/cloudflare/worker`. That export wraps the adapter's
  handler with EmDash's runtime, as in the spike's `src/worker.ts`.
  - There is no `scheduled` handler, because there is no cron (FR-020). The spike exported
    `scheduled` and this slice must not.
  - There is no `PluginBridge` export, because there is no sandbox. The docs call it harmless,
    but an export with nothing behind it is dead code.
  - There are no `EmDashRoom` exports, because co-editing is off.
  - `EmDashWorker`, the class export new in 1.7.0, is needed only for cron-driven cache purges,
    and there is no cron.
- **The prerender stub** for `cloudflare:workers` is moved from the spike. It is a Vite plugin
  in `astro.config.mjs` that applies only to the `prerender` environment. It points at a
  committed 12-line module (`src/lib/prerender/cloudflare-workers-stub.mjs`) that has the spike's
  exports. The reason is unchanged since spike question 1: in `prerenderEnvironment: "node"`,
  EmDash's middleware imports `cloudflare:workers` at the top level.
- **`compatibility_flags: ["nodejs_compat"]`** is added at the top level. EmDash reads its
  secrets through `process.env` (docs `deployment/cloudflare.mdx`). The flag sits at the top
  level, because the docs say `compatibility_flags` is top-level only and previews inherit it.

**Alternatives considered**:

- **`export { EmDashWorker as default }`**, the docs' recommended form. Rejected: it would
  replace the site's own routing of `/api/*` to the hand-written router. The class form exists
  for cron purges, which this site does not use.
- **`prerenderEnvironment: "workerd"`**. The build fails on Sätteri and `node:fs` (spike).

## R6. Bindings, resources and settings

**Decision**:

| Binding | Production (top level) | `previews` | `env.preview` (old Worker) |
|---|---|---|---|
| `CONTENT_DB` (D1) | `dcc-web-content` | `dcc-web-content-preview` | none |
| `MEDIA` (R2) | `dcc-web-media` | `dcc-web-media-preview` | none |
| `SESSION` (KV) | `dcc-web-session` | `dcc-web-session-preview` | none |
| `DB` (D1, questions) | `dcc-web`, unchanged | `dcc-web-preview`, unchanged | `dcc-web-preview`, unchanged |

- **Binding names.**
  - `CONTENT_DB` follows the spike, because `DB` is already the questions database (decision 10).
  - `MEDIA` and `SESSION` are the names the docs and the adapter use (the adapter's
    `sessionKVBindingName` defaults to `SESSION`; Astro docs:
    [Cloudflare adapter, Sessions](https://docs.astro.build/en/guides/integrations-guide/cloudflare/#sessions)).
- **Sessions.** `session: false` (slice 4) is removed from the Astro config, so the adapter
  configures KV sessions. The namespace is declared in `wrangler.jsonc` with its ID, and not
  auto-provisioned. workers-sdk#16775 needs an ID under `previews`, and auto-provisioning would
  create resources outside Don's setup.
- **Region.** D1 and R2 are created with `--location wnam`, the same region as the existing
  databases (`docs/setup.md` "Databases").
- **No `IMAGES` binding, and `imageService` stays `"compile"`.** No server-rendered page shows an
  image until slice 8 (spec Assumptions).
- **`image.remotePatterns`** authorise `/_emdash/api/media/file/**` on two hosts (FR-004):
  - `https://www.doncoleman.ca`
  - `https://**.drc-dev.workers.dev`, which covers the preview addresses

  Astro docs:
  [image.remotePatterns](https://docs.astro.build/en/reference/configuration-reference/#imageremotepatterns)
  (`**.` matches any subdomain; `/**` any sub-path).
- **`EMDASH_SITE_URL`**
  - **Production.** A committed top-level `vars` value, `https://www.doncoleman.ca`. It is not a
    secret, so FR-008's "committed settings" applies. Don has one fewer step.
  - **Previews.** No committed value, because each preview has its own origin.
    `scripts/deploy/preview.ts` passes `--var EMDASH_SITE_URL:<preview origin>` to
    `wrangler preview`, built from the alias with the existing `previewOrigin()`.
  - **The docs and the source differ here.** The docs (`deployment/cloudflare.mdx`) say
    previews need this `--var` or setup fails with `SITE_URL_REQUIRED`. The 1.7.0 setup route
    falls back to `https://<request hostname>` on Workers, so the value is not strictly needed.
    The plan follows the docs, because the variable is cheap and fixes media addresses per
    preview.
  - **Change from the brief.** The brief listed `EMDASH_SITE_URL` among the values Don creates.
    The plan makes it committed configuration instead.
- **Secrets.** Each is a Worker secret on `dcc-web` and a Previews Base config secret, with
  different values in the two places:
  - `EMDASH_ENCRYPTION_KEY`
  - `CF_ACCESS_AUDIENCE`

  Wrangler rejects `secrets` under `previews` (slice 2). The top-level `secrets.required`
  becomes `["TURNSTILE_SECRET_KEY", "EMDASH_ENCRYPTION_KEY", "CF_ACCESS_AUDIENCE"]`, so a
  production deploy fails while either is missing. `env.preview` keeps
  `["TURNSTILE_SECRET_KEY"]`.
- **The encryption key's format** is `emdash_enc_v1_<43 base64url characters>`
  (`dist/config/secrets` and `emdash secrets generate`), not `openssl rand -base64 32`. Don's
  script pipes `pnpm exec emdash secrets generate` straight into `wrangler secret put`, so the
  key is never printed.
  - Nothing is encrypted with it, because there are no plugins. So it has no backup.
  - `docs/setup.md` says to back it up before any plugin stores a secret, and how to rotate it
    (a new key first, comma-separated from the old).

**Free-plan figures** (Principle IX). The new D1, R2, KV and Access use adds **$0 a month**:

| Product | Free allowance (source, dateModified) | Expected use |
|---|---|---|
| D1 | 10 databases, 500 MB each, 5 GB per account. 5 M rows read and 100 k rows written a day. 50 queries a Worker invocation on Free (`d1/platform/limits`, 2026-11-30) | 4 databases (two existing, two new). An empty model is under 1 MB. Admin use is a handful of saves a day |
| R2 | 10 GB-month of storage, 1 M Class A and 10 M Class B operations a month, no egress charge (`r2/pricing`, 2026-10-30) | Two empty buckets now. About 40 images later, well under 100 MB |
| KV | 100 k reads and 1,000 writes a day, 1 GB (`kv/platform/limits`, 2026-10-30) | Admin sessions only: a few writes per sign-in |
| Access (Zero Trust Free) | 50 users, $0 (cloudflare.com/plans/sase-zero-trust) | Don, plus one service token (since slice 2) |
| Workers Free | 100 k requests a day; 10 ms CPU and 50 D1 queries a request (`workers/platform/limits`, 2026-11-25) | Admin requests only. Public pages stay static assets. See R10 for the CPU risk |
| Images | 5,000 unique transformations a month (`images/pricing`, 2026-10-19) | None in this slice |

**Alternatives considered**:

- **Sharing `DB`.** Rejected by decision 10.
- **Auto-provisioned KV.** Rejected above.
- **`siteUrl` in the config.** Rejected by the docs' warning about previews.

## R7. Sign-in: Access mode, applications and setup order

**Decision**:

- **Production** gets two self-hosted Access applications on the zone hostname
  `www.doncoleman.ca`:
  1. **`dcc-web admin`** on path `/_emdash`, with one Allow policy that includes Don's email
     only.
  2. **`dcc-web media`** on path `/_emdash/api/media/file`, with one Bypass policy that
     includes Everyone.
- **Previews** keep the existing "Previews only" Access on the Worker, with its service token
  (slice 2).
- **Audience tags.** `CF_ACCESS_AUDIENCE` is application 1's AUD tag on production. In the
  Previews Base config it is the AUD tag of the Worker's "Previews only" application.
- **The team domain** goes into `setup/config.json` as `accessTeamDomain`. It is not secret: it
  appears in every sign-in redirect. The spike recorded the team as
  `old-forest-b17b.cloudflareaccess.com`, and slice 2 kept it. Don confirms the value at the
  hand-off (contracts/handoff.md).

**Rationale**:

- **The applications.** Spike question 10 proved them. The EmDash docs (`guides/authentication.mdx`)
  write the first application as `/_emdash/*` and say a bare `/_emdash` covers its sub-paths. The
  spike used the bare path and the plan keeps it.
- **Bypass paths.** The docs list further Bypass paths for comments, search, public plugin
  routes and health. This site has none of those features. Media is the only route under
  `/_emdash/` that Principle V opens to visitors.
- **Dashboard steps**, from `cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app`
  (2026-04-17) and `.../authorization-cookie/validating-json` (2026-11-17):
  - Create: **Zero Trust > Access controls > Applications > Create new application >
    Self-hosted and private > Add public hostname**.
  - AUD tag: open the application with **Edit > Additional settings > Application Audience (AUD)
    Tag**.
  - Bypass: action Bypass with the Everyone selector. An email selector cannot be used with
    Bypass.
  - `docs/setup.md` is written from these pages and not from the older
    `cloudflare-one/applications/configure-apps/...` paths.
- **Who becomes admin** (1.7.0 source and CHANGELOG):
  - In Access mode the setup call completes setup without creating a user. The first identity
    that Access admits and that signs in becomes Admin.
  - While setup is still open, a sign-in from a new identity is refused once any user exists
    (#5104).
  - Passkey setup routes answer 400 `NOT_SUPPORTED` outside `astro dev` (commit a14daef). That
    is the spike's re-test item on the account step, now answered in source. FR-026 still has
    Don re-test it on the deployed site.
- **The service token.** Its Access token has no email, so EmDash answers 401 on admin routes,
  as in spike question 16. The setup call itself is not authenticated by EmDash, so on a preview
  the service token could still complete setup if it called it (FR-026 re-test). Two things
  close that:
  - Don completes preview setup when the preview is first served.
  - The CI crawl never calls `/_emdash/api/setup`. A unit test on the crawler's address list
    keeps it that way.
- **Order** (FR-022). Every step happens before the branch is first pushed, so no preview of
  this branch exists before Access, the resources and the secrets do:
  1. Access applications.
  2. Resources.
  3. Secrets.
  4. The IDs committed.
  5. The first push: the preview builds, and Don completes preview setup.
  6. The merge: production deploys, and Don completes production setup straight after.

**Alternatives considered**:

- **Passkeys.** Rejected by decision 7.
- **One Access application on `/_emdash/admin/*`.** The docs say protecting only the admin path
  breaks the API.

## R8. Header contract under EmDash

**Decision**:

- **Where the contract is applied.** It moves from `src/middleware.ts` (Astro user middleware)
  to a module that EmDash runs around its whole pipeline:
  - The module is `src/lib/header-middleware.ts`, given as `emdash({ middleware: { outer } })`.
  - `src/middleware.ts` is deleted, so the contract is not applied twice.
- **The outer middleware's rules:**
  - It leaves prerendered responses alone (as today).
  - It leaves responses under `/_emdash/` alone. Those carry EmDash's headers and the admin's own
    CSP (FR-014).
  - On every other server-rendered response it applies `applyHeaderContract`, then deletes
    `Server-Timing` (FR-013).

**Rationale**. From `dist/astro/middleware.mjs` `finalizeResponse()` and the docs research:

- **What EmDash sets, and when:**
  - `X-Content-Type-Options`, `Referrer-Policy` and a shorter `Permissions-Policy` (without
    `usb=()`), each only if the header is absent.
  - `X-Frame-Options: SAMEORIGIN`, only when there is no `Content-Security-Policy` header.
  - `Server-Timing`, always, with `db.count` "Query count", on every non-API response it
    handles. 1.7.0 dropped it from production `/_emdash/api` responses (PR #5106).
- **Why the user middleware can't fix `Server-Timing`.** EmDash registers its middleware with
  `order: "pre"` (Astro docs:
  [addMiddleware()](https://docs.astro.build/en/reference/integrations-reference/#addmiddleware-option),
  `pre` runs before user middleware). So `src/middleware.ts` runs *inside* EmDash's, and
  EmDash's `finalizeResponse` runs after it returns. The four set-if-absent headers lose to the
  site's stricter values, but the user middleware cannot remove `Server-Timing`.
- **Why `middleware.outer` can.** Its type comment says it "wraps the complete EmDash request
  pipeline… the resolved response includes EmDash HTML injection and all other response
  mutations, allowing the middleware to finalize caching and response headers safely". Astro
  docs on wrapping: [Chaining middleware](https://docs.astro.build/en/guides/middleware/#chaining-middleware).
- **No switch exists.** No config option turns `Server-Timing` off (docs research, item 5).
- **The admin's own CSP** (`middleware/csp.ts`) allows `'unsafe-inline'` scripts and styles,
  sets `frame-ancestors 'none'`, and is sent on `/_emdash` routes only. That matches the
  Security Baseline.

**In production today** no public request reaches this code, because of the routing in R9. The
fixture site's server-rendered probe page (`tests/e2e/header-contract.spec.ts`) is the one place
the server path is exercised. It now runs through EmDash, so it is where a leaked header would
show.

**Alternatives considered**: keep `src/middleware.ts` and accept `Server-Timing`. Rejected: it
fails FR-013 and the Security Baseline's header-contract rule on the first server-rendered page
(slice 8).

## R9. Routing: the admin reaches the Worker, public pages stay static

**Decision**:

- `assets.run_worker_first` becomes `["/api/*", "/_emdash/*"]`.
- `not_found_handling` stays `"404-page"`.
- Nothing else changes.

**Rationale**:

- **What the two settings do.** `run_worker_first` takes patterns, with `*` matching deeply
  (`workers/static-assets/binding`, 2026-11-30). A request that matches no asset and no pattern
  is answered by the static 404 page and never runs the Worker (slice 4 finding).
- **EmDash's public routes.** 1.7.0 injects three on-demand public routes when the site has none
  of its own:
  - `/sitemap.xml`
  - `/sitemap-[collection].xml`
  - `/.well-known/oauth-protected-resource`

  It also injects `/.well-known/oauth-authorization-server/_emdash`. It skips `/robots.txt`,
  because `src/pages/robots.txt.ts` exists (`hasUserDefinedPublicRoute`). These routes are built
  into the server bundle but match no `run_worker_first` pattern, so they are unreachable and
  read nothing.
- **This is the structural fact behind FR-015.** The only Worker paths are `/api/*`, which goes
  to the hand-written router and never into Astro, and `/_emdash/*`, which is behind Access
  except for media.
- **The site's sitemap is unaffected.** `@astrojs/sitemap` writes `sitemap-index.xml` and
  `sitemap-0.xml` as static files, which the asset layer serves first.
- **The test in R12** asserts the exact `run_worker_first` list, so a later change cannot open
  `/sitemap.xml` or a catch-all to the Worker without a reviewed test change.

**Alternatives considered**: dropping `not_found_handling` so Astro serves the 404 page.
Rejected: every unknown path would then run the Worker. That is slice 8's decision, if it is
ever made.

## R10. Workers Free risk and the re-measure

**Decision**: Don re-measures one admin save and one publish on production on Workers Free, once
setup is complete, and records the results in the roadmap (FR-025). The fallback is Workers Paid
at $5 a month.

**How the numbers are read**:

- **CPU time** comes from `pnpm exec wrangler tail dcc-web --format json --env-file /dev/null`
  while he saves and then publishes a throw-away test entry. Each event's `cpuTime` (or the
  spike's `spike/tail-summary.mjs` reading of it) and `outcome` are noted. An `outcome` of
  `exceededCpu` or similar means the request was refused.
- **Query counts** cannot come from the spike's source any more, because 1.7.0 no longer sends
  `Server-Timing` on production `/_emdash/api` responses. The count is read from the content
  database's own metrics instead: the dashboard's D1 > `dcc-web-content` > Metrics shows read and
  write queries per minute. The save and the publish are each done alone in a quiet minute. A
  D1 error `Too many API requests by single worker invocation` in the tail is a refusal.
- **Clean-up.** The test entry is deleted afterwards, so production holds no content before
  slice 8.

**Reading the result**:

| Result | What is recorded |
|---|---|
| Both succeed | The CPU and query figures, and "stays on Free, $0" |
| Either is refused | The refusal, "move to Workers Paid, $5 a month". The move is one dashboard change by Don, under Principle VIII, with no amendment. The pull request that records it states the cost |

This is listed as a `[PREVIEW-CHECK]` for after the merge. It is not faked locally: local
`wrangler dev` has no Free-plan limits.

**Alternatives considered**: a committed measurement script. Rejected: it would be new code with
its own tests, for a one-off check that the spike's method covers.

## R11. The old `dcc-web-preview` Worker (FR-024)

**Decision**:

- **`env.preview` binds none of the three CMS bindings.**
- **The new invariant in `config-files.test.ts`:**
  - The `previews` block equals `env.preview` on every key `env.preview` has. That is `vars`,
    `ai` and `send_email`, plus `DB` in `d1_databases`.
  - On top of that, the `previews` block holds exactly the CMS bindings: `CONTENT_DB` in
    `d1_databases`, plus `r2_buckets` and `kv_namespaces`.
  - Each CMS binding points at a resource that differs from production's.
  - `env.preview` has no `CONTENT_DB`, `r2_buckets` or `kv_namespaces`.

**Rationale**:

- **The conflict being resolved.** The old test required `previews` to equal `env.preview`
  exactly, and FR-024 forbids `env.preview` a content database. The old rule existed so the two
  preview paths behaved alike until slice 3. The new rule keeps that equality for everything
  both paths serve, and states the one deliberate difference.
- **Nothing is weakened.** Every old assertion still holds for the shared keys. The new ones add
  coverage.
- **Why the old Worker cannot serve an admin.** Its Workers Builds are switched off (slice 2),
  so it keeps running its last pre-EmDash build, which has no `/_emdash` route. Even if this
  code were deployed to it, `CONTENT_DB` would not be bound and every admin route would fail
  with EmDash's `BINDING_NOT_FOUND`. No admin, and no database whose setup is unfinished.
- **The preview deploy.** `scripts/deploy/preview.ts` still runs migrations with
  `--env preview`. That is the `DB` questions database only; the content database has no site
  migrations.

## R12. Tests: one primary layer per behaviour

Layer names are those of `docs/testing.md` ("Where a test goes"). A second layer is used only
where the reason is given. `contracts/configuration.md` is the current statement of each
invariant; where this table is shorter (N1, N2, and the rows F3, S1 and S2 added at analysis),
the contract wins.

| Behaviour (requirement) | Primary layer and file | Notes |
|---|---|---|
| Admin and API routed to the Worker; public paths are not (FR-002, FR-015) | Unit: `tests/unit/site/config-files.test.ts`. `run_worker_first` is exactly `["/api/*", "/_emdash/*"]` and `not_found_handling` is `"404-page"` | Second layer, E2E `tests/e2e/no-content-reads.spec.ts`. Reason: only the running Worker shows which path a request takes. On the E2E server (wrangler dev), every sitemap page plus `/robots.txt`, `/sitemap.xml`, `/sitemap-posts.xml` and an unknown path answers without `Server-Timing`, and `/sitemap.xml` answers the static 404 page |
| No public route reads the content database or media bucket (FR-015, SC-004) | Unit: `tests/unit/site/no-content-reads.test.ts` | Scans `src/pages/**`, `src/components/**`, `src/layouts/**`, `src/lib/**` and `worker/src/**`. No module imports `emdash`, `emdash/*`, `astro:content`'s `getLive*`, or names `CONTENT_DB` or `MEDIA`. Allowed exceptions: `src/live.config.ts`, the Worker entry and the stub |
| Config: `mcp: false`, co-editing off, no plugins or sandbox, `registry: false`, `toolbar: false`, `fonts: false`, English admin, no placeholders, `defaultRole: 10`, Access with `CF_ACCESS_AUDIENCE`, `middleware.outer` (FR-003, FR-009) | Unit: `tests/unit/site/astro-config.test.ts` | Loads `astro.config.mjs` and finds the `emdash` integration's options. If EmDash keeps them private, the test reads the options module `src/lib/emdash-options.ts`, which the config imports |
| Adapter config: sessions on, adapter unchanged otherwise | Unit: `config-files.test.ts` "astro.config.mjs" | The existing "no sessions" assertion is rewritten to say sessions are on |
| Wrangler config: bindings, preview twins differ, `env.preview` has no CMS bindings, `nodejs_compat`, `secrets.required`, `EMDASH_SITE_URL` var, no cron (FR-006, FR-007, FR-008, FR-020, FR-024) | Unit: `config-files.test.ts` | The new invariant is in R11. "Real UUID, no placeholder, all distinct" for the two new D1 IDs and the two KV IDs is the test that is red at the hand-off (contracts/handoff.md) |
| E2E Wrangler config keeps the CMS bindings, local only | Unit: `config-files.test.ts` ("generates the e2e config…") | `toE2eWranglerConfig` needs no change. The test states that `CONTENT_DB`, `MEDIA` and `SESSION` survive |
| Preview deploy passes `EMDASH_SITE_URL` (R6) | Unit: `tests/unit/site/deploy-preview.test.ts` | |
| Seed validates and is model only (FR-017, US5 scenario 1) | Unit: `tests/unit/content-model/seed.test.ts` | Calls `validateSeed()` from `emdash/seed`, the same function `emdash seed --validate` runs (CLI source). Asserts `valid`, no warnings, no `content`, `bylines`, `sections` or taxonomy `terms`, and `commentsEnabled: false` plus `no-scheduling` on every collection |
| Seed equals the description and the generated baseline (FR-021, US5 scenario 2, SC-005) | Unit: `tests/unit/content-model/description.test.ts` | Each collection and field slug in the seed appears in `docs/content-model.md` under its collection heading, and the reverse. Each appears in `emdash-env.d.ts`. Taxonomies and menus are listed both ways too |
| Every field of today's file collections has a home or a reason (US5 scenario 3, SC-005) | Unit: same file | Reads the Zod schemas' keys from `src/content/collections/*-rules.ts` through their exported schema functions. Each key must appear in the "From files" table of `docs/content-model.md`, which names a seed field, an EmDash built-in or "stays in code" |
| Field rules carry today's rules where EmDash can (FR-019) | Unit: `seed.test.ts` | Table-driven: problem has `maxLength` 140, now topics 200, status `options` equals `projectStatuses`, reading path position 1 to 4, and so on. Driven from the same constants the file schemas export, so the rule is not restated as a literal |
| Header contract on server-rendered public responses, no `Server-Timing`; `/_emdash/*` left to EmDash (FR-013, FR-014) | Unit: `tests/unit/site/middleware.test.ts`, for the outer middleware | Second layer, E2E `tests/e2e/header-contract.spec.ts` gains "no `Server-Timing`". Reason: only the built Worker runs EmDash's real pipeline around the probe page |
| Admin answers only behind Access (FR-009, local part) | E2E: `tests/e2e/admin.spec.ts` (e2e project, E2E server) | With no `Cf-Access-Jwt-Assertion`, `/_emdash/admin` and `/_emdash/api/manifest` give no admin page or data (401 or 403), and `/_emdash/api/mcp` is 404. Only the running Worker shows it |
| Budget, CSP, visual, accessibility and API checks unchanged (FR-016, SC-003) | The existing suites, unchanged | No threshold, baseline or snapshot is touched. See R14 |
| Setup-check items (FR-023) | Unit: `tests/unit/setup-check/checks/<item>.test.ts`, one per new item, each with a passing and a failing case through fake providers | Plus the existing registry and docs drift tests (`docs/setup.md` sections match `items.ts`) |
| CI crawl never calls setup (R7) | Unit: the existing `scripts/site-check` crawl tests | The crawl's address set has no path under `/_emdash/` |
| Sign-in through Access on production and a preview, setup on both databases, save and publish measured, the FR-026 re-tests, media open without sign-in | **Preview checks for Don** (quickstart.md) | Not faked locally |

**Test-first order** (Principle I):

- **Tests that are red before the code:**
  - the config, seed, description, outer-middleware and setup-check tests are written first and
    fail;
  - the E2E admin and no-reads specs fail too, because `/_emdash/admin` is the 404 page.
- **The header-contract `Server-Timing` assertion** passes before EmDash is installed, because
  no header exists yet. It turns red when EmDash is installed and the old middleware is still in
  place. The tasks order the steps so that red is seen before the middleware moves.

**Vitest plugin filter** (slice 4 hand-off). The unit runner already removes Vite plugins whose
name matches `/cloudflare/i` (`vitest.config.ts`).

- **The rule.** EmDash's integration adds its own Vite plugins (virtual modules and the
  admin-locale resolver). The unit tests need the site's content config, not EmDash, so the
  filter widens to plugins named `emdash` if they break the Node runner. The test that already
  pins the filter (`config-files.test.ts` "vitest.config.ts") states which names are filtered.
- **Unit tests that import `emdash/seed`** import the package directly, not through Vite
  virtual modules.

## R13. Setup walkthrough and the setup check

**Decision**: six new setup items, 19 to 24, in a new "Content management" part of
`docs/setup.md`. Each has the same five sections as items 1 to 18, and the
`/setup-walkthrough` skill gains a matching section:

- What it is for
- Where to do it
- How it will be confirmed
- Constitution principle
- Secrets

The fields of each item are in `contracts/setup-items.md`.

1. `content-database` (19)
2. `media-bucket` (20)
3. `session-store` (21)
4. `emdash-secrets` (22)
5. `admin-access` (23): the production Access applications
6. `admin-sign-in` (24)

**Rationale**:

- **Shape.** `scripts/setup-check/items.ts` is the single registry. `docs/setup.md` is
  drift-tested against it, with one section per item. Appending keeps the numbers and anchors of
  items 1 to 18.
- **New provider reads.** The read-only token in `.env` gains three permissions (item 2, "Local
  credentials"). The `CloudflareReader` gains:
  - `listR2Buckets` (Workers R2 Storage: Read)
  - `listKvNamespaces` (Workers KV Storage: Read)
  - `listAccessApplications` (Access: Apps and Policies Read)

  D1 queries already run with D1 Read (`listD1AppliedMigrations`). Item 24 reads
  `emdash:setup_complete` and counts admin users with the same query API, so it confirms setup
  without signing in.
- **Item 16 stays unchanged.** It still reports any Cron Trigger as a problem (FR-020).
- **FR-027 (dependency alerts)** is already covered. Dependabot security alerts are on for the
  whole repository (item 8) and read the lockfile, which will hold the new packages.
  `.github/dependabot.yml` deliberately lists only Actions for *version* updates, because npm
  stays on exact pins and the release-age delay. No change; the plan states it.

## R14. Visual baselines and the proof that nothing a visitor sees changes

**Decision**: no baseline moves, and no task runs `test:visual:update`.

**The proof**:

1. The visual project runs unchanged in CI on both platforms. A changed pixel fails it, because
   updates are never automatic (`config-files.test.ts`).
2. **An HTML comparison**, done once by the implement phase and recorded in the PR body. It
   builds `main` and the branch and compares every `dist/client/**/*.html`. They must be byte
   for byte equal, except for the one difference spec FR-016 names (the assessment loader's file
   name, found at T025).
   - Any difference is a finding to remove, not to accept. Example: a style hash from EmDash's
     fonts, which `fonts: false` should already prevent.
   - `@astrojs/react` must add no script to a public page, because no public component is a
     React island.
3. The budget project runs with unchanged thresholds. JS stays at most 10 KB and total weight is
   unchanged.

The privacy policy is unchanged, because nothing about visitors is collected (FR-016). Its
existing test passes as it is.

## R15. Where the documentation and the spike disagree

| Topic | Spike or roadmap | Current release or docs | What the plan does |
|---|---|---|---|
| Model baseline file | `.emdash/schema.json` (roadmap "Target state") | Written only by an authenticated `emdash types`; `emdash-env.d.ts` is generated without a token | Commits `emdash-env.d.ts` (R4) |
| Query count for the save measurement | `Server-Timing` on admin API responses | Not sent on production `/_emdash/api` since 1.7.0 | D1 metrics (R10) |
| Passkey step in Access mode | Answered on 1.6.0 (re-test) | Refused with 400 outside `astro dev` in 1.7.0 | Kept as Don's re-test (FR-026) |
| Worker default export | Object with `fetch` and `scheduled` | `EmDashWorker` class recommended; object form still supported | Object form through `createWorkerEntry`, no `scheduled` (R5) |
| Preview `EMDASH_SITE_URL` | Not set | Docs: required for preview setup. Source: falls back to the request host on Workers | Passed per preview by the deploy script (R6) |
| Access application path | `/_emdash` | Docs write `/_emdash/*` and say the bare path covers sub-paths | `/_emdash`, as proven (R7) |
| `.emdash/migrations.json` | Committed on the spike branch | A build output rewritten each build | Gitignored (R4) |

None of these contradicts a roadmap decision. The baseline file name is the only roadmap
wording that changes, and slice 13 carries it.

## R16. Fixture builds scanned EmDash's sources

**Finding**: with EmDash installed (`node_modules` is 2.1 GB), one fixture build peaked at about
10 GB and took about 30 s. The production build of the same code takes about 2 GB and 8 s. A
whole `pnpm run test:build` started a build in every Vitest worker at once, ran a 32 GB machine
out of memory and restarted it.

**Cause**: both fixture builders (`tests/build/fixture-site.ts` and
`scripts/build-fixture-site.ts`) linked the repository's `node_modules` into the fixture site
root, and the build harness kept its Astro and Vite caches inside that root
(`.astro-cache/vite-sync/deps` held 96 MB of EmDash's pre-bundled admin code). The build scans its
root for class names, so it read EmDash's sources through both. The fixture site's stylesheet grew
to 455 KB with EmDash and Kumo classes in it; production's has none. The build project also had no
worker cap.

**Fix**:

- No `node_modules` link in a fixture root. Packages resolve by walking up to the repository's
  own, because every fixture root is inside the repository.
- Each fixture site's Astro and Vite caches go in a folder beside it (`<root>-cache`, from
  `fixtureCaches` in `scripts/build-fixture-site.ts`), still one per site so parallel builds do not
  share one. The harness's `cleanup` removes it with the site.
- The `build` Vitest project runs at most two workers (`maxWorkers: 2`), in a group of its own
  (`sequence.groupOrder: 1`), because Vitest refuses two projects with different caps in one group.

**Measured after the fix** (2026-12-02, one fixture build of the default site): 8.9 s, peak
3.4 GB for the build and the process that started it, site stylesheet 83 KB with no EmDash or Kumo
class. Each of the 14 build test files run alone peaked between 2.9 and 4.2 GB, Vitest included.
The whole `pnpm run test:build` at two workers: 14 files and 256 tests passed in 291 s, peak
7.2 GB. The Playwright fixture site builds in 11 s at a peak of 3.3 GB.

**Tests**: the unit test `fixture-site-content.test.ts` ("the fixture site's root") checks the
Playwright site's layout and the cache location; the `sync` run in `fixture-site.test.ts` checks
the harness's root and its cleanup; build test P2 (contract P2) fails on any stylesheet a public
page loads that names EmDash or Kumo; `config-files.test.ts` holds the worker cap.

## Sources

- EmDash 1.7.0 package source:
  - `dist/config-*.d.mts`
  - `dist/astro/index.mjs`
  - `dist/astro/middleware.mjs`
  - `dist/astro/middleware/auth.mjs`
  - `dist/astro/routes/api/setup/index.mjs`
  - `dist/apply-*.mjs`
  - `dist/validate-*.mjs`
  - `dist/cli/index.mjs`
  - `@emdash-cms/cloudflare` `dist/index.d.mts` and `dist/worker.d.mts`
- EmDash docs source at `138d3b67`:
  - `deployment/cloudflare.mdx`
  - `reference/configuration.mdx`
  - `existing-project.mdx`
  - `themes/seed-files.mdx`
  - `reference/field-types.mdx`
  - `reference/cli.mdx`
  - `guides/authentication.mdx`
  - `guides/media-library.mdx`
  - `packages/core/CHANGELOG.md`
- emdash#4218, still open (last updated 2026-11-16).
- Astro docs, through `astro-docs` MCP:
  - [defineLiveCollection](https://docs.astro.build/en/reference/modules/astro-content/#definelivecollection)
  - [Live content collections](https://docs.astro.build/en/guides/content-collections/#live-content-collections)
  - [Cloudflare adapter, Sessions](https://docs.astro.build/en/guides/integrations-guide/cloudflare/#sessions)
  - [sessionKVBindingName](https://docs.astro.build/en/guides/integrations-guide/cloudflare/#sessionkvbindingname)
  - [addMiddleware](https://docs.astro.build/en/reference/integrations-reference/#addmiddleware-option)
  - [Chaining middleware](https://docs.astro.build/en/guides/middleware/#chaining-middleware)
  - [image.remotePatterns](https://docs.astro.build/en/reference/configuration-reference/#imageremotepatterns)
- Cloudflare docs, raw Markdown, with each page's dateModified:
  - `d1/platform/limits` (2026-11-30)
  - `r2/pricing` (2026-10-30)
  - `kv/platform/limits` (2026-10-30)
  - `workers/platform/limits` (2026-11-25)
  - `images/pricing` (2026-10-19)
  - `workers/previews/configuration` (2026-11-30)
  - `workers/static-assets/binding` (2026-11-30)
  - `workers/configuration/secrets` (2026-11-30)
  - `cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app` (2026-04-17)
  - `cloudflare-one/access-controls/policies` (2026-11-17)
  - `cloudflare.com/plans/sase-zero-trust.md`
- The spike branch `spike/emdash-214`:
  - `astro.config.mjs`
  - `src/worker.ts`
  - `src/live.config.ts`
  - `wrangler.jsonc`
  - `spike/cloudflare-workers-stub.mjs`
  - `spike/cloud-access.sh`
  - `spike/tail-summary.mjs`
  - `seed/seed.json`
  - `emdash-env.d.ts`
