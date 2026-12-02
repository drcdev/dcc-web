# Review report: cloudflare-adapter-prerendered (issue #217)

Reviewed on 2026-12-02 against `origin/main...HEAD` (commits 5b0c8af5 to 222f14ed). The review read the code, not the commit messages, and changed nothing in the repository. The review subagent could not write this file, so the orchestrator saved its text.

## Verdict

The branch does W1 to W7 as planned, with five reported departures, all acceptable. No check is weakened, no visual baseline or budget value changes, the Worker handler code and Worker tests are untouched, and the built HTML matches the before state apart from the two differences the plan allows. The findings are all LOW: wording, comments and small test gaps. None blocks the PR.

| Severity | Count |
|---|---|
| CRITICAL | 0 |
| HIGH | 0 |
| LOW | 8 |

## Constraints checked

- `git diff origin/main...HEAD --stat -- worker/src worker/test` is empty. The handler code and Worker tests are unchanged.
- All 13 files under `src/pages/` export `prerender = true`. `tests/unit/site/prerender.test.ts` passes, and it would fail on a new page file without the export, because it lists files from the directory.
- The probe page lives at `tests/fixtures/server/header-probe.astro`. Only `prepareFixtureSite` in `scripts/build-fixture-site.ts:230` copies it, into the fixture site and the build-test copies of the fixture site. The real build, its sitemap and the real-site snapshots cannot reach it (the real `dist/client` has the same 29 HTML pages as before).
- No `*.png` in the diff. No `.skip`, `.only`, timeout or threshold change. The only removed assertions are the two the plan maps (below). `verify` and `verify:quick` in `package.json` are unchanged; the only `package.json` change is the dependency.
- Secrets: no `.env`, `.dev.vars` or secret value in the diff. There is no `.dev.vars` in `dist/client` or `dist/server`.
- No `_shared` block is restated in a pipeline skill: the diff touches nothing under `.claude/`.

## Coverage mappings

- **`main === "worker/src/index.ts"` (Principle VIII)** became `main === "./src/worker.ts"`, plus the kept `run_worker_first` assertion and a new `not_found_handling === "404-page"` one (`tests/unit/site/config-files.test.ts:100-104`). The guarantee that `/api/*` reaches the router holds through two checks together: dispatch in `worker-entry.test.ts`, and `tests/e2e/contact.spec.ts`, whose journeys POST the real `/api/contact` on the built Worker and only pass if the router answers. True. See LOW-1 on the plan's "questions journeys" wording.
- **"No adapter and no server output" (Principle V)** became the adapter, `output` and `session` assertion, together with the `prerender.test.ts` invariant. True. The plan's "build lists no on-demand page" part is a manual acceptance check, not an automated test, and the plan words it that way.
- **E2E config tests:** the transform test still runs on the parsed `wrangler.jsonc` (same keys). New tests cover the paths and the "build first" message. True.

## Runtime code

- **`src/lib/worker-entry.ts`:** `pathname.startsWith("/api/")` sends to the router, and anything else goes to the site. On every path that can reach the Worker, behaviour is the same as the old entry (`worker/src/index.ts` alone, with `run_worker_first: ["/api/*"]`). Checked on the built Worker under `wrangler dev`, port 4399:
  - `/api`, `/API/contact` and `/nope/` get the HTML 404 page from the asset layer. The Worker is not invoked (wrangler log: "using `not_found_handling` behavior"), as before.
  - `/api/`, `/api/nope` and `/api/contact/` get the router's JSON 404.
  - `/%61pi/contact`, `/api%2Fcontact` and `/%61pi/nope` get a 307 from the asset layer to the decoded path, before any Worker code runs. The Worker entry does not take part, so behaviour does not change.
- **`src/lib/header-contract.ts`:** follows Cloudflare's `_headers` semantics.
  - A `:name` placeholder stops at `/` in a path and at `.` or `/` in a host.
  - `*` is a greedy splat.
  - Rules apply in file order, and a header set by two matching rules is joined with `, `.
  - Absolute patterns are matched on scheme, host and path. The `https://:worker.:subdomain.workers.dev/*` rule matches `br-x-dcc-web.drc-dev.workers.dev` and not `www.doncoleman.ca`.
  - The `! Header` detach syntax is not supported (LOW-6).
