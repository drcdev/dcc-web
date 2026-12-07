import { defineConfig, devices } from "@playwright/test";

// Specs that run on the fixture site (port 4322, the `sections` project) and never in `e2e`.
const FIXTURE_SITE_SPECS = [
  /sections\.spec\.ts$/,
  /blog-pagination\.spec\.ts$/,
  /blog-cards-seeded\.spec\.ts$/,
  /projects-seeded\.spec\.ts$/,
  /projects-filter-seeded\.spec\.ts$/,
  /projects-preview-seeded\.spec\.ts$/,
  /projects-no-js\.spec\.ts$/,
  /projects-motion\.spec\.ts$/,
  /projects-forced-colors\.spec\.ts$/,
  /projects-reflow\.spec\.ts$/,
  /questions\.spec\.ts$/,
  /home\.spec\.ts$/,
  /career-timeline\.spec\.ts$/,
  /header-contract\.spec\.ts$/,
  /built-in-blocks\.spec\.ts$/,
  /posts-seeded\.spec\.ts$/,
  /posts-preview-seeded\.spec\.ts$/,
  /home-about-seeded\.spec\.ts$/,
  /self-assessment\.spec\.ts$/,
  /blog-forced-colors\.spec\.ts$/,
  /blog-seeded\.spec\.ts$/,
  /seo-seeded\.spec\.ts$/,
  /pages-seeded\.spec\.ts$/,
  /pages-preview-seeded\.spec\.ts$/,
  /chrome-seeded\.spec\.ts$/,
  // Slice 9 (T057, T056): the 4321 server serves no page (FR-024), so every spec that opens a page runs here.
  /headers\.spec\.ts$/,
  /geometry\.spec\.ts$/,
  /content-card\.spec\.ts$/,
  /theme\.spec\.ts$/,
  /fonts\.spec\.ts$/,
  /analytics\.spec\.ts$/,
  /site-links\.spec\.ts$/,
  /no-content-reads\.spec\.ts$/,
];

// E2E always runs against the production build served by Cloudflare's own
// local runtime (`wrangler dev`), never `astro dev`/`astro preview`, so
// `public/_headers` and the generated config's `not_found_handling` (dist/server/wrangler.json, from
// wrangler.jsonc) are applied
// the same way they are in production (specs/002-site-foundation/tasks.md,
// "Execution environment"; research R11).
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  // CI runs 4 workers (the verify-gate split runs these projects in their own job);
  // locally Playwright's default applies. The `budget` project is the exception: it
  // measures timing, so `pnpm run test:budget` passes `--workers=1`. The CLI flag
  // overrides this config value, which keeps budget runs free of contention.
  workers: process.env.CI ? 4 : undefined,
  reporter: "list",
  retries: 0,
  webServer: [
    {
      // Fresh local D1 state on every start, then the site plus the Worker (research R4).
      command:
        "rm -rf .cache/e2e-state && node scripts/e2e-wrangler-config.ts && pnpm exec wrangler d1 migrations apply DB --local --config dist/server/wrangler.e2e.json --persist-to .cache/e2e-state && pnpm exec wrangler dev --config dist/server/wrangler.e2e.json --ip 127.0.0.1 --port 4321 --persist-to .cache/e2e-state --env-file tests/fixtures/worker/e2e.env --var ALLOW_TURNSTILE_TESTING:true",
      // Polls a route the server answers with an empty database. `/` is a page EmDash serves, and this server holds
      // none (slice 9, FR-024), so it answers 404 and Playwright would wait out its timeout.
      url: "http://127.0.0.1:4321/writing/",
      reuseExistingServer: !process.env.CI,
      timeout: 120 * 1000,
      env: { WRANGLER_SEND_METRICS: "false" },
    },
    // Fixture site for the section-component tests (tests/e2e/sections.spec.ts):
    // the repository's site plus tests/fixtures/pages/sections.mdx, built by
    // scripts/build-fixture-site.ts and served by `wrangler dev` from the build's own generated
    // config (its `wrangler.jsonc`, FIXTURE_WRANGLER_CONFIG, declares production's Worker entry, the content stores and the
    // contact API's email binding and secret, with no `assets` rules, so no `not_found_handling` and every address reaches
    // the Worker), so every Playwright run has
    // it without any other script or workflow change.
    // Local D1 and R2 start empty on every run (`rm -rf .cache/fixture-state`) and the `fixture-seed`
    // project loads seed/fixtures.json through EmDash's setup route before any other project runs (#219).
    // `ALLOW_TURNSTILE_TESTING` is set as it is on the 4321 server, because contact.spec.ts submits the form from the
    // fixture contact page (slice 9, T029) to the real contact API (T060a): Cloudflare's always-pass test keys are
    // accepted only with it.
    // Not `astro preview`: under the adapter it sends every response uncompressed, which put the
    // budget project's fixture pages at four times what production sends (#217).
    {
      command:
        "rm -rf .cache/fixture-state && pnpm run build:fixtures && pnpm exec wrangler dev --config .cache/fixture-site/dist/server/wrangler.json --ip 127.0.0.1 --port 4322 --persist-to .cache/fixture-state --env-file tests/fixtures/worker/e2e.env --var ALLOW_TURNSTILE_TESTING:true",
      // Polls `/writing/`, which answers 200 before the seed is applied; `/` is a page EmDash serves and answers 404
      // until then (slice 9, FR-024), which Playwright does not take as ready.
      url: "http://localhost:4322/writing/",
      reuseExistingServer: !process.env.CI,
      timeout: 300 * 1000,
      env: { WRANGLER_SEND_METRICS: "false" },
    },
  ],
  use: {
    baseURL: "http://127.0.0.1:4321",
  },
  // A missing baseline is a failure, never a silent pass (FR-005b).
  updateSnapshots: "none",
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.001,
      animations: "disabled",
      caret: "hide",
    },
  },
  projects: [
    // Loads the fixture seed into the fixture server's empty database. Every other project depends
    // on it, so any project selected on its own still has a seeded server:
    // https://playwright.dev/docs/test-global-setup-teardown#option-1-project-dependencies
    {
      name: "fixture-seed",
      testMatch: /fixture-seed\.setup\.ts$/,
      use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:4322" },
    },
    {
      name: "a11y",
      dependencies: ["fixture-seed"],
      testMatch: /a11y\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "budget",
      dependencies: ["fixture-seed"],
      testMatch: /budget\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "visual",
      dependencies: ["fixture-seed"],
      testMatch: /visual\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "sections",
      dependencies: ["fixture-seed"],
      testMatch: FIXTURE_SITE_SPECS,
      use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:4322" },
    },
    {
      name: "e2e",
      dependencies: ["fixture-seed"],
      testIgnore: [
        /a11y\.spec\.ts$/,
        /budget\.spec\.ts$/,
        /visual\.spec\.ts$/,
        ...FIXTURE_SITE_SPECS,
      ],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
