# Review: retire-preview-worker (issue #216)

Reviewed `git diff origin/main...HEAD` (commits 2be95930..2b5b2954) against `plan.md`, read-only. No test, build or Wrangler command was run. The review subagent could not write this file, so the orchestrator committed its text unchanged.

## Findings

### CRITICAL (0)
None. There is no constitution violation, no false coverage mapping, no weakened check and no change outside the plan's file list. The migrations step cannot reach production.

### HIGH (2)
- **H1** `scripts/setup-check/secrets.ts:79`: the `EMDASH_ENCRYPTION_KEY` purpose says "(the old preview Worker serves no admin)", which treats the retired Worker as still existing. The plan's scope list missed this file, and the recount commands do not catch the line. Fix: drop the parenthesis.
- **H2** `scripts/setup-check/secrets.ts:103`: the `PUBLIC_TURNSTILE_SITE_KEY` purpose says "set as a build variable on both Workers' Workers Builds". There is now one Workers Builds project, `dcc-web`, with production and preview variables (`docs/setup.md:560, :589`). Fix: "on `dcc-web`'s Workers Builds, for production and previews".

### LOW (8)
- **L1** `docs/writing.md:246`: "The preview Worker has its own copy of the content" now reads like the retired Worker. Suggest "A preview has its own copy…".
- **L2** `tests/unit/site/config-files.test.ts:203` names `dcc-web-preview` (the database argument of the migrations step), but it is missing from the plan's list of allowed lines. `docs/setup.md` now has 4 such lines against the list's 3 entries (line 498). All of them name the database, so the list is incomplete, not breached.
- **L3** `config-files.test.ts:225`: the test title says "empty cron list in both environments", but it now asserts only the top level. The `previews` side is covered by line 22. Retitle it.
- **L4** `config-files.test.ts:31`: the preview-vars check is a substring match. It passes when a variable is declared in only one of the two interfaces, and does not fail on a stale extra declaration. It does fail when a var is added to `previews.vars` without a declaration.
- **L5** `previews.vars.ALLOW_TURNSTILE_TESTING` is no longer pinned by any test. Before, only its equality with `env.preview.vars` was checked, and no test asserted the value itself, so no absolute guarantee is lost. Optional: assert the whole `previews.vars` object.
- **L6** The plan says the line above the removed `contact-bindings.test.ts:238` "asserts the exact base-config command". Line 237 is a `toMatch` substring check. The guarantee still holds, because no setup-check code emits `--env preview` and there is no `env` block. The wording is overstated, not false.
- **L7** `config-files.test.ts:17`: the comment "The retired preview Worker's `env.preview` is gone (#216)" is change-log narration. Suggest "No `env` block: previews are configured in `previews`".
- **L8** Notes only:
  - The regenerated `worker/worker-configuration.d.ts` makes `SESSION`, `MEDIA`, `CONTENT_DB`, `IMAGES` and the `EMDASH_*`/`CF_ACCESS_AUDIENCE` bindings required instead of optional. `NodeJS.ProcessEnv` loses the two preview vars, and nothing reads them through `process.env`.
  - In `worker/vitest.config.ts`, the `preview` project's local `DB` is now the top-level entry. Each project still has its own local D1, and the isolation test compares the injected names, as it did before.

## Checks 1–8
1. **Work items:** W1 to W5 are done as planned, and every changed file is on the plan's scope list. The only gaps are H1 and H2, which are omissions from the plan.
2. **Tests the plan names:** all are present at the unit layer, plus the existing Worker project.
   - `deploy-preview.test.ts`: lines 18-21, 24-27, 42, 59-67, 69-72 and 83.
   - `deploy-production.test.ts:31`.
   - `config-files.test.ts`: lines 18, 27, 166-197, 199-207 and 209-222.
   - `contact-bindings.test.ts:246`.
   - `docs-structure.test.ts`: lines 155-157, 165 and 171.
   - `skill-behaviour.test.ts:118`.