- **`src/middleware.ts`:** skips prerendered responses; otherwise it appends the CSP and sets every other header, with an immutable-headers fallback. Its rules come from `public/_headers?raw`, so there is one source.
- **Wrangler configs:**
  - The generated `dist/server/wrangler.json` has `main: entry.mjs`, assets `{ directory: ../client, ASSETS, 404-page, run_worker_first ["/api/*"] }`, `kv_namespaces: []`, no `images` and no `compatibility_flags`. It keeps `previews` (vars, ai, send_email, d1_databases) and sets `upload_source_maps: true`.
  - `previews` and `env.preview` in `wrangler.jsonc` are unchanged and still in step.
  - The plan's command reasoning holds against the installed Wrangler 4.169.1 source:
    - `deploy`, `dev`, `preview`, `versions upload|deploy` and `triggers deploy` set `useConfigRedirectIfAvailable`.
    - `d1 migrations apply` does not. So `--env preview` still reaches `dcc-web-preview` through `wrangler.jsonc`.
    - An explicit `--config` bypasses the redirect (`resolveWranglerConfigPath`). So the E2E server's `--config dist/server/wrangler.e2e.json` is safe.
- **CI:** the `e2e` job runs `pnpm run build` before `test:e2e:parallel` and `test:budget`. No job caches, uploads or downloads `dist`: the only artifact is Playwright output. `build-tests` builds its own sites. `scripts/visual-baselines-linux.sh` builds inside the container. Nothing starts the E2E server without a build.
- **`scripts/ci/changed-paths.ts`:** `src/worker.ts`, `src/middleware.ts`, `src/lib/*.ts` and `tests/fixtures/server/` match no skip-safe, docs or content-only rule, so they fall to the full tier. Correct.

## The five departures

1. **`vitest.config.ts` drops plugins whose name matches `/cloudflare/i`.** Acceptable, in scope (recorded as LOW-2).
   - The failure mode is loud: if the adapter renames a plugin, the unit tests fail as they did in W1. It hides nothing a test reads. The adapter is checked by `config-files.test.ts`, which imports `astro.config.mjs` directly, and by the real build. `?raw` and the content config are Vite or Astro core.
   - The review found no documented first-party switch that builds Astro's Vite config without the adapter (`getViteConfig`'s inline Astro config merges, and cannot unset `adapter`).
2. **`export const prerender = true;` in three throwaway build-test routes, and `indexing.test.ts` building under `.cache/build-env-*`.** Acceptable.
   - Under server output those routes would otherwise be on-demand and fail to bundle. That is a test-harness change, not a loosened assertion.
   - `.cache/` is gitignored and ESLint-ignored. See LOW-3 for a side effect of any adapter build with a custom `--outDir`.
3. **Generic `createWorkerEntry`, and `apiWorker as never` in `src/worker.ts:5`.** Acceptable.
   - The generic keeps the module loadable by both type checks, and `worker/src/index.ts` still type-checks itself with `satisfies ExportedHandler<Env>`.
   - `as never` erases the check that the router fits `Fetcher<Env, Ctx>` (LOW-4).
4. **`eslint-disable-next-line astro/no-prerender-export-outside-pages` on the probe.** Acceptable. The file sits outside `src/pages` by design and is copied into the fixture site's `src/pages`. The disable is scoped to one line and gives its reason.
5. **The roadmap says "Built 2026-12-02; preview check recorded in the pull request", not "Done".** Acceptable and more accurate: the preview and the production deploy are not yet proven. The roadmap says so explicitly ("Not yet proven when this was written").

## Findings

All LOW.

- **LOW-1. The plan's coverage mapping overstates the questions journeys** (plan.md W3, "existing e2e contact and questions journeys on the built Worker").
  - Every e2e questions journey stubs `/api/questions` with `page.route` (`tests/e2e/questions-stub.ts:26`, `questions.spec.ts:120`), so none reaches the built Worker.
  - The guarantee still holds: the contact journeys reach the real router, dispatch covers every `/api/*` path, and `worker/test/router.test.ts` covers `/api/questions` inside the router.
  - The only gap is wording. Scenario: a reader trusts the questions panel e2e to catch a broken `/api/questions` route on the built Worker, and it would not. Fix: say "contact journeys" in the PR body. Criterion 11's preview check exercises questions for real.
