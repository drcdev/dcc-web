// Builds the fixture site used by the browser tests: this repository's site code and real pages
// with fixture posts and fixture projects only (issue #69), so the specs that run on it own every
// item they assert on. The real posts and projects are left out. The fixture pages are added as
// extra pages (FIXTURE_PAGES: the sections page,
// specs/003-standalone-pages/tasks.md, T004, T005, and a page holding the contact form) and with
// generated blog posts added, so pagination has a second page to test
// (specs/008-blog/tasks.md, T026). Three fixture posts from tests/fixtures/posts/valid/ are added
// too: a post with no feature image and a post with a very long title, the cases the removed
// sample posts used to cover, and a post that shows every part of the post template, the lead
// story and the subject of the post-template snapshot (FIXTURE_POSTS). Each fixture file brings only the pictures it references, from
// tests/fixtures/<collection>/images/<entry>/ (scripts/fixture-images.ts), so the build meets no
// unused image. Written to .cache/fixture-site/dist/client and dist/server; served by `wrangler dev`
// from dist/server/wrangler.json, the adapter's default config (playwright.config.ts).
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, crc32 } from "node:zlib";
import { build } from "astro";
import { copyReferencedImages } from "./fixture-images.ts";

/** A generated post: its file text and its small feature image. */
export interface GeneratedPost {
  slug: string;
  /** The whole post file: front matter and body. */
  source: string;
  image: { name: string; data: Uint8Array };
}

/**
 * Fixture posts copied from tests/fixtures/posts/valid/ (with the pictures they
 * reference in tests/fixtures/posts/images/<post>/): a text-only post (no feature image, 2026-08-10) and a post
 * with a very long title holding an unbroken word (2026-08-20), and a featured post that shows
 * every part of the post template (2099-01-01, so it is always the newest post and the lead
 * story). All three also carry the free-form topic `fixture-cards`, so that topic page lists
 * exactly them. tests/e2e/blog-fixtures.spec.ts checks them on the served fixture site.
 */
export const FIXTURE_POSTS = ["text-only.mdx", "long-title.mdx", "every-part.mdx"] as const;

/**
 * Fixture pages copied from tests/fixtures/pages/ into src/content/pages/ (with the pictures they
 * reference in tests/fixtures/pages/images/<page>/). The contact form has its own page so that adding it does not
 * change the sections page: its baselines and its no-JavaScript script count stay as they are.
 */
export const FIXTURE_PAGES = ["sections.mdx", "contact-form.mdx"] as const;

/** A free-form topic id (not in src/config/topics.ts) carried by the oldest generated post. */
export const FREE_FORM_TOPIC = "cloud-cost";

/** The fewest generated posts: 13 means a full first page of 12 and a second page of one. */
const MINIMUM_POSTS = 13;

function chunk(type: string, data: Uint8Array): Uint8Array {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body) >>> 0, body.length + 4);
  return out;
}

