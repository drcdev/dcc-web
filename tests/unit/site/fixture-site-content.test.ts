// The fixture site (port 4322) holds fixture content only (issue #69): its projects are the fixture
// ones, never the real ones, and its posts are the seed's (seed/fixtures.json), so the specs that run
// on it own every item they assert on. `prepareFixtureSite` lays the tree out without the Astro build.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  FIXTURE_PAGES,
  fixtureCaches,
  lowerFilterThreshold,
  prepareFixtureSite,
} from "../../../scripts/build-fixture-site.ts";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
const tempRoot = resolve(repoRoot, ".cache/fixture-tests");
const siteRoot = resolve(tempRoot, "fixture-site-content");

const mdxNames = (dir: string) => readdirSync(dir).filter((name) => name.endsWith(".mdx")).sort();

describe("the fixture site's content", () => {
  beforeAll(() => {
    rmSync(siteRoot, { recursive: true, force: true });
    mkdirSync(tempRoot, { recursive: true });
    prepareFixtureSite(siteRoot);
  });
  afterAll(() => rmSync(siteRoot, { recursive: true, force: true }));

  it("holds no post file: posts come from the seed", () => {
    expect(existsSync(resolve(siteRoot, "src/content/posts"))).toBe(false);
  });

  // Project stories come from the seed too (slice 10): no project file, real or fixture, is copied.
  it("holds no project file: projects come from the seed", () => {
    expect(mdxNames(resolve(siteRoot, "src/content/projects"))).toEqual([]);
  });

  it("keeps the real pages and adds the fixture pages", () => {
    const names = mdxNames(resolve(siteRoot, "src/content/pages"));
    expect(names).toContain("index.mdx");
    for (const page of FIXTURE_PAGES) expect(names).toContain(page);
  });
});