3. **Coverage mappings:** all true (table below). The guards that keep `previews` separate from production still exist, now over `previews`:
   - different D1 ids: lines 186-197 and 219;
   - no routes or triggers: lines 21-22, plus the exact-key list at 39;
   - preview vars: lines 147-150 and 249-252;
   - no secrets on previews: line 246;
   - preview copies of the CMS resources: lines 37-50.
4. **Migrations step:** safe (section below).
5. **`worker/src/preview-vars.d.ts`:**
   - Both properties are optional literals that match `wrangler.jsonc:60`, and the test at lines 27-32 fails when an undeclared var is added.
   - `worker/tsconfig.json` (`./**/*.ts`) includes the file, and as a global script it merges into `Env` and `Cloudflare.Env`.
   - The properties are optional, so production does not see them as present. `submit.ts:90,101` compares them to literals.
6. **`worker/vitest.config.ts`:**
   - Both projects are kept, and `preview` still includes only `environments.test.ts`.
   - `preview` spreads all of `previews.vars` into its bindings, and the database names come from `previews` and the top level.
   - `environments.test.ts` changed only in its header comment, so no assertion was removed.
7. **Docs** (`docs/setup.md`, `docs/operations.md`, `CLAUDE.md`, `SKILL.md`):
   - No instruction still names the old Worker, its secrets, its builds or `--env preview`.
   - The Workers Builds switch list now ends at step 4, and nothing refers to the deleted step 5. The "step 5" hits at `docs/setup.md:715-750` belong to another list.
   - `CLAUDE.md` changed in one line, and no `_shared/` wording is restated in a pipeline skill.
   - `items.ts` keeps the same ids (only the `workers-builds` text changed), so the drift test over item ids still holds.
8. **Readers of `env.preview` and `previewWorkerName`:** searched all tracked files outside `specs/` and `.specify/` for `env.preview`, `env?.preview`, `env: "preview"`, `environment: "preview"`, `--env preview`, `previewWorkerName` and `PreviewEnv`.
   - Only the P1 absence guards, the comment above one of them and the Vitest project name match.
   - `isPreviewEnvironment` and `DeployPreviewEnv` are unrelated names.
   - Every other `--env` hit is `--env ""` or `--env-file`.

## Migrations step (check 4)
- **Database id:** `wrangler.preview-migrations.jsonc:11` holds the preview database's id. It equals the `previews` `DB` id (`wrangler.jsonc:74`) and is not production's (`wrangler.jsonc:45`).
- **Test that ties them:** `config-files.test.ts:209-222` checks that:
  - the file has exactly the key `d1_databases`, with one entry;
  - the entry's name, id and `migrations_dir` equal the `previews` `DB` entry's;
  - its id, name and binding (`PREVIEW_DB`) are not among the top-level databases.
- **Command:** `preview.ts:50` runs `d1 migrations apply dcc-web-preview --remote --config wrangler.preview-migrations.jsonc`, naming the database by name. `deploy-preview.test.ts:59-67` ties the argument to the `previews` name and `--config`, and checks that no step has `--env`. The order (migrations, then `wrangler preview`) is unchanged and asserted at lines 24-27 and 42.
- **Cloudflare docs (fetched 2026-12-08):**
  - The Previews "Resources and isolation" page, section "D1 migrations", prescribes this file (only `d1_databases`, with `migrations_dir: "migrations"`) and the apply command with `--config`. Its example passes the binding; the name is equally valid.
  - The Wrangler D1 commands page says `<DATABASE>` is "the name or binding of the DB", and the global `--config` flag is "Path to Wrangler configuration file".
- **What the docs do not settle:**
  - They do not spell out that Wrangler resolves the database only from that file. The evidence that a missing `--config` fails closed is the plan's local probe.
  - From Wrangler's config resolution (not the docs): an explicit `--config` also bypasses the `.wrangler/deploy/config.json` redirect that the adapter's build writes.