/** A small solid-colour PNG, written by hand so the fixture site needs no image tool. */
function solidPng(width: number, height: number, [r, g, b]: [number, number, number]): Uint8Array {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB, no interlace
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x += 1) row.set([r, g, b], 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * At least 13 valid, published posts with distinct dates, each with a small generated feature
 * image. Every post carries `agentic-ai`, so that topic has a second page, and most carry a second
 * topic so the other topics have posts too.
 */
export function generateFixturePosts(count = MINIMUM_POSTS): GeneratedPost[] {
  const total = Math.max(count, MINIMUM_POSTS);
  const second = ["compliant-data", "technology-teams", "healthcare-leadership"];
  return Array.from({ length: total }, (_, index) => {
    const number = String(index + 1).padStart(2, "0");
    const slug = `fixture-post-${number}`;
    const date = new Date(Date.UTC(2026, 5, 30 - index)).toISOString().slice(0, 10);
    // The oldest post also carries a free-form topic, so the fixture site has a free-form topic page.
    const topics = [
      "agentic-ai",
      ...(index % 4 === 3 ? [] : [second[index % second.length]!]),
      ...(index === total - 1 ? [FREE_FORM_TOPIC] : []),
    ];
    const name = `${slug}.png`;
    const hue = (index * 47) % 255;
    const source = [
      "---",
      `title: Fixture post ${number}`,
      `summary: A generated post used to test listings and pagination, number ${number}.`,
      `date: ${date}`,
      "topics:",
      ...topics.map((topic) => `  - ${topic}`),
      "featureImage:",
      `  src: ./images/${slug}/${name}`,
      `  alt: A plain coloured rectangle for fixture post ${number}`,
      ...(index === 0 ? ["featured: true"] : []),
      "---",
      "",
      `This is fixture post ${number}. It is generated for the tests and never published.`,
      "",
      "## A heading",
      "",
      "A few more words, so the post has a body and a reading time.",
      "",
    ].join("\n");
    return { slug, source, image: { name, data: solidPng(480, 270, [hue, 200 - (hue % 120), 255 - hue]) } };
  });
}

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
  // The site holds fixture posts and projects only: drop the real ones the src copy brought in,
  // and the fixture writes below fill the emptied folders.
  for (const collection of ["posts", "projects"]) {
    const dir = resolve(siteRoot, "src/content", collection);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
  }
  // The real reading paths name real posts and projects, which are gone, so they go too. The
  // fixture Now file and the fixture reading paths (naming the fixture posts and projects below)
  // take their place.
  const pathsDir = resolve(siteRoot, "src/content/reading-paths");
  rmSync(pathsDir, { recursive: true, force: true });
  mkdirSync(pathsDir, { recursive: true });
  const pathFixtures = resolve(repoRoot, "tests/fixtures/reading-paths");
  for (const name of readdirSync(pathFixtures).filter((file) => file.endsWith(".yaml"))) {
    cpSync(resolve(pathFixtures, name), resolve(pathsDir, name));
  }
  // The real career steps name real posts too; the valid fixture steps (naming the fixture posts below) replace them.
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
  // The question source preparer imports the input cap from the questions config.
  mkdirSync(resolve(siteRoot, "worker/src/questions"), { recursive: true });
  cpSync(resolve(repoRoot, "worker/src/questions/config.ts"), resolve(siteRoot, "worker/src/questions/config.ts"));

  if (FIXTURE_PAGES.some((name) => existsSync(resolve(pageFixtures, name)))) {
    mkdirSync(resolve(siteRoot, "src/content/pages"), { recursive: true });
    copyWithImages(FIXTURE_PAGES.filter((name) => existsSync(resolve(pageFixtures, name))), pageFixtures, resolve(siteRoot, "src/content/pages"));
  }

  const postsDir = resolve(siteRoot, "src/content/posts");
  mkdirSync(resolve(postsDir, "images"), { recursive: true });
  for (const post of generateFixturePosts()) {
    writeFileSync(resolve(postsDir, `${post.slug}.mdx`), post.source);
    const imageDir = resolve(postsDir, "images", post.slug);
    mkdirSync(imageDir, { recursive: true });
    writeFileSync(resolve(imageDir, post.image.name), post.image.data);
  }
  const postFixtures = resolve(repoRoot, "tests/fixtures/posts");
  copyWithImages(FIXTURE_POSTS, resolve(postFixtures, "valid"), postsDir, resolve(postFixtures, "images"));

  // The header probe is the one server-rendered page, here only: no real route is server-rendered
  // in this slice and the real build must not change (tests/e2e/header-contract.spec.ts).
  cpSync(resolve(repoRoot, "tests/fixtures/server/header-probe.astro"), resolve(siteRoot, "src/pages/header-probe.astro"));

  // The fixture seed (seed/fixtures.json: the content model and fixture content, generated by
  // scripts/migrate-content/fixture-seed.ts) is bundled as .emdash/seed.json, the first place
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