- **LOW-2. The plugin filter in `vitest.config.ts:30-43` is name-based.** Scenario: an unrelated future Vite plugin with "cloudflare" in its name is silently dropped from the unit runner. This is unlikely, and the comment documents it. No change needed now.
- **LOW-3. Any adapter build rewrites `<repo>/.wrangler/deploy/config.json`** (`@cloudflare/vite-plugin` resolves it from the Vite root, not from `outDir`).
  - `tests/build/indexing.test.ts:51-69` builds with `--outDir .cache/build-env-*` and then deletes that directory. After `pnpm run test:build` or `test:build:content`, the redirect points at a deleted path.
  - Scenario: a bare local `wrangler dev`, `wrangler deploy` or `wrangler preview` then fails with "the redirected configuration path ... does not exist" until the next `pnpm run build`.
  - It does not affect CI, Workers Builds (build, then deploy), the E2E server (explicit `--config`) or `verify` (which builds after the tests).
  - Optional follow-up: note it in `docs/testing.md`, or have `indexing.test.ts` restore or remove the redirect in `afterAll`.
- **LOW-4. `src/worker.ts:5` casts `apiWorker as never`.** Scenario: a later change gives the router a `fetch` with an incompatible third parameter, and no type check flags the entry. Fix, optional: cast to `Parameters<typeof createWorkerEntry>[0]["api"]` or type `api` from `handle`'s parameters, so the check stays.
- **LOW-5. `tests/e2e/header-contract.spec.ts:20-28` never asserts the static path's CSP.**
  - The plan says "the server value's comma-separated policies include the static value". The spec checks that they include the contract's value, and skips the static CSP entirely.
  - Scenario: `astro preview` stops sending the `/*` CSP on static fixture pages, and this spec still passes. The real site's `headers.spec.ts` still covers static headers on port 4321.
  - Fix: add `expect(staticResponse.headers()["content-security-policy"]).toBe(contract.get("content-security-policy"))`.
  - The other six `/*` headers are held equal on both paths. A duplicated `_headers` application on the server path would also fail the spec (for example `DENY, DENY`).
- **LOW-6. `parseHeaderRules` (`src/lib/header-contract.ts:8-22`) does not understand Cloudflare's `! Header` detach lines.** Scenario: someone adds `! X-Frame-Options` under a rule; the middleware would set a header named `! x-frame-options` (or throw) while the static path removes it. `public/_headers` has no such line today, and the old helper had the same limit.
- **LOW-7. `tests/unit/site/prerender.test.ts:8-10` checks `.astro|ts|js|md|mdx` only.** Scenario: an `.html` page added under `src/pages` is not checked. No such file exists, and Astro would prerender a plain `.html` page anyway, so the risk is small.
- **LOW-8. Stale wording.**
  - `src/pages/404.astro:9` says the build output is `dist/404.html`; it is now `dist/client/404.html`.
  - The plan bullet in `docs/emdash-roadmap.md`'s slice 4 section still says "`SESSION` KV in production and under `previews`". The "What slice 4 found" list directly below corrects it, so a reader can see both.
  - Fix: one comment edit, and optionally strike the roadmap phrase.

## Docs

- `docs/testing.md`'s new section is accurate against the code: servers, layout, the two-layer header contract, the pool `main`, the plugin filter and the in-repo build.
- The roadmap edits are accurate and do not claim the preview worked.
- A grep finds no remaining mention of `worker/src/index.ts` as the Worker entry, of a root `wrangler.e2e.json`, or of `./dist` as the assets directory in `docs/setup.md`, `docs/testing.md`, a README or code comments. The one leftover is the `dist/404.html` comment in LOW-8.

## Before and after measurement

| Measure | Before (plan, untouched tree) | After (this review) |
|---|---|---|
| Worker tests | 241 tests in 16 files | 241 passed in 16 files (`pnpm run test:worker`, `RUN_EXIT=0`) |
| `verify:quick` | green | green: lint, typecheck (0 errors), unit 3010 tests in 201 files, Worker 241 in 16, build (`RUN_EXIT=0`) |
| HTML pages | 29 | 29 in `dist/client` |
| `diff -rq .cache/slice-4-before dist/client` | n/a | only `.assetsignore` added (contents: `wrangler.json`, `.dev.vars`) and `contact/index.html` |
| Contact CSP meta, token by token | `script-src` lists `https://challenges.cloudflare.com` twice | one duplicate `https://challenges.cloudflare.com` removed; every hash and other token identical; the rest of the page byte-identical |
| `_headers` rules | `/*`, `/_astro/*`, `/_astro/*.svg`, `/writing/*/question-source.json`, workers.dev host rule | unchanged file; parsed the same way (`header-contract.test.ts`) |
| `tests/e2e/header-contract.spec.ts` (sections, run once here) | n/a | 1 passed |