- **`migrations_dir`:** set to `"migrations"`, resolved against the config file's directory (the repository root), so it is the same folder the top level uses (`wrangler.jsonc:46`). Wrangler's default is also `migrations`. No other field is needed: the plan's probe accepted a file with only `d1_databases`.
- **Tools that read config files:**
  - ESLint lints only JS and TS, and there is no Prettier config.
  - `lint:secrets` scans the file, which holds only a D1 id: not a secret, and already in `wrangler.jsonc`.
  - The Astro Cloudflare adapter watches the exact names `wrangler.json` and `wrangler.jsonc`.
  - `wrangler types` reads only the default config.
  - No test globs `wrangler*`.
- **`scripts/ci/changed-paths.ts`:** classifies the file as **full tier**. It is not in `SKIP_SAFE_FILES`, not under `.claude/`, `.specify/` or `specs/`, and not a docs or skill file.

## Coverage-mapping verdicts
| Removed assertion | Verdict |
|---|---|
| config-files "previews repeats env.preview" | True. It mirrored a deleted block. The guarantees on `previews` itself remain at lines 21-22, 39, 148, 173-176, 183, 193, 217 and 230. ALLOW_TURNSTILE_TESTING was only ever checked as equal to `env.preview` (L5). |
| config-files "gives env.preview no CMS binding" | True. The block is deleted and the no-env test (19) forbids it. |
| config-files `env.preview` lines in W7, W9, W11, IMAGES, AI, W8, "marks only" and secret-looking vars | True. Each test keeps its top-level and `previews` assertions. |
| config-files GI1 `config.env` loop and the assets env loop | True. Replaced by "has no env block". The `previews` assertions remain (148, 155). |
| config-files D1 test and distinct-ids test | True. Re-pointed to `previews`; the `database_name` count goes from 5 to 4. |
| config-files `env.preview` crons | True. `previews` cannot have `triggers` (22, 39). Production's empty cron list stays asserted (226). |
| config-files send_email loop | True. Still covers `config` and `previews`. |
| config-files "keeps the preview Worker off the Custom Domain (#156)" | True. With no env there is nothing to inherit routes. `previews` cannot have `routes` (21, 39), and the production routes test (275-279) stays. |
| config-files W04 `"--env", "preview"` | True. Replaced by the `--config` assertion (206) and the migrations-config test. |
| drift.test preview `secrets.required` | True. That secret list belonged to the deleted Worker. Preview secrets live in the Previews Base config, checked by the contact-bindings and emdash-secrets items. |
| docs-structure "…disconnected", content-management `dcc-web-preview` and `#216` | True. The Worker and its builds no longer exist. |
| docs-structure contact-bindings `not --env preview` | True. Moved to a stronger whole-file check (155-157). |
| skill-behaviour `toContain("dcc-web-preview")` | True. A whole-file `--env preview` absence check is added (118-120). |
| deploy-preview old step list and "names no database" | True. Replaced by the exact new step list and "never names the production database", read from config. |
| deploy-preview "builds are disconnected" | True. There is no Worker left to build. |
| deploy-preview and deploy-production override example | True. Changed to a neutral name; the refusal assertion is unchanged. |
| contact-bindings `not.toMatch(/--env preview\|dcc-web-preview/)` | True, but the plan's "exact command" wording is overstated (L6). |

## Measurement (the plan's recount commands, run as written)
| Pattern | Before (8ab98c72) | After (2b5b2954) |
|---|---|---|
| P1 `env.preview` and related | 50 | 6 |
| P2 `dcc-web-preview` | 47 | 24 |

The 6 P1 lines are all legitimate: 4 absence guards, the comment above the no-env test, and the Vitest project name. All 24 P2 lines name the D1 database or its fixtures; none names the old Worker. The old Worker is still described in words in two places, H1 and H2.

