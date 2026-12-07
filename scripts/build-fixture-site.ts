// Builds the fixture site used by the browser tests: this repository's site code with fixture
// content only (issue #69), so the specs that run on it own every item they assert on. Posts,
// project stories and pages are not files: they come from the fixture seed (seed/fixtures.json),
// which the setup call loads into the local EmDash database (slice 9, FR-024: no page file, real or
// fixture, is copied). Each fixture data file brings only the pictures it references, from
// tests/fixtures/<collection>/images/<entry>/ (scripts/fixture-images.ts), so the build meets no
// unused image. Written to .cache/fixture-site/dist/client and dist/server; served by `wrangler dev`
// from dist/server/wrangler.json, the adapter's default config (playwright.config.ts).
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "astro";
import { CONTACT_DESTINATION, CONTACT_SENDER } from "../worker/src/contact/email.ts";

/**
 * The page files the fixture site used to copy from tests/fixtures/pages/. Pages come from the seed now
 * (slice 9), so none is copied; the list stays because tests/unit/site/font-coverage.test.ts reads the same
 * files for glyph coverage, until Phase 11 deletes them.
 */
export const FIXTURE_PAGES = ["sections.mdx", "contact-form.mdx"] as const;

/** The projects filter threshold in the fixture site: any non-empty index shows the filter. */
export const FIXTURE_FILTER_THRESHOLD = 0;

/** Replaces the repository's filter threshold in the config text; throws unless it is found exactly once. */
export function lowerFilterThreshold(text: string): string {
  const pattern = /PROJECT_FILTER_THRESHOLD = 10;/g;
  if ((text.match(pattern) ?? []).length !== 1) {
    throw new Error("PROJECT_FILTER_THRESHOLD = 10; must appear exactly once in src/config/projects.ts");
  }
  return text.replace(pattern, `PROJECT_FILTER_THRESHOLD = ${FIXTURE_FILTER_THRESHOLD};`);
}

/**
 * Where a fixture site's Astro and Vite caches go: a folder beside the site root, one per site so
 * parallel builds never share one. A build scans its root for class names, and the caches (or a
 * node_modules link) inside it made a fixture build read EmDash's sources: about 10 GB and 30 s a
 * build, with admin classes in the site's stylesheet (specs/053-emdash-install research.md R16).
 */
export function fixtureCaches(siteRoot: string): { base: string; cacheDir: string; vite: { cacheDir: string } } {
  const base = `${siteRoot}-cache`;
  return { base, cacheDir: resolve(base, "astro"), vite: { cacheDir: resolve(base, "vite") } };
}

/**
 * The fixture root's Wrangler config: production's Worker entry, the two local stores EmDash needs, the
 * contact API's email binding and the Node built-ins its runtime needs in workerd (as the repository's own
 * config sets them), and nothing else, so the adapter's defaults (assets, sessions, images) stay as they
 * are. The ids are placeholders: local state lives in the folder `wrangler dev --persist-to` names.
 */
export const FIXTURE_WRANGLER_CONFIG = {
  // Production's entry (Don, 2026-12-06; specs/055 FR-024): `/api/*` goes to the API router in worker/src and
  // everything else to EmDash, so contact.spec.ts submits to the real contact API on this server. The Turnstile
  // test secret comes from tests/fixtures/worker/e2e.env and ALLOW_TURNSTILE_TESTING from the server command's
  // `--var`, as on the 4321 server. Nothing only the questions API needs (`DB`, `ai`) is declared: the entry
  // loads without it, and the seeded panel tests stub /api/questions.
  main: "./src/worker.ts",
  // The binding wrangler.jsonc declares, restricted to the one destination. `wrangler dev` writes a sent
  // message to a local file and sends nothing.
  send_email: [
    { name: "CONTACT_EMAIL", destination_address: CONTACT_DESTINATION, allowed_sender_addresses: [CONTACT_SENDER] },
  ],
  // `wrangler dev --env-file` binds a value from the file only when this list names it (the 4321 server gets the
  // Turnstile test secret the same way, from wrangler.jsonc's list). Only the contact API's secret is named.
  secrets: { required: ["TURNSTILE_SECRET_KEY"] },
  compatibility_flags: ["nodejs_compat"],
  d1_databases: [{ binding: "CONTENT_DB", database_name: "fixture-content", database_id: "fixture-content" }],
  r2_buckets: [{ binding: "MEDIA", bucket_name: "fixture-media" }],
  // The image endpoint of the on-request pages resizes with it (contracts/public-routes.md W5). The
  // fixture config has no `assets` rules, so every request reaches the Worker and `run_worker_first`
  // is not exercised here; tests/unit/site/config-files.test.ts checks it on the real config.
  images: { binding: "IMAGES" },
  // EmDash signs and verifies preview links with this (read from the Worker's env). A fixed test value,
  // so the signed-preview tests can mint a link the seeded server accepts. Not a secret.
  vars: { EMDASH_PREVIEW_SECRET: "fixture-preview-secret-not-a-secret" },
};

