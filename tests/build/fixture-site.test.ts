// Smoke test for the fixture-site harness (tests/build/fixture-site.ts): it copies a site, places
// fixture page and project files (with `to` names and `replace` edits), runs the content layer
// and reports failures as text. One sync covers it (S1), placing every kind of file with the default
// options. A broken page or project file reported by file and key is asserted in page-validation and
// project-validation (their first sync). The `env` option runs in local-site.test.ts (the variable
// stays out of a default build).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fixtureCaches, prepareFixtureSite } from "../../scripts/build-fixture-site.ts";
import { buildFixtureSite, type FixtureSiteResult } from "./fixture-site.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
let s1: FixtureSiteResult;
let s1Root = "";

beforeAll(async () => {
  s1 = await buildFixtureSite([{ from: "workshops.mdx", to: "legal/index.mdx" }, "workshops.mdx"], {
    mode: "sync",
    projects: ["minimal.mdx", "every-setting.mdx", "draft.mdx"],
    readingPaths: [{ from: "harness/minimal-path.yaml", to: "renamed-path.yaml" }],
    now: "now.mdx",
  });
  s1Root = s1.root;
}, 300_000);

afterAll(() => {
  s1?.cleanup();
});

describe("fixture-site harness, S1 (every kind of file, default options)", () => {
  it("syncs valid page and project files into a temporary site", () => {
    expect(s1.message).toBe("");
    expect(s1.ok).toBe(true);
    expect(existsSync(`${s1.root}/src/content/pages/workshops.mdx`)).toBe(true);
  });

  it("places a page file at the `to` path", () => {
    expect(existsSync(`${s1.root}/src/content/pages/legal/index.mdx`)).toBe(true);
  });

  it("syncs project fixtures with their images into the projects collection", () => {
    expect(existsSync(`${s1.root}/src/content/projects/minimal.mdx`)).toBe(true);
    expect(existsSync(`${s1.root}/src/content/projects/every-setting.mdx`)).toBe(true);
    expect(existsSync(`${s1.root}/src/content/projects/draft.mdx`)).toBe(true);
    expect(existsSync(`${s1.root}/src/content/projects/images/minimal/sample.png`)).toBe(true);
  });

  it("holds no post file: posts are not files", () => {
    expect(existsSync(`${s1.root}/src/content/posts`)).toBe(false);
  });

  it("installs the reading-path files a test asks for, at the `to` name, and no real reading path", () => {
    expect(s1.message).toBe("");
    expect(yamlNames(`${s1.root}/src/content/reading-paths`)).toEqual(["renamed-path.yaml"]);
  });

  it("installs the fixture Now file in place of the default one", () => {
    expect(readFileSync(`${s1.root}/src/content/now/now.mdx`, "utf-8")).toBe(readFileSync(`${root}tests/fixtures/now/now.mdx`, "utf-8"));
    expect(readdirSync(`${s1.root}/src/content/now`)).toEqual(["now.mdx"]);
  });

  // A dependency link or a cache in the site root makes a build scan EmDash's sources
  // (specs/053-emdash-install research.md R16). The unit test of the Playwright site checks the same
  // rule on its layout; only a real run shows where Astro and Vite put their caches.
  it("runs with no node_modules entry in the site root and its caches outside it", () => {
    const entries = readdirSync(s1Root);
    expect(entries).not.toContain("node_modules");
    expect(entries).not.toContain(".astro-cache");
    expect(entries).not.toContain(".vite-cache");
    expect(existsSync(fixtureCaches(s1Root).cacheDir)).toBe(true);
  });

  it("removes the temporary site and its caches on cleanup", () => {
    s1.cleanup();
    expect(existsSync(s1Root)).toBe(false);
    expect(existsSync(fixtureCaches(s1Root).base)).toBe(false);
  });
});

// The reading-path and Now files follow the projects a fixture build holds. Reason for build layer: only the
// real harness copies show which files a fixture site is made of (specs/040-home-now-start-here, plan "Fixture builds").
const yamlNames = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith(".yaml")).sort() : []);

describe("Playwright fixture site copy", () => {
  const siteRoot = `${root}.cache/fixture-site-copy-test`;
  beforeAll(() => {
    mkdirSync(`${root}.cache`, { recursive: true });
    prepareFixtureSite(siteRoot);
  });
  afterAll(() => rmSync(siteRoot, { recursive: true, force: true }));

  it("holds exactly the fixture reading-path files and none from the real folder", () => {
    const fixtureNames = yamlNames(`${root}tests/fixtures/reading-paths`);
    expect(fixtureNames.length).toBeGreaterThan(0);
    expect(yamlNames(`${siteRoot}/src/content/reading-paths`)).toEqual(fixtureNames);
  });

  it("holds exactly the fixture Now file", () => {
    expect(readdirSync(`${siteRoot}/src/content/now`)).toEqual(["now.mdx"]);
    expect(readFileSync(`${siteRoot}/src/content/now/now.mdx`, "utf-8")).toBe(readFileSync(`${root}tests/fixtures/now/now.mdx`, "utf-8"));
  });
});
