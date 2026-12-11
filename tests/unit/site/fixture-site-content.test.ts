// The fixture site (port 4321) holds fixture content only (issue #69): its projects and posts are the seed's (seed/fixtures.json), so the specs that run
// on it own every item they assert on. `prepareFixtureSite` lays the tree out without the Astro build.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  fixtureCaches,
  prepareFixtureSite,
} from "../../../scripts/build-fixture-site.ts";
import { stripJsonc } from "../../../scripts/lib/jsonc.ts";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
const tempRoot = resolve(repoRoot, ".cache/fixture-tests");

// The empty-listing probe (slice 11, T082) is a fixture-only page, copied here and never into the real source.
describe("the fixture site's empty-listing probe", () => {
  const root = resolve(tempRoot, "fixture-site-probe");
  beforeAll(() => {
    mkdirSync(tempRoot, { recursive: true });
    prepareFixtureSite(root);
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("is copied to src/pages/empty-listing-probe.astro, and the repository has no such page", () => {
    expect(readFileSync(resolve(root, "src/pages/empty-listing-probe.astro"), "utf8")).toBe(
      readFileSync(resolve(repoRoot, "tests/fixtures/server/empty-listing-probe.astro"), "utf8"),
    );
    expect(existsSync(resolve(repoRoot, "src/pages/empty-listing-probe.astro"))).toBe(false);
  });

  // The signed-link page (FR-015) and the media-record page (issue #244) are fixture-only too.
  it.each(["preview-link.ts", "media-record.ts", "seo-panel.ts", "now-times.ts"])("copies %s into src/pages", (page) => {
    expect(existsSync(resolve(root, "src/pages", page))).toBe(true);
  });
});

// The fixture site runs the code that ships: the copy of src/ is the repository's, file for file, plus the fixture-only pages.
describe("the fixture site's source", () => {
  const root = resolve(tempRoot, "fixture-site-source");
  beforeAll(() => {
    mkdirSync(tempRoot, { recursive: true });
    prepareFixtureSite(root);
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const files = (dir: string): string[] =>
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name !== ".DS_Store")
      .map((entry) => relative(dir, resolve(entry.parentPath, entry.name)))
      .sort();

  it("copies every file under src/ unchanged, and adds only the six fixture-only pages", () => {
    const source = files(resolve(repoRoot, "src"));
    const copy = files(resolve(root, "src"));
    for (const file of source) {
      expect(readFileSync(resolve(root, "src", file)).equals(readFileSync(resolve(repoRoot, "src", file))), file).toBe(true);
    }
    expect(copy.filter((file) => !source.includes(file))).toEqual([
      "pages/empty-listing-probe.astro",
      "pages/header-probe.astro",
      "pages/media-record.ts",
      "pages/now-times.ts",
      "pages/preview-link.ts",
      "pages/seo-panel.ts",
    ]);
    expect(source.filter((file) => !copy.includes(file))).toEqual([]);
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
    // Slice 9 (Don, 2026-12-06; FR-024): `main`, `send_email` and `secrets` are added so the seeded server runs the real
    // contact API. Nothing the questions API needs (`DB`, `ai`) is declared: no seeded test reaches it.
    expect(
      Object.keys(config).filter(
        (key) => !["compatibility_flags", "d1_databases", "images", "main", "r2_buckets", "secrets", "send_email", "vars"].includes(key),
      ),
    ).toEqual([]);
    expect(config).not.toHaveProperty("ai");
    expect(config.compatibility_flags).toEqual(["nodejs_compat"]);
    // W5: the seeded server's /_image resizes through the Images binding.
    expect(config.images).toEqual({ binding: "IMAGES" });
    expect(config).not.toHaveProperty("assets");
  });

  // Slice 9 (Don, 2026-12-06; FR-024): the seeded server is built with production's Worker entry, so `/api/*` reaches the
  // API router and contact.spec.ts submits to the real contact API, with the email binding restricted as on production.
  it("builds the production Worker entry with the whole Worker package and the contact email binding", () => {
    const config = JSON.parse(read(resolve(root, "wrangler.jsonc")) || "{}") as Record<string, unknown>;
    const real = JSON.parse(stripJsonc(read(resolve(repoRoot, "wrangler.jsonc")))) as { main: string; send_email: unknown };
    expect(config.main).toBe(real.main);
    expect(config.main).toBe("./src/worker.ts");
    expect(read(resolve(root, "src/worker.ts"))).toBe(read(resolve(repoRoot, "src/worker.ts")));
    expect(config.send_email).toEqual(real.send_email);
    // `wrangler dev --env-file` binds a value from the file only when `secrets.required` names it, so the Turnstile
    // test secret is named here (the real Worker gets it the same way from the real config's list).
    expect(config.secrets).toEqual({ required: ["TURNSTILE_SECRET_KEY"] });
    const files = (dir: string): string[] =>
      readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(dir, resolve(entry.parentPath, entry.name)))
        .sort();
    const source = files(resolve(repoRoot, "worker/src"));
    expect(source.length).toBeGreaterThan(5);
    expect(files(resolve(root, "worker/src"))).toEqual(source);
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