/** Lays out the fixture site's source tree in `siteRoot` (everything but the Astro build). */
export function prepareFixtureSite(siteRoot: string): void {
  const repoRoot = fileURLToPath(new URL("../", import.meta.url));

  rmSync(siteRoot, { recursive: true, force: true });
  mkdirSync(siteRoot, { recursive: true });

  // Finder metadata stays out of the copy. Passing a filter also keeps Node on its
  // JavaScript copy: the native directory copy it uses without one fails with
  // EACCES on a Docker Desktop bind mount, which is where
  // scripts/visual-baselines-linux.sh builds this site.
  const copyOptions = { recursive: true, filter: (source: string) => !source.endsWith(".DS_Store") };

  for (const entry of ["src", "public", "setup", "astro.config.mjs", "tsconfig.json", "package.json"]) {
    cpSync(resolve(repoRoot, entry), resolve(siteRoot, entry), copyOptions);
  }
  // Pages come from the seed (slice 9), so the site holds no page file: the repository's real pages, and the two
  // landing files, go with them.
  rmSync(resolve(siteRoot, "src/content/pages"), { recursive: true, force: true });
  // The fixture index keeps the filter, whatever the repository's threshold is.
  const thresholdFile = resolve(siteRoot, "src/config/projects.ts");
  writeFileSync(thresholdFile, lowerFilterThreshold(readFileSync(thresholdFile, "utf8")));
  // Project stories come from the seed (slice 10), so the site holds no project file. The real reading paths
  // name real projects, which a fixture site does not hold, so they go. The fixture Now file
  // and the fixture reading paths (naming the seeded posts and the seeded projects) take their place.
  const pathsDir = resolve(siteRoot, "src/content/reading-paths");
  rmSync(pathsDir, { recursive: true, force: true });
  mkdirSync(pathsDir, { recursive: true });
  const pathFixtures = resolve(repoRoot, "tests/fixtures/reading-paths");
  for (const name of readdirSync(pathFixtures).filter((file) => file.endsWith(".yaml"))) {
    cpSync(resolve(pathFixtures, name), resolve(pathsDir, name));
  }
  // The real career steps name real posts too; the valid fixture steps (naming seeded posts) replace them.
  const careerDir = resolve(siteRoot, "src/content/career");
  rmSync(careerDir, { recursive: true, force: true });
  mkdirSync(careerDir, { recursive: true });
  const careerFixtures = resolve(repoRoot, "tests/fixtures/career/valid");
  for (const name of readdirSync(careerFixtures).filter((file) => file.endsWith(".yaml"))) {
    cpSync(resolve(careerFixtures, name), resolve(careerDir, name));
  }
  const nowDir = resolve(siteRoot, "src/content/now");
  rmSync(nowDir, { recursive: true, force: true });
  mkdirSync(nowDir, { recursive: true });
  cpSync(resolve(repoRoot, "tests/fixtures/now/now.mdx"), resolve(nowDir, "now.mdx"));
  // No node_modules link: packages resolve by walking up to the repository's own, and a link in
  // the root made the build scan every dependency's sources (fixtureCaches).

  // The whole Worker package source: src/worker.ts (production's entry, FIXTURE_WRANGLER_CONFIG.main) imports
  // its API router, and the contact form and the question source builder import its limits.
  cpSync(resolve(repoRoot, "worker/src"), resolve(siteRoot, "worker/src"), copyOptions);

  // The header probe is the one server-rendered page, here only: no real route is server-rendered
  // in this slice and the real build must not change (tests/e2e/header-contract.spec.ts).
  cpSync(resolve(repoRoot, "tests/fixtures/server/header-probe.astro"), resolve(siteRoot, "src/pages/header-probe.astro"));

  // The fixture seed (seed/fixtures.json: the content model and fixture content, kept by hand) is bundled as .emdash/seed.json, the first place
  // EmDash looks for a project's seed, so the setup call applies it in this build and no other:
  // the production build bundles seed/seed.json, the model only.
  mkdirSync(resolve(siteRoot, ".emdash"), { recursive: true });
  cpSync(resolve(repoRoot, "seed/fixtures.json"), resolve(siteRoot, ".emdash/seed.json"));
  // The pictures the seed names are files this site serves itself under /fixture-media/.
  cpSync(resolve(repoRoot, "tests/fixtures/seed/media"), resolve(siteRoot, "public/fixture-media"), copyOptions);
  // The two local stores the setup call fills; the adapter generates the rest of the Worker's config.
  writeFileSync(resolve(siteRoot, "wrangler.jsonc"), `${JSON.stringify(FIXTURE_WRANGLER_CONFIG, null, 2)}\n`);
  // The page that signs a preview link for a seeded draft (a server-rendered endpoint, here only: it would
  // let anyone open a draft, so it must never reach the production or preview-deploy build; FR-015, T061).
  cpSync(resolve(repoRoot, "tests/fixtures/server/preview-link.ts"), resolve(siteRoot, "src/pages/preview-link.ts"));
  // The page that inserts the one media record the seeded unsized picture names (fixture only, like the one above; issue #244).
  cpSync(resolve(repoRoot, "tests/fixtures/server/media-record.ts"), resolve(siteRoot, "src/pages/media-record.ts"));
}

async function buildSite(): Promise<void> {
  const siteRoot = resolve(fileURLToPath(new URL("../", import.meta.url)), ".cache/fixture-site");
  prepareFixtureSite(siteRoot);
  const { cacheDir, vite } = fixtureCaches(siteRoot);
  await build({ root: siteRoot, logLevel: "warn", cacheDir, vite });
}

// Run only as a script (`node scripts/build-fixture-site.ts`), not when a test imports the generator.
if (import.meta.main) await buildSite();
