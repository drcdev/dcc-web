// SC-004 and FR-032, FR-045, FR-046, US7 and FR-073: drafts are built and labelled on every build
// except a Workers Builds build of `main` (or one with no branch variable), and are always
// noindex. Two builds share every case: production (Workers Builds, main) and preview (another
// branch), each with a set of draft, hidden and visible pages. Posts are
// in EmDash and have no draft build rule: a draft post is for a signed-in admin or a signed preview link only
// (slice 8; tests/e2e/posts-preview-seeded.spec.ts). The "no branch variable" case (FR-046) has no build of its own: the unit tests in
// tests/unit/site/build-mode.test.ts and tests/unit/content/build-mode.test.ts cover the rule,
// the production build here runs the same includeDrafts call, and
// tests/unit/site/astro-config.test.ts checks the one build-only factor (astro:env hands over
// `undefined` for a missing branch). Projects are in
// EmDash too (slice 10): a draft project is for a signed-in admin or a signed preview link only
// (tests/e2e/projects-preview-seeded.spec.ts). The local or test build (no
// environment) runs in local-site.test.ts.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildFixtureSite, type FixtureSiteResult } from "./fixture-site.ts";
import { filesUnder } from "../helpers/files.ts";

const builds: Record<string, FixtureSiteResult> = {};

beforeAll(async () => {
  // One after the other: parallel builds starve each other when the whole build suite runs at once.
  // Workers Builds sets WORKERS_CI; the harness supplies the Turnstile test key the build then requires.
  builds.production = await buildFixtureSite(["draft-page.mdx", "workshops.mdx", "hidden-page.mdx", "hidden-draft-page.mdx", "visible-page.mdx"], {
    env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" },
  });
  builds.preview = await buildFixtureSite(["draft-page.mdx", "hidden-page.mdx", "hidden-draft-page.mdx", "visible-page.mdx"], {
    env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "some-branch" },
  });
}, 900_000);

afterAll(() => {
  for (const build of Object.values(builds)) build.cleanup();
});

const robots = (html: string) => /<meta[^>]+name="robots"[^>]*>/.exec(html)?.[0] ?? "";

const builtNames = (build: FixtureSiteResult) => filesUnder(build.dist).map((path) => path.slice(build.dist.length));

describe("a production build (Workers Builds, main)", () => {
  const build = () => builds.production!;

  it("builds", () => {
    expect(build().message).toBe("");
  });

  // The CMS admin page is rendered on request, so only the server code names its entry scripts
  // and stylesheets. The asset pruning must not take them (issue #218: it did, and
  // the admin could not load on production).
  it("keeps every script and stylesheet the server code names", () => {
    const serverDir = resolve(build().dist, "../server");
    const serverText = filesUnder(serverDir)
      .filter((path) => path.endsWith(".mjs"))
      .map((path) => readFileSync(path, "utf-8"))
      .join("\n");
    const named = [...new Set([...serverText.matchAll(/\/_astro\/([\w.@-]+\.(?:js|css))/g)].map((m) => m[1]!))];
    expect(named.some((name) => name.endsWith(".css"))).toBe(true);
    expect(named.some((name) => name.endsWith(".js"))).toBe(true);
    expect(named.filter((name) => !existsSync(join(build().dist, "_astro", name)))).toEqual([]);
  });

  // Moved from the fixture-site harness test: the build got WORKERS_CI and the main branch.
  it("sets the site address from WORKERS_CI and the branch, so main serves www.doncoleman.ca", () => {
    expect(build().read("sitemap-0.xml")).toContain("https://www.doncoleman.ca/");
  });
});

describe("draft pages in the sitemap", () => {
  // Issue #119: a draft page is built with its notice and noindex, so the sitemap must not point to it.
  it("builds a draft page with its notice and noindex but leaves it out of the sitemap", () => {
    const html = builds.production!.read("draft-page/index.html");
    expect(html).toMatch(/data-draft-notice[^>]*>\s*<strong>Draft\.<\/strong>/);
    expect(robots(html)).toMatch(/^<meta name="robots" content="noindex"\s*\/?>$/);
    const sitemap = builds.production!.read("sitemap-0.xml");
    expect(sitemap).not.toContain("/draft-page/");
    expect(sitemap).toContain("/workshops/</loc>");
  });
});

