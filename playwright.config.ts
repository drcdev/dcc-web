import { defineConfig, devices } from "@playwright/test";

// E2E always runs against the production build served by Cloudflare's own
// local runtime (`wrangler dev`), never `astro dev`/`astro preview`, so
// `public/_headers` and the generated config's `not_found_handling` (dist/server/wrangler.json, from
// wrangler.jsonc) are applied
// the same way they are in production (specs/002-site-foundation/tasks.md,
// "Execution environment"; research R11).
// CI runs Playwright on two runners (.github/workflows/ci.yml, job e2e, matrix project): one runs
// `--project=e2e`, the other `--project=budget`. With E2E_SPLIT=1, budget waits for a11y only, because e2e runs
// on the other runner, so the budget runner does fixture-seed, then a11y, then budget alone at one worker.
// Without it (every local run), budget waits for e2e and a11y as before.
const split = process.env.E2E_SPLIT === "1";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  // CI runs 4 workers; locally Playwright's default applies. The `budget` project is the
  // exception: it measures timing, so it sets `workers: 1` and depends on `e2e` and `a11y`,
  // which makes it start only after every other test has finished, on the same server, with
  // nothing running beside it (https://playwright.dev/docs/api/class-testproject). In CI it runs on its own
  // runner after a11y only (see E2E_SPLIT above).
  workers: process.env.CI ? 4 : undefined,
  reporter: "list",
  retries: 0,
  webServer: [
    // Fixture site (the `e2e`, `a11y` and `budget` projects all run on it): the repository's site, built by
    // scripts/build-fixture-site.ts and served by `wrangler dev` from the build's own generated
    // config (its `wrangler.jsonc`, FIXTURE_WRANGLER_CONFIG, declares production's Worker entry, the content stores and the
    // contact API's email binding and secret, with no `assets` rules, so no `not_found_handling` and every address reaches
    // the Worker), so every Playwright run has
    // it without any other script or workflow change.
    // Local D1 and R2 start empty on every run (`rm -rf .cache/fixture-state`) and the `fixture-seed`
    // project loads seed/fixtures.json through EmDash's setup route before any other project runs (#219).
    // This is the one web server (slice 11, FR-027). `ALLOW_TURNSTILE_TESTING` is set because contact.spec.ts submits the
    // form from the fixture contact page (slice 9, T029) to the real contact API (T060a): Cloudflare's always-pass test
    // keys are accepted only with it.
    // Not `astro preview`: under the adapter it sends every response uncompressed, which put the
    // budget project's fixture pages at four times what production sends (#217).
    {
      command:
        "rm -rf .cache/fixture-state && pnpm run build:fixtures && pnpm exec wrangler dev --config .cache/fixture-site/dist/server/wrangler.json --ip 127.0.0.1 --port 4321 --persist-to .cache/fixture-state --env-file tests/fixtures/worker/e2e.env --var ALLOW_TURNSTILE_TESTING:true",
      // Polls `/writing/`, which answers 200 before the seed is applied; `/` is a page EmDash serves and answers 404
      // until then (slice 9, FR-024), which Playwright does not take as ready.
      url: "http://localhost:4321/writing/",
      reuseExistingServer: !process.env.CI,
      timeout: 300 * 1000,
      env: { WRANGLER_SEND_METRICS: "false" },
    },
  ],
  use: {
    baseURL: "http://localhost:4321",
  },
  // A missing snapshot is a failure, never a silent pass.
  updateSnapshots: "none",
  projects: [
    // Loads the fixture seed into the fixture server's empty database. Every other project depends
    // on it, so any project selected on its own still has a seeded server:
    // https://playwright.dev/docs/test-global-setup-teardown#option-1-project-dependencies
    {
      name: "fixture-seed",
      testMatch: /fixture-seed\.setup\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "a11y",
      dependencies: ["fixture-seed"],
      testMatch: /a11y\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "budget",
      workers: 1,
      dependencies: split ? ["fixture-seed", "a11y"] : ["fixture-seed", "e2e", "a11y"],
      testMatch: /budget\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "e2e",
      dependencies: ["fixture-seed"],
      testIgnore: [
        /a11y\.spec\.ts$/,
        /budget\.spec\.ts$/,
      ],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