## Follow-ups for the PR body

- Criterion 2 list: `dist/client` differs from the static build only by the new `.assetsignore` and one duplicated `https://challenges.cloudflare.com` token dropped from `/contact/`'s CSP meta `script-src`.
- `upload_source_maps: true` comes from the generated config. Deploys now upload Worker source maps to Cloudflare; visitors are not served them.
- Unknown `/api/*` paths still get the router's JSON 404 (W3 judgment call). `/api` and `/API/*` get the HTML 404 page without running the Worker, as before.
- `/api/questions` on the built Worker is not exercised by any e2e test (the journeys stub it). Criterion 11's questions panel check on the preview covers it.
- Optional small fixes: LOW-4 (narrow the `as never` cast), LOW-5 (assert the static CSP in the header-contract spec), LOW-8 (the `dist/404.html` comment), LOW-3 (stale `.wrangler/deploy/config.json` after `test:build`).
- Not covered by this review: the Linux visual baselines (CI), the budget project, and the fixture site's `astro preview` (now workerd) inside the Linux baseline container. The orchestrator's full gate covers them.
- Carried from the plan: routing the first server-rendered page (`run_worker_first` or dropping `not_found_handling`); slice 3 (#216) after criterion 11 is ticked; deleting `spike/emdash-214` after merge, by Don's call.

## Closed after the review

The orchestrator closed two of the LOW findings in the same commit as this report:

- LOW-5: `tests/e2e/header-contract.spec.ts` now also asserts the static path's CSP equals the contract's.
- LOW-8: the comment in `src/pages/404.astro` names `dist/client/404.html`.

## Fix round after the gate

The full gate failed two `budget` tests on the fixture site: `/writing/all/` (345,993 bytes) and
`/writing/text-only/` (347,615) against the 153,600-byte total-transfer limit.

- **Cause.** Under the adapter, `astro preview` serves the build through workerd with no
  compression: every response came back without `Content-Encoding`. Measured per resource on
  `/writing/all/`: the fixture stylesheet `pages.BpEjL6FW.css` transferred 262,020 bytes, the
  document 51,138, `sections.DPz5UIQ-.css` 6,713 (total 349,619). The same build of `origin/main`
  on Astro's static preview sent them gzipped: 37,459, 8,605 and 1,575 (total 74,239). The files
  are identical (same hashes and sizes); fonts and images were never compressed in either.
- **Real site unchanged.** Only the Playwright fixture server changed. The real site's test server
  (`wrangler dev` on `dist/server/wrangler.e2e.json`) already gzips, which is why its budget tests
  passed, and nothing in the build, `wrangler.jsonc` or the deployed Worker changed in this round.
- **Fix.** `playwright.config.ts` serves the fixture site with
  `wrangler dev --config .cache/fixture-site/dist/server/wrangler.json --ip 127.0.0.1 --port 4322`.
  That generated config has no `not_found_handling`, so `/header-probe/` still reaches the Worker.
  The measured totals are 77,465 and 90,697 bytes. Unit tests in `config-files.test.ts` and
  `config-mdx.test.ts` pin the command (red first, then green).
- **Tests run.** The two budget tests red (345,993 and 347,615), then the whole `budget` project
  71 passed; `sections` 206 passed (with `header-contract.spec.ts`); `blog-fixture.a11y.spec.ts`
  and `career-timeline.a11y.spec.ts` 90 passed; the fixture-site visual shots 64 passed with no
  baseline change; `fonts.spec.ts` 23 passed; `verify:quick` green.
- **Open.** The fixture build's stylesheet is 261 KB where the real site's is 89 KB, on `main` as
  well: Tailwind's source scan reaches `node_modules` through the fixture site's symlink. It does
  not affect production and the budget passes compressed, but it is a separate follow-up.