describe("a visible draft page and a visible published page (029 US2)", () => {
  // FR-003, FR-004, SC-004: draft behaves as before; the two flags are independent.
  const headerLinks = (html: string) => /<header[\s\S]*?<\/header>/.exec(html)?.[0] ?? "";
  for (const name of ["production", "preview"] as const) {
    it(`${name}: the draft page has the notice, noindex, no sitemap entry and keeps its menu link`, () => {
      const build = builds[name]!;
      const html = build.read("draft-page/index.html");
      expect(html).toMatch(/data-draft-notice[^>]*>\s*<strong>Draft\.<\/strong>/);
      expect(robots(html)).toMatch(/^<meta name="robots" content="noindex"\s*\/?>$/);
      expect(build.read("sitemap-0.xml")).not.toContain("/draft-page/");
      expect(headerLinks(build.read("visible-page/index.html"))).toContain('href="/draft-page/"');
    });
  }

  it("production: a visible published page has no notice, no noindex and a sitemap entry", () => {
    const build = builds.production!;
    const html = build.read("visible-page/index.html");
    expect(html).not.toContain("data-draft-notice");
    expect(robots(html)).not.toContain("noindex");
    expect(build.read("sitemap-0.xml")).toContain("/visible-page/</loc>");
  });
});

describe("a page with visible: false and draft: true (029 US2 scenario 4)", () => {
  it("production leaves it out: no HTML, no link, no sitemap entry", () => {
    const build = builds.production!;
    expect(existsSync(join(build.dist, "hidden-draft-page/index.html"))).toBe(false);
    for (const [path, html] of build.htmlFiles()) expect(html, path).not.toContain('href="/hidden-draft-page/"');
    expect(build.read("sitemap-0.xml")).not.toContain("/hidden-draft-page/");
  });

  it("preview treats it like a not-visible, non-draft page: notice, noindex, footer link, no sitemap entry", () => {
    const build = builds.preview!;
    const html = build.read("hidden-draft-page/index.html");
    const plain = build.read("hidden-page/index.html");
    expect(html).toMatch(/data-draft-notice[^>]*>\s*<strong>Draft\.<\/strong>/);
    expect(robots(html)).toBe(robots(plain));
    expect(build.read("visible-page/index.html")).toContain('href="/hidden-draft-page/"');
    expect(build.read("sitemap-0.xml")).not.toContain("/hidden-draft-page/");
  });
});

describe("a page with visible: false", () => {
  // 029 FR-002, SC-003 (V1): a production build has no trace of the page; a preview build labels it like a draft.
  it("is absent from a production build: no HTML, no link, no sitemap entry, no own image (SC-003)", () => {
    const build = builds.production!;
    expect(build.message).toBe("");
    expect(existsSync(join(build.dist, "hidden-page/index.html"))).toBe(false);
    for (const [path, html] of build.htmlFiles()) expect(html, path).not.toContain('href="/hidden-page/"');
    expect(build.read("sitemap-0.xml")).not.toContain("/hidden-page/");
    expect(builtNames(build).some((name) => name.includes("hidden-only"))).toBe(false);
  });

  it("keeps an image that a built page also uses", () => {
    expect(builtNames(builds.production!).some((name) => name.includes("shared-image"))).toBe(true);
    expect(builds.production!.read("visible-page/index.html")).toContain("shared-image");
  });

  it("is built on a preview with the draft notice and noindex, and stays out of the sitemap", () => {
    const build = builds.preview!;
    const html = build.read("hidden-page/index.html");
    expect(html).toMatch(/data-draft-notice[^>]*>\s*<strong>Draft\.<\/strong>/);
    expect(robots(html)).toMatch(/^<meta name="robots" content="noindex"\s*\/?>$/);
    expect(build.read("sitemap-0.xml")).not.toContain("/hidden-page/");
  });
});

describe("a preview build (Workers Builds, another branch)", () => {
  const build = () => builds.preview!;

  it("builds", () => {
    expect(build().message).toBe("");
  });
});