## Follow-ups for the PR body
- Fix H1 and H2 (`scripts/setup-check/secrets.ts:79, :103`) before merge. L1 and L3 are optional.
- Don's step after merge: delete the `dcc-web-preview` **Worker**; keep the `dcc-web-preview` **D1 database**.
- [PREVIEW-CHECK] This PR's Workers Build log shows `d1 migrations apply dcc-web-preview --remote --config wrangler.preview-migrations.jsonc` succeeding before `wrangler preview`.
- [PREVIEW-CHECK] After the deletion, `pnpm setup:check` reports `contact-bindings` and `workers-builds` complete.
- If a future Wrangler builds types from `previews`, delete `worker/src/preview-vars.d.ts`.
- Optional: pin the whole `previews.vars` object in a test (L5) and make the declaration check exact (L4).

## Round 2 (fresh eyes)

Reviewed commit 811378c6 and `git diff origin/main...HEAD` after `git fetch origin`. Read-only, using git, grep and file reads only. No test, build or Wrangler command was run.

**Findings: CRITICAL 0, HIGH 0, LOW 0 new.** L2, L4, L5, L6 and L8 from round 1 stay open (all optional).

**Round 1 fixes in 811378c6 (3 files, 4 lines, nothing else changed):**
- **H1 closed.** `scripts/setup-check/secrets.ts:79`: the "(the old preview Worker serves no admin)" parenthesis is gone.
- **H2 closed.** `secrets.ts:103` now says "a build variable in dcc-web's production and previews Workers Builds settings". This matches `docs/setup.md:559-560` and `:589`. `wrangler.jsonc` has no top-level var of that name, which is right for a build variable.
- **L1 closed.** `docs/writing.md:246` now reads "A preview has its own copy…".
- **L3 closed.** `config-files.test.ts:225` is retitled "declares an empty top-level cron list…", and its assertion is unchanged.
- **L7 closed.** The comment at `config-files.test.ts:17` is now "No `env` block: previews are configured in `previews`."
- No assertion changed in `config-files.test.ts`: only the test title and the comment.

**Independent hunt.** Searched all tracked files outside `specs/` and `.specify/` for:
- "preview Worker", "old/both/two/each/per/second Worker", "preview environment", "the preview env";
- `wrangler deploy --env`, `dcc-web-preview.<host>`;
- "disconnect", "fallback" near "preview", "two Workers Builds", "#216", "Worker … kept/stays".

Every hit is accurate:
- `docs/operations.md:55` ("closer to production than a separate preview Worker was") is past tense.
- `docs/setup.md:625, :655` ("retired Worker secrets") mean the retired `CONTACT_READ_TOKEN` and `IP_HASH_SALT` secrets on `dcc-web`.
- "Two Workers Builds variables" (`astro.config.mjs:192`, `astro-config.test.ts:100`) means two variables, not two Workers.
- The "preview fallback" hits are the Turnstile test-key fallback.
- `deploy-production.test.ts:15` ("never selects the preview environment") is a live absence guard.
- `docs/setup.md` item 9 and `checks/workers-builds.ts` describe one Worker, `dcc-web`.
- No `dcc-web-preview.*` hostname remains.

**Recount** (the plan's commands, run as written):

| Pattern | Before | Round 1 | Round 2 |
|---|---|---|---|
| P1 | 50 | 6 | 5 |
| P2 | 47 | 24 | 24 |

- P1 is one lower because the L7 rewording removed `env.preview` from the comment.
- The 5 P1 lines are the 4 `--env preview` absence guards (`docs-structure.test.ts:155-156`, `skill-behaviour.test.ts:118-119`) and the Vitest project name (`worker/vitest.config.ts:69`).
- All 24 P2 lines name the D1 database: its config entries, the migrations step, its fixtures, or guards against it. None names the old Worker.

**Scope.** `git diff origin/main...HEAD --stat` lists 31 files. Every file is on the plan's scope list or is a round 1 fix (`docs/writing.md`, `scripts/setup-check/secrets.ts`), plus the chore's own `plan.md` and `report.md`.

**Verdict:** ready for the verify gate.
