# Chore plan: dependabot-alerts-dec

Branch: `chore/dependabot-alerts-dec`, from `origin/main` at a964e164 (after #304 merged).
No issue: an ad-hoc dependency chore. The PR body lists the alerts it closes.

## Goal

Clear the 13 open Dependabot alerts on the repository (Principle VII: an open alert is fixed in a
reviewed pull request). Every alert is a transitive package in `pnpm-lock.yaml`: cross-spawn
(1 critical, 2 high), ws (1 high), css-what (3 medium), glob (2 medium), minimatch (2 medium,
1 low) and postcss-selector-parser (1 medium). `pnpm audit` also reports one advisory that
Dependabot has not raised, semver GHSA-rfgr-cjwv-66j6 (moderate), which a lockfile refresh within
existing ranges clears, so it is fixed here too and the audit ends clean. Each package is moved
the lightest way that works: a lockfile refresh within the ranges its parents already declare,
then a bump of a direct dependency that ships the fix, then a pnpm override scoped to the one
parent, with a comment saying when to remove it. Nothing a reader sees changes.

## Acceptance

Mechanical criteria (the review phase checks each one):

1. **Audit is clean.** `corepack pnpm audit` exits 0 and reports no vulnerabilities (before:
   exit 1, 14 vulnerabilities: 1 low, 9 moderate, 3 high, 1 critical).
2. **No vulnerable version is locked.** This command prints nothing and exits 1 (before: 18
   lines, the 9 package entries below, each in `packages:` and `snapshots:`):

   ```sh
   grep -nE "^  (cross-spawn@7\.0\.|ws@8\.(1?[0-9]|2[0-2])\.|css-what@([2-7]\.|8\.0\.)|glob@(13\.|14\.0\.[0-5]:)|minimatch@(10\.|11\.0\.[0-9]:)|postcss-selector-parser@6\.(0\.|1\.[0-4]:)|semver@7\.([0-7]\.|8\.[0-5]:))" pnpm-lock.yaml
   ```

3. **Frozen install works.** `corepack pnpm install --frozen-lockfile` succeeds locally (pnpm
   re-checks the release age of every lockfile entry), and so does CI's install step.
4. **No release-age exclusion.** `pnpm-workspace.yaml` has no `minimumReleaseAgeExclude` and no
   `minimumReleaseAge` key. `packages` and `allowBuilds` are byte-identical; the two `@emnapi`
   overrides stay.
5. **Overrides are scoped and explained.** `pnpm-workspace.yaml` `overrides` gains exactly
   `svgo>css-what`, `css-select>css-what`, `html-validate>glob` and
   `@tailwindcss/typography>postcss-selector-parser`, each under a comment that names the
   advisory and the release that lets it go. No unscoped override of a vulnerable package.
6. **Scope of the diff.** `git diff --name-only origin/main` lists only `package.json`,
   `worker/package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` and
   `.specify/chores/dependabot-alerts-dec/**`. In `package.json` only `wrangler` changes; in
   `worker/package.json` only `@cloudflare/vitest-plugin` changes.
7. **Nothing a reader sees changes.** No file under `src/`, `public/`, `worker/src/` or `tests/`
   changes. W3's built-CSS comparison is identical, or every difference is explained in its
   summary.
8. **Gate.** `pnpm run verify:quick` green after each item; the full tier (lockfile and
   `package.json` changes are not skip-safe) green before the PR. The orchestrator asks Don
   before running the full local gate.
9. **After merge** (not checkable in the PR): `gh api "repos/{owner}/{repo}/dependabot/alerts?state=open"`
   returns none of #27, #39 to #50. Alerts close only once the fix is on `main`.

**Before measurement** (at a964e164, Node 24.23.0, pnpm 11.15.1 through corepack, 2026-12-17,
from `gh api .../dependabot/alerts?state=open`, `corepack pnpm audit`, `pnpm why -r` and
`pnpm view`):

| Alert(s) | Package, vulnerable, first patched | Locked | Reached through (declared range) |
|---|---|---|---|
| #39 critical, #41 high, #42 high | cross-spawn `<7.1.1` → 7.1.1 (runtime) | 7.0.6 | `eslint@10.15.0` (`^7.0.6`), `@modelcontextprotocol/sdk@1.32.2` (`^7.0.5`) via `emdash@1.7.0` |
| #40 high | ws `>=8.0.0 <8.23.0` → 8.23.0 (runtime) | 8.21.0, 8.22.0 | 8.21.0 pinned exactly by `miniflare@5.20261117.0-beta` (via `@cloudflare/vitest-plugin@1.8.4` and its `wrangler@4.164.0`, worker), `5.20261123.1-beta` (via `@cloudflare/vite-plugin@1.70.2`) and `5.20261127.1-beta` (via root `wrangler@4.169.1`); 8.22.0 pinned exactly by `@cloudflare/vite-plugin@1.70.2`, and ranged by `@libsql/isomorphic-ws@0.1.5` (`^8.13.0`) and `emdash@1.7.0` (`^8.21.3`) |
| #48, #49, #50 medium | css-what `<8.1.0` → 8.1.0 (runtime) | 7.0.0 | `astro@7.4.12` → `svgo@4.1.0` (`css-what ^7.0.0`, `css-select ^6.0.0`) → `css-select@6.0.0` (`css-what ^7.0.0`) |
| #45, #47 medium | glob `<=14.0.5` → 14.0.6 (development) | 13.0.7 | `html-validate@10.17.1` (`^13.0.0`) |
| #44, #46 medium, #43 low | minimatch → 11.0.10 covers all three (development) | 10.2.6, 11.0.9 | 10.2.6 via `glob@13.0.7` (`^10.2.2`); 11.0.9 via `eslint@10.15.0` (`^11.0.5`), `@eslint/config-array@0.23.6` (`^11.0.5`), `@typescript-eslint/typescript-estree@8.73.0` (`^11.0.1`) |
| #27 medium | postcss-selector-parser `<6.1.5` → 6.1.5 (development) | 6.0.10 | `@tailwindcss/typography@0.5.20` pins `6.0.10` exactly (7.2.1 via `eslint-plugin-astro` is not affected) |
| none (audit only) | semver `>=7.0.0 <7.8.6` → 7.8.6, GHSA-rfgr-cjwv-66j6 | 7.8.5 | `sharp@0.35.5` (`^7.8.5`), typescript-estree (`^7.7.3`), astro-eslint-parser (`^7.8.4`), html-validate (`^7.0.0`), volar (`^7.6.2`, `^7.3.8`) |

Registry facts that settle the route (publish times UTC; "now" at planning was about
2026-12-18T00:30Z, so the 1-day window excludes anything after about 2026-12-17T00:30Z):

| Package | Releases that matter |
|---|---|
| cross-spawn | 7.1.0, 7.1.1, 7.1.2 (2026-11-28/29); 8.0.0 is a major nobody asks for. Both parents' ranges admit 7.1.2. |
| ws | 8.23.0 (11-12) … 8.23.3 (12-16T10:50). miniflare pins `ws 8.23.1` from `5.20261201.0-beta` on; `wrangler` 4.171.0+ and `@cloudflare/vitest-plugin` 1.11.0+ carry such a miniflare; `@cloudflare/vite-plugin` 1.72.1+ pins `ws 8.23.1` and is inside `@astrojs/cloudflare@14.4.9`'s `^1.70.2` (it needs peer `wrangler ^4.171.0`). Newest outside the window: `wrangler@4.175.0` and `@cloudflare/vitest-plugin@1.12.1` (both 12-16T18:3x, both on `miniflare@5.20261210.1`), `@cloudflare/vite-plugin@1.72.2` (12-11); 1.72.3, `wrangler@4.176.0`, `vitest-plugin@1.13.0` are under a day old. |
| css-what | 8.1.0 (12-02) is the only fix. `svgo@4.1.0` is the latest svgo and still asks for `^7.0.0`; `css-select@7.0.0` takes css-what `^8` but svgo asks for css-select `^6`; `astro@7.5.2` (latest) still asks for `svgo ^4.1.0`. No parent release carries the fix. css-what 8 is ESM-only and needs Node >= 20.19; its exports (`parse`, `stringify`, `isTraversal`, the type enums) and `types.d.ts` match 7.0.0 apart from doc comments. css-select 6 imports only `parse` and `SelectorType`. |
| glob | 14.0.6 … 14.0.9 (12-08). `html-validate@10.17.1` is the last 10.x; `html-validate@11.29.0` drops glob, but it is a major of a test tool. glob 14 removes the `debug` option and adds `normalize`; html-validate calls `globSync(pattern, { cwd })` in its CLI only, and the repo uses only `HtmlValidate` with `StaticConfigLoader` (`tests/helpers/html-validity.ts`). |
| minimatch | 11.0.10 (11-30) … 11.0.13 (12-12) are outside the window; 11.0.14 to 11.0.17 (12-17/18) are not. glob 14.0.9 asks for `^11.0.8`, so moving glob to 14 removes 10.2.6, and the 11.x parents' ranges already admit 11.0.13. |
| postcss-selector-parser | 6.1.5 (10-19), 6.1.6 (11-08) on the `legacy-v6` line. `@tailwindcss/typography@0.5.20` is the latest and pins 6.0.10. |
| semver | 7.8.6 (11-02); every parent's range admits it. |

## Scope

**In:**

- `pnpm-lock.yaml`: refreshed within existing ranges for cross-spawn, semver, minimatch 11.x and
  the ranged ws parents (W1); moved by the Cloudflare tooling bump for the pinned ws (W2); moved
  by the four overrides (W3).
- `package.json`: `wrangler` 4.169.1 → newest release outside the release-age window whose
  miniflare pins ws >= 8.23.0 (4.175.0 at planning) (W2).
- `worker/package.json`: `@cloudflare/vitest-plugin` 1.8.4 → newest such release (1.12.1 at
  planning) (W2).
- `pnpm-workspace.yaml`: four scoped overrides with comments (W3).
- This plan, and the review report later.

**Out:**

- `pnpm audit --fix` or `--fix=update`: it added a bogus release-age exclusion in the last run
  (issue #92). Every change is made by hand.
- Any `minimumReleaseAgeExclude` entry. If a version is under a day old, the item takes the
  newest older release that carries the fix, or waits.
- Major bumps of direct dependencies: `html-validate` 11, `@astrojs/cloudflare` 15 with
  `@cloudflare/vite-plugin` 2, `cross-spawn` 8. Astro, EmDash and `@emdash-cms/cloudflare` stay
  as they are (none of their releases carries a fix that a refresh does not already reach).
- A CI audit job (Don ruled it out in #92), and `minimumReleaseAgeExcludePrune` (needs a pnpm
  bump).

**Follow-ups for the PR body:**

- Remove `svgo>css-what` and `css-select>css-what` when an svgo release depends on css-what
  >= 8.1.0 (or on css-select 7), and Astro takes it.
- Remove `html-validate>glob` when `html-validate` moves to 11.x, which has no glob dependency
  (a major of the HTML-validity test helper; its rule changes need their own look).
- Remove `@tailwindcss/typography>postcss-selector-parser` when a typography release moves off
  the exact `6.0.10` pin.
- The windows-only cross-spawn alerts and the development-only alerts had no reach on this
  site's Linux CI or Cloudflare runtime; they are fixed anyway because Principle VII has no
  exception for reach.

## Principles touched

- **I. Tests and the release gate.** No behaviour changes, so no new test: the existing suites
  that load each moved package are the check (named per item), and the audit and the grep
  above are seen failing before and passing after. The full gate runs before the PR.
- **II. Human review.** The PR from `drc-agents` waits for Don's approval with auto-merge armed.
- **III. First-party before custom.** pnpm's own `update`, `overrides` (with `parent>child`
  selectors) and `audit`; no custom script, no third-party resolver.
- **VII. Access and security.** Every open Dependabot alert is fixed in this reviewed PR.
- **VIII. Cost ceiling.** No new service or recurring cost ($0).

## Work items

Each item touches the lockfile, so the items run in order, each from the previous item's
commit. Every pnpm call follows `CLAUDE.md` Local toolchain (`corepack pnpm`, nvm node from
`.nvmrc`), and every suite runs under `scripts/run-guarded.sh`. After each item, record the
item's lines of the acceptance grep and `corepack pnpm audit` severity counts in the summary.

### W1: Refresh cross-spawn, semver, minimatch 11 and ranged ws within existing ranges

- [x] Run `corepack pnpm update cross-spawn semver minimatch ws --recursive --depth Infinity`
  (or the pnpm 11 equivalent that updates a transitive package in place without touching
  `package.json`). Confirm `git diff --name-only` is `pnpm-lock.yaml` only, and that no other
  package moved beyond what the four names pull in (`git diff --stat`, and read the lockfile
  diff's `packages:` keys). If unrelated packages move, back out and narrow the command.
- Expected result: cross-spawn 7.0.6 → 7.1.2 (single entry); semver 7.8.5 → 7.8.6; minimatch
  11.0.9 → 11.0.13 or later outside the window (10.2.6 stays until W3, because glob 13 asks for
  `^10.2.2`); ws 8.22.0 for `@libsql/isomorphic-ws` and `emdash` → 8.23.x. The exact pins in
  miniflare and `@cloudflare/vite-plugin@1.70.2` keep 8.21.0 and 8.22.0 until W2.
- Files: `pnpm-lock.yaml`.
- Test: existing. `corepack pnpm run lint` (eslint loads cross-spawn and minimatch), then
  `pnpm run verify:quick` under the guard (type check through `astro check`, unit and worker
  tests, the real `astro build`, which loads sharp and semver).

### W2: Move the Cloudflare tooling to releases whose miniflare pins ws 8.23

- [ ] In `package.json`, set `wrangler` to the newest release outside the 1-day window (4.175.0
  at planning; any >= 4.171.0 carries miniflare with `ws 8.23.1`). In `worker/package.json`, set
  `@cloudflare/vitest-plugin` likewise (1.12.1 at planning; any >= 1.11.0). Prefer a pair that
  shares one miniflare (4.175.0 and 1.12.1 both use `5.20261210.1`). Keep exact pins, matching
  the file's style. Then `corepack pnpm update @cloudflare/vite-plugin --recursive --depth Infinity`
  so `@astrojs/cloudflare@14.4.9`'s `^1.70.2` resolves to 1.72.2 or later (pinned `ws 8.23.1`,
  peer `wrangler ^4.171.0`). If install refuses a version for release age, step down one release;
  never add an exclusion. Afterwards `pnpm why -r ws miniflare wrangler` must show no ws below
  8.23.0, `wrangler@4.164.0` gone (vitest-plugin 1.11+ has no wrangler dependency), and no peer
  warning for `@cloudflare/vite-plugin` or `@emdash-cms/cloudflare`.
- Read the `wrangler` and `@cloudflare/vitest-plugin` changelogs between the old and new
  versions for breaking changes to `wrangler.jsonc` handling, `wrangler types`, or the
  vitest-plugin config the worker uses; note anything relevant in the summary.
- Files: `package.json`, `worker/package.json`, `pnpm-lock.yaml`.
- Test: existing. The worker suite (`@cloudflare/vitest-plugin` runs it inside miniflare) under
  the guard, `corepack pnpm exec wrangler --version`, `wrangler types` through the repo's own
  script if there is one with no diff in generated types (or the difference explained), then
  `pnpm run verify:quick` under the guard (the real `astro build` runs through
  `@astrojs/cloudflare` and `@cloudflare/vite-plugin`). The Playwright projects that run against
  `wrangler dev` or the preview build run in the full gate, not here.

### W3: Scoped overrides for css-what, glob and postcss-selector-parser

- [ ] Before editing, build once (`pnpm run verify:quick` covers it) and record a SHA-256 of
  every `.css` and `.svg` file in the build output, sorted by path, in a scratch file outside the
  repository.
- [ ] Add to `overrides` in `pnpm-workspace.yaml`, each with a one-line comment naming the
  alerts and the removal condition (wording from the follow-ups above):
  - `svgo>css-what: ^8.1.0` and `css-select>css-what: ^8.1.0` (#48–#50; svgo 4.1.0 and
    css-select 6.0.0 ask for `^7.0.0`; no release carries the fix).
  - `html-validate>glob: ^14.0.6` (#45, #47; with glob 14 asking for minimatch `^11.0.8`, this
    also clears minimatch 10.2.6, #44 and #46).
  - `'@tailwindcss/typography>postcss-selector-parser': ^6.1.5` (#27; typography pins 6.0.10).
  Run `corepack pnpm install`, then `corepack pnpm dedupe --check` (and `dedupe` if it reports
  changes limited to these packages). Confirm css-select stays 6.0.0, the lockfile has one
  minimatch 11.x entry (or explain a second), and `postcss-selector-parser@7.2.1` under
  `eslint-plugin-astro` is untouched.
- **Parent compatibility checks** (major jumps css-what 7→8 and glob 13→14 under an override):
  - css-what: confirm from the installed packages that css-select 6 and svgo import only names
    css-what 8 still exports (`parse`, `SelectorType`, and anything else they import), then run
    svgo's `optimize` on a small SVG with a `<style>` block and a class selector using
    `preset-default` (its `inlineStyles` and `minifyStyles` plugins go through css-select and
    css-what), from a script file written with Write, not an inline `node -e` string. The output
    must be valid SVG with the style inlined, and must equal the output from before the override.
  - glob: run `corepack pnpm exec html-validate` on one built HTML file through a glob pattern
    (exercises its CLI `globSync`), and the HTML-validity Playwright project
    (`tests/e2e/html-validity.spec.ts`) under the guard, which drives `HtmlValidate` through
    `tests/helpers/html-validity.ts`.
  - postcss-selector-parser: same major; the build-CSS comparison covers it.
- [ ] Build again and compare the CSS and SVG hashes with the scratch file. Identical is the
  expectation; any difference is diffed and explained in the summary, and the item is not done
  if a `.prose` rule or an SVG changed in a way a reader would see.
- Files: `pnpm-workspace.yaml`, `pnpm-lock.yaml`.
- Test: existing, plus the three compatibility checks above (scratch, not committed). Then the
  acceptance grep prints nothing, `corepack pnpm audit` exits 0,
  `corepack pnpm install --frozen-lockfile` succeeds, and `pnpm run verify:quick` is green under
  the guard.

## Risks

- **Release age moves under the plan.** Several fixed versions are one to three days old. The
  versions named here are those outside the window at planning; by implementation newer ones
  may qualify, and pnpm picks them. Any version that satisfies the acceptance grep is fine.
- **Cloudflare tooling bump (W2).** `wrangler` 4.169 → 4.175 also moves workerd and miniflare,
  which run the worker tests, `wrangler dev` for the e2e server and the Workers Builds deploys.
  The full gate (CI's preview crawl included) is the check. If it fails for reasons unrelated
  to ws, the fallback is to leave the direct dependencies as they were and add scoped overrides
  `miniflare>ws: ^8.23.1` and `'@cloudflare/vite-plugin>ws': ^8.23.1` (a minor move within
  ws 8); the item says so in its summary rather than chase the failure.
- **css-what 8 is ESM-only.** Anything that `require()`s css-select's CommonJS build would load
  css-what 8 through Node's `require(esm)`, which Node 24 supports. The svgo smoke check and the
  build exercise the path actually used.
- **Override drift.** Overrides outlive their reason if nobody removes them; each carries its
  removal condition, and the follow-ups go in the PR body.
- **Alerts close only after merge.** Dependabot re-scans `main`; until then the alerts stay
  open even though the branch is clean.