describe("the fixture site's filter threshold", () => {
  const configPath = "src/config/projects.ts";
  const root = resolve(tempRoot, "fixture-site-threshold");
  beforeAll(() => {
    mkdirSync(tempRoot, { recursive: true });
    prepareFixtureSite(root);
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("is 0 in the copy and stays 10 in the repository", () => {
    expect(readFileSync(resolve(root, configPath), "utf8")).toMatch(/PROJECT_FILTER_THRESHOLD = 0;/);
    expect(readFileSync(resolve(repoRoot, configPath), "utf8")).toMatch(/PROJECT_FILTER_THRESHOLD = 10;/);
  });

  it("fails loudly when the constant is not found exactly once", () => {
    expect(() => lowerFilterThreshold("export const OTHER = 1;")).toThrow();
    const twice = "PROJECT_FILTER_THRESHOLD = 10;\nPROJECT_FILTER_THRESHOLD = 10;";
    expect(() => lowerFilterThreshold(twice)).toThrow();
    expect(lowerFilterThreshold("export const PROJECT_FILTER_THRESHOLD = 10;")).toContain("PROJECT_FILTER_THRESHOLD = 0;");
  });
});

// A fixture build scans its site root for class names. A link to the repository's dependencies, or
// the build's own caches, in that root made one build scan EmDash's sources: about 10 GB and 30 s,
// with admin classes in the site's stylesheet (specs/053-emdash-install research.md R16). Packages
// resolve by walking up to the repository's node_modules, since every fixture root is inside it.
describe("the fixture site's root", () => {
  const root = resolve(tempRoot, "fixture-site-root");
  beforeAll(() => {
    mkdirSync(tempRoot, { recursive: true });
    prepareFixtureSite(root);
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("holds no node_modules entry, not even a link", () => {
    expect(readdirSync(root)).not.toContain("node_modules");
  });

  it("keeps the Astro and Vite caches outside the site root, one folder per site", () => {
    const caches = fixtureCaches(root);
    const other = fixtureCaches(resolve(tempRoot, "another-site"));
    for (const dir of [caches.cacheDir, caches.vite.cacheDir]) {
      expect(relative(root, dir).startsWith(".."), dir).toBe(true);
      expect(dir.startsWith(caches.base), dir).toBe(true);
    }
    expect(caches.cacheDir).not.toBe(caches.vite.cacheDir);
    expect(other.base).not.toBe(caches.base);
  });
});

describe("the specs that run only on the fixture site", () => {
  const specs = ["blog-cards-seeded", "blog-seeded", "posts-seeded", "posts-preview-seeded", "home-about-seeded", "seo-seeded", "blog-pagination", "projects-fixtures", "projects-seeded", "projects-preview-seeded", "projects-no-js", "projects-motion", "projects-forced-colors", "projects-reflow"].map((name) => `tests/e2e/${name}.spec.ts`);

  it.each(specs)("%s reads no real content", (spec) => {
    const source = readFileSync(resolve(repoRoot, spec), "utf8");
    const imports = [...source.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'][^"']*helpers\/content(?:\.ts)?["']/g)];
    const names = imports.flatMap((match) => match[1]!.split(",").map((name) => name.trim()));
    const real = names.filter((name) => ["posts", "projects", "realPosts", "pages"].includes(name));
    expect(real).toEqual([]);
  });
});

// The fixture seed (seed/fixtures.json) is bundled into the fixture build as .emdash/seed.json, the
// first place EmDash looks for a project's seed, so the setup call applies it there and nowhere else.
// The images the seed names are files the fixture site serves itself, and the root's Wrangler config
// gives the Worker its two local stores (.specify/chores/fixture-seed-migration-tools/plan.md, W5).
describe("the fixture site's seed", () => {
  const root = resolve(tempRoot, "fixture-site-seed");
  beforeAll(() => {
    mkdirSync(tempRoot, { recursive: true });
    prepareFixtureSite(root);
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const read = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : "");
  const committed = () => read(resolve(repoRoot, "seed/fixtures.json"));

  it("is bundled as .emdash/seed.json, a copy of the committed fixture seed", () => {
    expect(committed()).not.toBe("");
    expect(read(resolve(root, ".emdash/seed.json"))).toBe(committed());
  });

  it("declares the two local stores, the Images binding and the Node built-ins EmDash needs, and no asset rules, so the adapter's defaults stay", () => {
    const config = JSON.parse(read(resolve(root, "wrangler.jsonc")) || "{}") as Record<string, unknown>;
    expect(((config.d1_databases ?? []) as Array<{ binding: string }>).map((d) => d.binding)).toEqual(["CONTENT_DB"]);
    expect(((config.r2_buckets ?? []) as Array<{ binding: string }>).map((r) => r.binding)).toEqual(["MEDIA"]);
    expect(Object.keys(config).filter((key) => !["compatibility_flags", "d1_databases", "images", "r2_buckets", "vars"].includes(key))).toEqual([]);
    expect(config.compatibility_flags).toEqual(["nodejs_compat"]);
    // W5: the seeded server's /_image resizes through the Images binding.
    expect(config.images).toEqual({ binding: "IMAGES" });
    expect(config).not.toHaveProperty("assets");
  });

  it("sets a fixed preview-signing secret as a plain variable, for the signed-preview tests (T029)", () => {
    const config = JSON.parse(read(resolve(root, "wrangler.jsonc")) || "{}") as { vars?: Record<string, unknown> };
    expect(config.vars?.EMDASH_PREVIEW_SECRET).toEqual(expect.stringMatching(/^[\w-]{16,}$/));
  });

  it("holds a file in public/fixture-media/ for every image the seed names", () => {
    const urls = [...committed().matchAll(/"(\/fixture-media\/[^"]+)"/g)].map((match) => match[1]!);
    expect(urls.length).toBeGreaterThan(0);
    for (const url of new Set(urls)) expect(existsSync(resolve(root, "public", url.slice(1))), url).toBe(true);
  });
});
