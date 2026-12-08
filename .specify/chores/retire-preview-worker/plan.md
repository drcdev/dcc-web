# Chore plan: retire-preview-worker (issue #216)

Branch: `chore/retire-preview-worker`, from `main` at 8ab98c72 (after #255).
Issue: https://github.com/drcdev/dcc-web/issues/216. One pull request, which says `Closes #216`.
The roadmap the issue points to was deleted in #226, so the issue body is the whole spec.

Terms used below:

- **Old Worker:** the `dcc-web-preview` Worker, declared as `env.preview` in `wrangler.jsonc`.
  Its builds were disconnected in #82. It serves nothing anyone reads.
- **Preview database:** the D1 database also named `dcc-web-preview`. Every Worker Preview of
  `dcc-web` binds it through the `previews` block. It **stays**, because D1 has no rename.
- **Migrations config:** a new file, `wrangler.preview-migrations.jsonc`, that declares only the
  preview database at top level so `wrangler d1 migrations apply` can reach it (W1).

## Goal

Delete the last configuration, code, tests and docs that name the old `dcc-web-preview` Worker or
the `env.preview` block now that branch previews are Worker Previews of `dcc-web` (#82). Don
deletes the Worker himself in the dashboard after the PR merges. The preview database keeps its
name and stays bound by `previews`. The issue's order conditions: the ten-merged-PR count is met
(25 merges since 2026-12-01). The Cloudflare adapter condition is met (PR #232 and every content
slice since previewed on `dcc-web`). **Don waived the two-week soak (to 2026-12-15) on
2026-12-08** and said to do #216 now. This is a chore: production and previews serve the same
bindings, variables and pages before and after. The one functional change is how the preview
deploy reaches the preview database for migrations: through Cloudflare's documented migrations
config file instead of `--env preview`.

## Acceptance

### Before state (8ab98c72)

Recount commands, run from the repository root (tracked files only, so the untracked
`wrangler.e2e.json` in the main checkout is never counted):

```sh
# P1: the env.preview block and anything that reads or names it, and the dead config key.
git grep -n -E 'env\??\.preview|env: *"preview"|environment: *"preview"|--env[ ",]+"?preview|previewWorkerName|databaseName\("preview"\)|project\("preview"|"env": *\{' -- . ':!specs/**' ':!.specify/**'
# P2: every line that names dcc-web-preview (the old Worker or the database of the same name).
git grep -n 'dcc-web-preview' -- . ':!specs/**' ':!.specify/**'
```

P1 before, 50 lines: `tests/unit/site/config-files.test.ts` 23, `docs/setup.md` 4,
`.claude/skills/setup-walkthrough/SKILL.md` 3, `wrangler.jsonc` 3 (comment lines 57 and 59, the
`"env": {` line), `worker/vitest.config.ts` 3, `tests/unit/setup-check/checks/contact-helpers.ts` 2,
`tests/unit/site/deploy-preview.test.ts` 2, and 1 each in `scripts/deploy/preview.ts`,
`scripts/setup-check/checks/contact-shared.ts`, `scripts/setup-check/schemas.ts`,
`scripts/setup-check/types.ts`, `setup/config.json`, `tests/unit/setup-check/checks/cms-helpers.ts`,
`tests/unit/setup-check/checks/contact-bindings.test.ts`, `tests/unit/setup/docs-structure.test.ts`,
`tests/unit/setup/drift.test.ts`, `worker/test/environments.test.ts`.

P2 before, 47 lines: `docs/setup.md` 9, `tests/unit/setup-check/checks/contact-bindings.test.ts` 4,
`tests/unit/setup/docs-structure.test.ts` 4, `.claude/skills/setup-walkthrough/SKILL.md` 3,
`tests/unit/setup-check/checks/contact-helpers.ts` 3, `tests/unit/site/deploy-preview.test.ts` 3,
`wrangler.jsonc` 3, `tests/unit/setup-check/checks/cms-helpers.ts` 2,
`tests/unit/setup-check/providers/contact-readers.test.ts` 2, `tests/unit/setup/cms-resources.test.ts` 2,
`tests/unit/site/deploy-production.test.ts` 2, and 1 each in `CLAUDE.md`, `docs/operations.md`,
`scripts/setup-check/checks/contact-bindings.ts`, `scripts/setup-check/checks/contact-shared.ts`,
`scripts/setup-check/checks/workers-builds.ts`, `scripts/setup-check/items.ts`,
`scripts/setup-check/types.ts`, `setup/config.json`, `tests/unit/scripts/restore-drill.test.ts`,
`tests/unit/setup/skill-behaviour.test.ts`.

The explore phase missed two live readers of `env.preview`, both found by P1:
`scripts/setup-check/checks/contact-shared.ts:60` (`readContactConfig` reads the preview database
id from `env.preview`; without it the contact-bindings check would see an empty id) and
`tests/unit/setup/drift.test.ts:158`. It also missed that `wrangler types` reads `env.preview`
(see W4).

### Class-B allow-list (names the preview database, which stays)

After the change, P1 returns **zero lines**. Every P2 line must be in this list; any other P2 line
is a class-A miss. Line numbers will move, so the list names the content.

| File | What the line is |
|---|---|
| `wrangler.jsonc` | `previews.d1_databases` `DB` entry's `database_name` |
| `wrangler.preview-migrations.jsonc` (new) | its one `database_name` |
| `scripts/deploy/preview.ts` | the database argument of the migrations step |
| `scripts/setup-check/checks/contact-shared.ts` | `PREVIEW_DB_NAME` |
| `docs/setup.md` | `wrangler d1 create dcc-web-preview …`; the Databases paragraph naming the preview database; the sentence on where its id is copied |
| `.claude/skills/setup-walkthrough/SKILL.md` | `wrangler d1 create dcc-web-preview …`; the sentence on where the ids are copied |
| `docs/operations.md` | the row saying the preview database keeps its name because D1 has no rename |
| `tests/unit/site/deploy-preview.test.ts` | the expected migrations step |
| `tests/unit/site/deploy-production.test.ts` | "production steps never name the preview database" |
| `tests/unit/scripts/restore-drill.test.ts` | the `PROTECTED` database list |
| `tests/unit/setup-check/providers/contact-readers.test.ts` | D1 list fixtures (2) |
| `tests/unit/setup/cms-resources.test.ts` | the D1 list stub and "never creates it again" (2) |
| `tests/unit/setup-check/checks/contact-bindings.test.ts` | D1 list fixture and the "not found" detail (2) |
| `tests/unit/setup-check/checks/contact-helpers.ts` | the default preview database name |
| `tests/unit/setup-check/checks/cms-helpers.ts` | the `previews` `DB` fixture entry |
| `tests/unit/setup/docs-structure.test.ts` | the `d1 create dcc-web-preview` assertion |

### Criteria

1. P1 returns zero lines; every P2 line is in the allow-list above. The implement and review
   summaries record the after counts. (recount commands above)
2. `wrangler.jsonc` has no `env` key. The `previews` block is byte-for-byte unchanged apart from
   the comment above it. (test: `config-files.test.ts` "has no env block"; review: `git diff`)
3. `pnpm run deploy:preview` applies migrations to the preview database only:
   `wrangler d1 migrations apply dcc-web-preview --remote --config wrangler.preview-migrations.jsonc`,
   then `wrangler preview …` as before. The migrations config's one database equals the
   `previews` `DB` entry (name, id, `migrations_dir`), its id is not production's, and
   `wrangler.jsonc` has no top-level database of that name, so the step fails rather than reaching
   production if `--config` is ever dropped. No deploy step has `--env`. (test, written first:
   `deploy-preview.test.ts`, `config-files.test.ts`)
4. The setup check reads the preview database id from `previews`, and no config, schema, type or
   fixture has `previewWorkerName`. (test: `contact-bindings.test.ts`)
5. The Worker test project `preview` still runs `worker/test/environments.test.ts` with the
   variables from `previews.vars` and the database names from `previews`, and passes. (test)
6. `pnpm run typecheck` passes with `worker/worker-configuration.d.ts` regenerated by the pinned
   Wrangler (4.169.1). (test)
7. Every new or changed assertion is run red before its implementation, and each implement summary
   records the red run. (test)
8. The gate is green: `verify:quick` after each work item, the local changed-paths tier (full, since
   the change touches `wrangler.jsonc`, `scripts/` and `worker/`), then `verify` in CI. The CI
   preview crawl on this PR passes, which needs the Workers Build's migrations step to have
   succeeded. (CI)
9. - [ ] This PR's Workers Build log (`Workers Builds: dcc-web`) shows the migrations step run
     against `dcc-web-preview` with `--config wrangler.preview-migrations.jsonc` and finish with no
     error (expected: no migrations to apply), before `wrangler preview`. The orchestrator can read
     it with the read-only token. [PREVIEW-CHECK]
10. - [ ] After merge and Don's deletion, `pnpm setup:check` reports `contact-bindings` and
     `workers-builds` complete, and `https://www.doncoleman.ca/` serves as before. [PREVIEW-CHECK]

## Scope

**In:** `wrangler.jsonc` (`env` block and the comment above `previews`), a new
`wrangler.preview-migrations.jsonc`, `scripts/deploy/preview.ts`, `worker/vitest.config.ts`,
`worker/test/environments.test.ts` (header comment), `worker/worker-configuration.d.ts`
(regenerated), a new `worker/src/preview-vars.d.ts`, `scripts/setup-check/` (`contact-shared.ts`,
`contact-bindings.ts`, `workers-builds.ts`, `items.ts`, `schemas.ts`, `types.ts`),
`setup/config.json`, `docs/setup.md`, `docs/operations.md`, `CLAUDE.md`,
`.claude/skills/setup-walkthrough/SKILL.md`, and the tests that read them.

**Out:**

- `specs/**`, `.specify/chores/**` and `.specify/bugs/**`: historical records, never rewritten.
- The `dcc-web-preview` D1 database: it stays and keeps its name.
- Deleting the Worker: Don's step, after merge (below).
- The untracked `wrangler.e2e.json` in the main checkout: not in git, not this PR.
- `docs/testing.md`: its note that `environments.test.ts` runs in two Worker projects stays true.
- `tests/build/production-build.test.ts` "in every env" loop: generic, still correct with no envs.

**Follow-ups for the PR body:**

- Don's step below (delete the Worker; keep the database).
- If a future Wrangler release makes `wrangler types` read the `previews` block, delete
  `worker/src/preview-vars.d.ts`. The W4 test will then fail on a duplicate property, which
  points at it.

## Constitution Check

- **I. Test-First:** every changed behaviour gets its assertion first and seen red: the deploy step
  list and migrations config (W1), the setup-check reader (W2), the Worker preview project (W3), the
  config shape and types (W4), the docs guards (W5).
- **II. Automated Release Gate:** `verify` stays required. The preview crawl still fails the PR if
  the Workers Build cannot apply migrations, because `wrangler preview` never runs.
- **III. Human Review:** Don approves the PR and deletes the Worker himself.
- **IV. First-Party Before Custom:** the migrations step uses the file Cloudflare's Previews docs
  prescribe for this exact case. The custom options (a temporary config written by the script;
  `--preview` with `preview_database_id`) are rejected in W1. Citations below.
- **V. Cached by Default:** no change.
- **VI. Content in the CMS, Code in Git:** no content change. Config stays in Git.
- **VII. Private Data:** no new data, secret or log. Database ids are not secret.
- **VIII. Cloudflare Best Practices:** configuration stays committed and applied by Workers Builds.
  One Worker, previews isolated on their own database, and the dashboard step is a one-time account
  change Don runs.
- **IX. Cost Ceiling:** USD 0 change; one idle Worker fewer.
- **X. Accessible, Fast and Private:** no change. Previews keep `SITE_ENVIRONMENT=preview` and so
  stay `noindex`.
- **XI. Spec Kit Workflow:** run as `/chore`; no user-visible behaviour changes.

## Design decisions

### The preview migrations step (W1)

Today: `wrangler d1 migrations apply DB --remote --env preview`. With `env.preview` gone, the
`DB` binding at top level is production's.

Findings (Wrangler 4.169.1, the pinned version; the main checkout's `node_modules` holds 4.164.0,
so run `pnpm install` first):

- `wrangler d1 migrations apply <database>` takes "the name or binding of the DB" (Wrangler D1
  commands page). The D1 migrations reference recommends the database **name**, because a binding
  can change and a name cannot.
- Wrangler resolves `<database>` from the top-level `d1_databases` (or `env.<name>` with `--env`)
  only. Probed locally with `d1 migrations list … --local`: against `wrangler.jsonc` without `env`,
  both `PREVIEW_DB` and `dcc-web-preview` fail with "Couldn't find a D1 DB with the name or binding
  …". It does not read `previews`.
- Cloudflare's Previews "Resources and isolation" page, section "D1 migrations", prescribes exactly
  this: a separate `wrangler.preview-migrations.jsonc` with only `d1_databases`, the preview
  database copied from `previews.d1_databases`, `migrations_dir: "migrations"`, applied with
  `wrangler d1 migrations apply <db> --remote --config wrangler.preview-migrations.jsonc`, then
  `wrangler preview`. Probed locally: a file with only `d1_databases` (no `name`, `main` or
  `compatibility_date`) is accepted and lists all three migrations.
- `--preview` "executes against a preview D1 DB", meaning `preview_database_id` on a binding. That
  is the `wrangler dev` preview database, not Worker Previews. Using it would put the preview id on
  production's top-level `DB` binding (also changing `wrangler dev --remote`), and dropping the flag
  by mistake would migrate production. Rejected.
- A temporary config written by `preview.ts` at run time is custom code where a documented file
  exists. Rejected.

**Decision:** add `wrangler.preview-migrations.jsonc` (binding `PREVIEW_DB` as in Cloudflare's
example, `database_name` `dcc-web-preview`, the `previews` `DB` id, `migrations_dir`
`migrations`, no trailing commas). The step becomes
`["d1", "migrations", "apply", "dcc-web-preview", "--remote", "--config", "wrangler.preview-migrations.jsonc"]`.
The database argument is the name, per the D1 reference. It fails closed: without `--config`,
Wrangler cannot find `dcc-web-preview` in `wrangler.jsonc` and stops. A unit test ties the file to
`previews` so the two cannot drift. Workers Builds runs `pnpm run deploy:preview` from the
repository root (docs/setup.md item 9), so the relative `--config` path holds and the build and
preview commands stay unchanged.

### The Worker preview test project (W3)

`@cloudflare/vitest-plugin`'s `wrangler.environment` picks an `env.<name>` block; it has no option
for `previews` (Vitest integration configuration page). `miniflare.bindings` "override matching
names but leave other loaded bindings in place". **Decision:** keep both projects. The `preview`
project loads the top-level config with no `environment`, and adds every `previews.vars` entry
(read from the config, not typed) to `miniflare.bindings`. `EXPECTED_DATABASE_NAME` and
`OTHER_DATABASE_NAME` come from the `previews` and top-level `DB` entries. Each project still has
its own local D1. So the guarantees stay at the layer that can observe them: the Worker sees
`SITE_ENVIRONMENT=preview` and marks the contact email `[Preview]` (Worker test), and the preview
database is a different database named production plus `-preview` (Worker test and the unit test
over config). Nothing is removed.

### Types for the preview-only variables (W4)

`wrangler types` builds `Env` from the top level and `env.*` only. Probed with 4.169.1 on a copy
of `wrangler.jsonc` without `env`: `ALLOW_TURNSTILE_TESTING` and `SITE_ENVIRONMENT` disappear from
`Env` (and the `Cloudflare.PreviewEnv` interface goes). `worker/src/contact/submit.ts` reads both,
so `tsc -p worker` would fail. **Decision:** a short hand-written `worker/src/preview-vars.d.ts`
that merges both as optional literal properties into `Cloudflare.Env`, with a comment naming why. A
unit test reads `previews.vars` and checks each key is declared there with its value, so the
declaration cannot drift from the config. Putting the variables at top level instead would change
production, so it is not an option.

## Work items

Each item is done in order, leaves `bash scripts/run-guarded.sh 900 pnpm run verify:quick` green
on its own, and runs its new or changed assertions red first. Every new test is a **unit** test:
the cheapest layer that can read a config file or call a pure function ("Where a test goes",
`docs/testing.md`); the one Worker-layer change (W3) edits an existing Worker test project. No
second layer is added. `env.preview` stays in `wrangler.jsonc` until W4, so W1 to W3 are green with
it present.

### W1 — Preview migrations through the migrations config

- [ ] Done
- Files: new `wrangler.preview-migrations.jsonc`; `scripts/deploy/preview.ts` (step and header
  comment); `tests/unit/site/deploy-preview.test.ts`; `tests/unit/site/deploy-production.test.ts`;
  `tests/unit/site/config-files.test.ts` (the W04 test only, plus one new test).
- Tests, written first and run red (unit):
  - `deploy-preview.test.ts`: the expected step list in the first two tests becomes the new
    migrations step then the unchanged `preview` step. New: the step's database argument equals
    `wrangler.jsonc` `previews` `DB` `database_name`, differs from the top-level `DB` name, and is
    followed by `--config wrangler.preview-migrations.jsonc`; no step contains `--env`. "names no
    database, only the DB binding" becomes "never names the production database": the flat steps
    do not contain the top-level `DB` `database_name` (read from the config). The override-refusal
    test uses a neutral foreign name (`other-worker`) instead of `dcc-web-preview`.
  - `deploy-production.test.ts`: the override-refusal example (line 31) becomes `other-worker`;
    line 18 (production never names the preview database) stays (class B).
  - `config-files.test.ts` new "the preview migrations config targets the preview database only":
    `wrangler.preview-migrations.jsonc` has exactly the key `d1_databases`, with one entry whose
    `database_name`, `database_id` and `migrations_dir` equal the `previews` `DB` entry; its id is
    not the top-level `DB` id; no top-level `d1_databases` entry of `wrangler.jsonc` has that name
    or that binding.
  - `config-files.test.ts` W04: the preview script applies `dcc-web-preview` (by name), production
    still applies `DB`; the `'"--env", "preview"'` assertion becomes `'"--config", "wrangler.preview-migrations.jsonc"'`.
- **Coverage mapping:** "migrations step targets `DB` with `--env preview`" → replaced by the new
  step list and the migrations-config test; "names no database, only the DB binding" → "never names
  the production database" (the guarantee was "cannot reach production", now proved directly).

### W2 — Setup check reads the preview database from `previews`; drop `previewWorkerName`

- [ ] Done
- Files: `scripts/setup-check/checks/contact-shared.ts` (`WranglerConfig` type and
  `readContactConfig`: the `previews` `d1_databases` entry with binding `DB`),
  `scripts/setup-check/checks/contact-bindings.ts` (line 17 comment),
  `scripts/setup-check/checks/workers-builds.ts` (line 6 comment), `scripts/setup-check/items.ts`
  (item `workers-builds` text: drop the clause about the old Worker being kept),
  `scripts/setup-check/schemas.ts`, `scripts/setup-check/types.ts`, `setup/config.json`,
  `tests/unit/setup-check/checks/contact-helpers.ts`, `tests/unit/setup-check/checks/cms-helpers.ts`,
  `tests/unit/setup-check/checks/contact-bindings.test.ts`.
- Tests, first and red (unit, existing tests over a changed fixture): `contact-helpers.ts`
  `wranglerText` moves the preview database from `env.preview` to a `previews` block (binding `DB`)
  and has no `env`. The existing contact-bindings tests that match ids then fail until
  `readContactConfig` reads `previews`. Both `CONFIG` fixtures drop `previewWorkerName`.
- `contact-bindings.test.ts`: delete line 238 (`not.toMatch(/--env preview|dcc-web-preview/)`);
  rename "never reads or asks about dcc-web-preview" to "reads only dcc-web's Worker script"
  (assertion `asked === ["dcc-web"]` unchanged).
- **Coverage mapping:** line 238 → the line above it asserts the exact base-config command; the
  old Worker no longer exists to be named, and W4's "no env block" test makes any `--env preview`
  command impossible. `previewWorkerName` was read by nothing in `scripts/`; no guarantee is lost.
- Items and the drift test (`tests/unit/setup/drift.test.ts` item ids) are unchanged: no item is
  added or removed.

### W3 — Worker `preview` test project reads `previews`

- [ ] Done
- Files: `worker/vitest.config.ts`, `worker/test/environments.test.ts` (header comment only).
- Change: replace `databaseName(environment)` with a reader of the resolved config's top-level and
  `previews` `DB` names (the `unstable_readConfig` result exposes `previews`, already asserted in
  `config-files.test.ts`). The `preview` project drops `environment: "preview"` and spreads
  `previews.vars` into `miniflare.bindings`. Comments say what the project loads.
- Test: existing Worker test (`environments.test.ts`, both projects) must stay green. To see it
  red first, run the `preview` project once with the `previews.vars` spread left out: "marks the
  contact email as preview" must fail. Record that run.
- No assertion is removed.

### W4 — Remove `env.preview`; types and config tests follow

- [ ] Done
- Files: `wrangler.jsonc` (delete `env`; reword the comment above `previews` so it no longer says
  it must match `env.preview`), `worker/worker-configuration.d.ts` (regenerate with
  `pnpm run types:worker`, pinned Wrangler), new `worker/src/preview-vars.d.ts`,
  `tests/unit/site/config-files.test.ts`, `tests/unit/setup/drift.test.ts`.
- Tests, first and red (unit):
  - New "has no env block": `config` has no `env` key. It replaces the GI1 loop over `config.env`
    (whose `length > 0` check would fail) and the `env.*` loop in "no environment block overrides
    assets"; a future `env` block fails it and forces a review.
  - New "declares every preview variable for the Worker's types": each `previews.vars` key appears
    in `worker/src/preview-vars.d.ts` as an optional property with its literal value.
  - Re-pointed to `previews`: the D1 test (preview `DB` named production plus `-preview`, with
    `migrations_dir`; the `database_name` count becomes **four**: production's two and `previews`'
    two); the distinct-ids test (preview id from `previews`).
  - Lines removed from tests that keep their `previews` and top-level assertions: W7 (line 95),
    W9 (103), W11 (111), IMAGES (179, and the title), AI remote (201), crons (231), `send_email`
    loop (`env.preview` dropped), W8 (251), "marks only the preview environment" (256), secret-looking
    vars (313).
  - Deleted whole: "the previews block repeats env.preview's runtime bindings", "gives env.preview
    no CMS binding (W5)", "keeps the preview Worker off the production Custom Domain (#156)".
  - `drift.test.ts` Worker secrets: assert production's `secrets.required` names only; drop the
    `env.preview` list and the "minus the CMS secrets" comparison.
- **Coverage mapping:**
  - "previews repeats env.preview" → a mirror of a deleted block. What it guarded about `previews`
    itself stays: no `routes`/`triggers` (the exact-key test "adds exactly the preview content database…"),
    `ai` not remote ("never makes the AI binding remote"), `vars` (GI1 and "marks only…"),
    `send_email` (the `send_email` loop), `DB` (re-pointed D1 test).
  - "gives env.preview no CMS binding" and W7/W9/W11/IMAGES/W8 lines on `env.preview` → the old
    Worker is deleted; "has no env block" covers every such case.
  - Crons on `env.preview` → `previews` cannot have `triggers` (key list); production's empty list
    stays asserted.
  - "keeps the preview Worker off the production Custom Domain" → previews cannot carry `routes`
    (key list), and production's routes test stays.
  - Drift test preview secrets → the old Worker's secret list goes with it. The previews' secrets
    live in the Previews Base config, checked by setup items `contact-bindings` and
    `emdash-secrets`.
- `pnpm run typecheck` (with `wrangler types --check`) and both Worker projects pass.

### W5 — Docs, skill and their guards

- [ ] Done
- Files: `docs/setup.md`, `.claude/skills/setup-walkthrough/SKILL.md`, `CLAUDE.md`,
  `docs/operations.md`, `tests/unit/setup/docs-structure.test.ts`,
  `tests/unit/setup/skill-behaviour.test.ts`, `tests/unit/site/deploy-preview.test.ts` (docs part).
- Doc changes:
  - `docs/setup.md`: delete the "older `dcc-web-preview` Worker still exists" sentence (item 6);
    delete step 5 of the Workers Builds switch (disconnecting the old Worker's builds) and say
    `pnpm run deploy:preview` applies migrations through `wrangler.preview-migrations.jsonc`;
    Databases paragraph: the preview database is bound by `previews` (drop "until #216,
    `env.preview`"); the id-copy sentence names `previews` and `wrangler.preview-migrations.jsonc`;
    delete "`dcc-web-preview` is no longer checked here"; in the retired-secrets block delete the
    two `--env preview` lines and say "from `dcc-web`" instead of "from both Workers"; delete the
    "`dcc-web-preview` stays exposed until slice 3" bullet; delete the rate-limit sentence about the
    old Worker's public address.
  - `SKILL.md`: the id-copy sentence as above; delete the two `--env preview` lines and "both
    Workers"; delete "Tell Don that `dcc-web-preview` stays reachable…".
  - `CLAUDE.md`: delete "The old `dcc-web-preview` Worker is kept until #216 retires it."
  - `docs/operations.md`: the `dcc-web-preview` row says the preview questions database keeps that
    name because D1 has no rename; no mention of the Worker.
- Tests, first and red (unit):
  - `docs-structure.test.ts`: the workers-builds test drops the `` `dcc-web-preview`…disconnected ``
    match and is renamed; new assertion that the section names `wrangler.preview-migrations.jsonc`;
    the contact-bindings test drops `not.toContain("--env preview")`; the content-management part
    drops `toContain("dcc-web-preview")` and `toContain("#216")`; new assertion that `docs/setup.md`
    contains no `--env preview`.
  - `skill-behaviour.test.ts`: drop `toContain("dcc-web-preview")` in the content-management
    section; new assertion that `SKILL.md` contains no `--env preview`.
  - `deploy-preview.test.ts` docs part: delete "says dcc-web-preview builds are disconnected".
- **Coverage mapping:** the "disconnected builds" assertions guarded that the old Worker did not
  build branches twice; with the Worker deleted no build can exist. The "exposed until #216" and
  "#216" assertions guarded a warning about a Worker that no longer exists. The two `--env preview`
  absence checks move to whole-file checks (stronger).

## Docs citations (Principle IV)

Read 2026-12-08:

- Cloudflare, Previews "Resources and isolation", section "D1 migrations":
  https://developers.cloudflare.com/workers/previews/resources/ (the
  `wrangler.preview-migrations.jsonc` file, its contents, and the apply command with `--config`).
- Cloudflare D1, Migrations reference: https://developers.cloudflare.com/d1/reference/migrations/
  (name or binding accepted; prefer the database name).
- Wrangler D1 commands: https://developers.cloudflare.com/workers/wrangler/commands/d1/
  (`<DATABASE>` "the name or binding of the DB"; `--preview` "against a preview D1 DB").
- Workers Vitest integration, configuration:
  https://developers.cloudflare.com/workers/testing/vitest-integration/configuration/
  (`wrangler.environment`; `miniflare.bindings` override matching names and keep the rest).
- Local probes with Wrangler 4.169.1 (installed in a scratch directory): `wrangler types` on the
  config without `env` drops the two preview variables; `d1 migrations list` resolves the
  migrations config and fails closed against `wrangler.jsonc`. `wrangler d1 migrations apply --help`
  and `wrangler types --help` (4.164.0, the main checkout) show no option that reads `previews`.

## Risks

- **The migrations step only runs for real in Workers Builds.** A wrong path, name or id fails the
  PR's first preview build. The CI crawl then fails, which shows it, and criterion 9 is the
  `[PREVIEW-CHECK]` that reads the build log. Unit tests pin the step and tie the file to
  `previews`, so the residual risk is Workers Builds' working directory or environment, which
  item 9 documents as the repository root.
- **Two copies of the preview database id** (`previews` and the migrations config). Accepted per
  Cloudflare's docs; the W1 test fails on any drift.
- **No fallback preview path.** Once Don deletes the Worker, a Worker Previews outage on `dcc-web`
  has no second preview. Accepted by Don's waiver of 2026-12-08. Before he deletes it, reverting
  this PR restores the config; the Worker's builds stay disconnected either way.
- **Deleting the wrong thing.** The Worker and the database share a name. Don's step says to keep
  the database, and the orchestrator hands him the exact step.
- **The hand-written type file** could hide a future Wrangler change. The W4 test checks it against
  `previews.vars`.

## Don's step (after merge)

1. Delete the `dcc-web-preview` **Worker**. The orchestrator hands Don the exact step, from the
   current Cloudflare docs, when the PR has merged.
2. Do **not** delete the `dcc-web-preview` **D1 database**: every Worker Preview binds it.

Nothing reads the Worker and no build check for it runs, so the order has no CI effect. After the
merge is safest: the configuration that named it is gone before the Worker is.
