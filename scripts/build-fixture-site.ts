// Builds the fixture site used by the browser tests: this repository's site code and real pages
// with fixture projects only (issue #69), so the specs that run on it own every item they assert
// on. The real projects are left out. The fixture pages are added as extra pages (FIXTURE_PAGES:
// the sections page, specs/003-standalone-pages/tasks.md, T004, T005, and a page holding the
// contact form). Posts are not files: they come from the fixture seed (seed/fixtures.json), which
// the setup call loads into the local EmDash database. Each fixture file brings only the pictures
// it references, from tests/fixtures/<collection>/images/<entry>/ (scripts/fixture-images.ts), so
// the build meets no unused image. Written to .cache/fixture-site/dist/client and dist/server; served by `wrangler dev`
// from dist/server/wrangler.json, the adapter's default config (playwright.config.ts).
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "astro";
import { copyReferencedImages } from "./fixture-images.ts";

/**
 * Fixture pages copied from tests/fixtures/pages/ into src/content/pages/ (with the pictures they
 * reference in tests/fixtures/pages/images/<page>/). The contact form has its own page so that adding it does not
 * change the sections page: its baselines and its no-JavaScript script count stay as they are.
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
 * Copies fixture files from `fromDir` into `toDir`, and the pictures each one references from
 * `fromImages` (default: `fromDir/images`) into `toDir/images/<entry>/`, never a whole images tree.
 */
function copyWithImages(names: readonly string[], fromDir: string, toDir: string, fromImages = resolve(fromDir, "images")): void {
  mkdirSync(toDir, { recursive: true });
  for (const name of names) {
    const id = basename(name, ".mdx");
    const text = copyReferencedImages({
      text: readFileSync(resolve(fromDir, name), "utf8"),
      sourceId: id,
      targetId: id,
      fromImages,
      toImages: resolve(toDir, "images"),
    });
    writeFileSync(resolve(toDir, name), text);
  }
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
 * The fixture root's Wrangler config: the two local stores EmDash needs and the Node built-ins its
 * runtime needs in workerd (as the repository's own config sets them), and nothing else, so the
 * adapter's defaults (assets, sessions, images) stay as they are. The ids are placeholders: local
 * state lives in the folder `wrangler dev --persist-to` names.
 */
export const FIXTURE_WRANGLER_CONFIG = {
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
  const pageFixtures = resolve(repoRoot, "tests/fixtures/pages");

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
  // The fixture index keeps the filter, whatever the repository's threshold is.
  const thresholdFile = resolve(siteRoot, "src/config/projects.ts");
  writeFileSync(thresholdFile, lowerFilterThreshold(readFileSync(thresholdFile, "utf8")));
  // The site holds fixture projects only: drop the real ones the src copy brought in, and the fixture
  // write below fills the emptied folder.
  const projectsDir = resolve(siteRoot, "src/content/projects");
  rmSync(projectsDir, { recursive: true, force: true });
  mkdirSync(projectsDir, { recursive: true });
  // The real reading paths name real projects, which are gone, so they go too. The fixture Now file
  // and the fixture reading paths (naming the seeded posts and the fixture projects) take their place.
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

  // The contact form imports the shared limits from the Worker package.
  mkdirSync(resolve(siteRoot, "worker/src/contact"), { recursive: true });
  cpSync(resolve(repoRoot, "worker/src/contact/rules.ts"), resolve(siteRoot, "worker/src/contact/rules.ts"));
  // The question source builder imports the input cap from the questions config.
  mkdirSync(resolve(siteRoot, "worker/src/questions"), { recursive: true });
  cpSync(resolve(repoRoot, "worker/src/questions/config.ts"), resolve(siteRoot, "worker/src/questions/config.ts"));

  if (FIXTURE_PAGES.some((name) => existsSync(resolve(pageFixtures, name)))) {
    mkdirSync(resolve(siteRoot, "src/content/pages"), { recursive: true });
    copyWithImages(FIXTURE_PAGES.filter((name) => existsSync(resolve(pageFixtures, name))), pageFixtures, resolve(siteRoot, "src/content/pages"));
  }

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
  // The page that draws the seed's built-in blocks with EmDash's renderers (a server-rendered page,
  // here only, like the header probe). Its source (tests/fixtures/server/) arrives with its own work
  // item, so it is copied only when it exists.
  // The page that signs a preview link for a seeded draft (a server-rendered endpoint, here only: it would
  // let anyone open a draft, so it must never reach the production or preview-deploy build; FR-015, T061).
  cpSync(resolve(repoRoot, "tests/fixtures/server/preview-link.ts"), resolve(siteRoot, "src/pages/preview-link.ts"));
  // The page that inserts the one media record the seeded unsized picture names (fixture only, like the one above; issue #244).
  cpSync(resolve(repoRoot, "tests/fixtures/server/media-record.ts"), resolve(siteRoot, "src/pages/media-record.ts"));
  const blocksPage = resolve(repoRoot, "tests/fixtures/server/built-in-blocks.astro");
  if (existsSync(blocksPage)) cpSync(blocksPage, resolve(siteRoot, "src/pages/built-in-blocks.astro"));

  // Fixture projects (with their images) go into the projects collection.
  const projectFixtures = resolve(repoRoot, "tests/fixtures/projects");
  if (existsSync(projectFixtures)) {
    // broken/ holds the files that must fail the build (tests/build/project-validation.test.ts);
    // only the valid files at the top level are copied.
    const names = readdirSync(projectFixtures).filter((name) => name.endsWith(".mdx"));
    copyWithImages(names, projectFixtures, resolve(siteRoot, "src/content/projects"));
  }

}

async function buildSite(): Promise<void> {
  const siteRoot = resolve(fileURLToPath(new URL("../", import.meta.url)), ".cache/fixture-site");
  prepareFixtureSite(siteRoot);
  const { cacheDir, vite } = fixtureCaches(siteRoot);
  await build({ root: siteRoot, logLevel: "warn", cacheDir, vite });
}

// Run only as a script (`node scripts/build-fixture-site.ts`), not when a test imports the generator.
if (import.meta.main) await buildSite();
