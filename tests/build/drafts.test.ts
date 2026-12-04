// SC-004 and FR-032, FR-045, FR-046, US7 and FR-073: drafts are built and labelled on every build
// except a Workers Builds build of `main` (or one with no branch variable), and are always
// noindex. Two builds share every case: production (Workers Builds, main) and preview (another
// branch), each with a draft and a published project and a set of draft, hidden and visible pages. Posts are
// in EmDash and have no draft build rule: a draft post is for a signed-in admin or a signed preview link only
// (slice 8; tests/e2e/posts-preview-seeded.spec.ts). The "no branch variable" case (FR-046) has no build of its own: the unit tests in
// tests/unit/site/build-mode.test.ts and tests/unit/content/build-mode.test.ts cover the rule,
// the production build here runs the same includeDrafts call, and
// tests/unit/site/astro-config.test.ts checks the one build-only factor (astro:env hands over
// `undefined` for a missing branch). A broken draft failing the build is asserted in
// project-validation.test.ts. The draft project uses its own image, so its
// absence from dist/ proves draft-only assets are dropped. The local or test build (no
// environment) runs in local-site.test.ts.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildFixtureSite, type FixtureFile, type FixtureSiteResult } from "./fixture-site.ts";
import { filesUnder } from "../helpers/files.ts";

const draftWithAssets: FixtureFile = {
  from: "draft.mdx",
  replace: [
    ["src: ./images/draft/sample.png", "src: ./images/draft/draft-only.png"],
    [
      "draft: true\n",
      "draft: true\nvisuals:\n  shot:\n    kind: image\n    src: ./images/draft/draft-only.png\n    alt: A draft picture\n    part: build\n",
    ],
  ],
};
// The retired fixture points at the draft fixture in these builds only (FR-007).
const retiredPointingAtDraft: FixtureFile = { from: "retired.mdx", replace: [["project: minimal", "project: draft"]] };
const projects = ["minimal.mdx", draftWithAssets, retiredPointingAtDraft];

const builds: Record<string, FixtureSiteResult> = {};

beforeAll(async () => {
  // One after the other: parallel builds starve each other when the whole build suite runs at once.
  // Workers Builds sets WORKERS_CI; the harness supplies the Turnstile test key the build then requires.
  builds.production = await buildFixtureSite(["draft-page.mdx", "workshops.mdx", "hidden-page.mdx", "hidden-draft-page.mdx", "visible-page.mdx"], {
    projects,
    env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" },
  });
  builds.preview = await buildFixtureSite(["draft-page.mdx", "hidden-page.mdx", "hidden-draft-page.mdx", "visible-page.mdx"], {
    projects,
    env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "some-branch" },
  });
}, 900_000);

afterAll(() => {
  for (const build of Object.values(builds)) build.cleanup();
});

const robots = (html: string) => /<meta[^>]+name="robots"[^>]*>/.exec(html)?.[0] ?? "";

// The story navigation block (spec 042): after the invitation, outside the story article.
const storyNav = (html: string) => /<nav[^>]*data-story-nav[^>]*>[\s\S]*?<\/nav>/.exec(html)?.[0] ?? "";
const navHrefs = (nav: string) => [...nav.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
const expectNavAfterInvitation = (html: string) => {
  const nav = html.indexOf("data-story-nav");
  expect(nav).toBeGreaterThan(html.lastIndexOf("data-part="));
  expect(nav).toBeGreaterThan(html.indexOf("data-invitation-block"));
  expect(nav).toBeGreaterThan(html.indexOf("</article>"));
};

const builtNames = (build: FixtureSiteResult) => filesUnder(build.dist).map((path) => path.slice(build.dist.length));

describe("a production build (Workers Builds, main)", () => {
  const build = () => builds.production!;

  it("builds", () => {
    expect(build().message).toBe("");
  });

  // 042 FR-002, FR-004: only the real build applies the production draft filter to routes. The site
  // also holds the real projects, so the checks name the fixtures and not the whole sequence.
  it("never links a draft from a story's navigation, and sits it after the invitation", () => {
    const pages = [...build().htmlFiles().keys()].filter((path) => /^projects\/[^/]+\/index\.html$/.test(path));
    expect(pages).toContain("projects/minimal/index.html");
    for (const path of pages) {
      const html = build().read(path);
      expect(storyNav(html), path).not.toContain("/projects/draft/");
      expect(navHrefs(storyNav(html)), path).toContain("/projects/");
      expectNavAfterInvitation(html);
    }
  });

  // Moved from the project drafts test.
  it("leaves the draft project out of the index, the routes and the sitemap", () => {
    const pages = [...build().htmlFiles().keys()];
    expect(pages).toContain("projects/minimal/index.html");
    expect(pages).not.toContain("projects/draft/index.html");
    const index = build().read("projects/index.html");
    expect(index).toContain("Minimal project");
    expect(index).not.toContain("Draft project");
    expect(index).not.toContain("/projects/draft/");
    const sitemap = build().read("sitemap-0.xml");
    expect(sitemap).toContain("/projects/minimal/");
    expect(sitemap).not.toContain("/projects/draft/");
  });

  it("keeps the draft project's title and files out of every built file", () => {
    for (const [path, html] of build().htmlFiles()) {
      // The retired fixture's note names its draft replacement, without a link (FR-007); no other page may.
      if (path === "projects/retired/index.html") continue;
      expect(html, path).not.toContain("Draft project");
    }
    expect(builtNames(build()).filter((name) => name.includes("draft-only"))).toEqual([]);
  });

  // The CMS admin page is rendered on request, so only the server code names its entry scripts
  // and stylesheets. The draft-asset pruning above must not take them (issue #218: it did, and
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

  it("lists the retired project with its pill and names a draft replacement without a link (FR-002, FR-003, FR-007)", () => {
    const index = build().read("projects/index.html");
    expect(index).toContain("Retired project");
    expect(index).toMatch(/data-status="retired"[^>]*>\s*Retired\s*</);
    const story = build().read("projects/retired/index.html");
    const note = /<p[^>]*data-retired-note[^>]*>[\s\S]*?<\/p>/.exec(story)?.[0] ?? "";
    expect(note).toContain("It was replaced by Draft project.");
    expect(note).not.toContain("<a");
    expect(story).not.toContain("/projects/draft/");
    const parts = [...story.matchAll(/<section[^>]*\sdata-part="([a-z]+)"/g)].map((m) => m[1]);
    expect(parts).toEqual(["problem", "options", "build", "lessons"]);
  });

  it("marks no project as a draft", () => {
    expect(build().read("projects/minimal/index.html")).not.toContain("data-draft-notice");
  });

  // FR-002, FR-025: only the real MDX compile proves the plugin's output reaches `<Content components>`.
  it("builds a project page as one article in main: header with the heading, four parts in order, the table, the invitation last", () => {
    const html = build().read("projects/minimal/index.html");
    const main = /<main[\s>][\s\S]*<\/main>/.exec(html)?.[0] ?? "";
    expect(main).not.toBe("");
    expect(main.match(/<article[\s>]/g)).toHaveLength(1);
    const article = /<article[\s>][\s\S]*<\/article>/.exec(main)?.[0] ?? "";
    expect(article).not.toBe("");
    const header = /<header[^>]*data-story-header[^>]*>[\s\S]*?<\/header>/.exec(article)?.[0] ?? "";
    expect(header).toMatch(/<h1[^>]*>\s*Minimal project\s*<\/h1>/);
    const parts = [...article.matchAll(/<section[^>]*\sdata-part="([a-z]+)"/g)];
    expect(parts.map((m) => m[1])).toEqual(["problem", "options", "build", "lessons"]);
    expect(article.indexOf("data-story-header")).toBeLessThan(parts[0]!.index!);
    // The Options table is drawn by the component, inside the Options part.
    const options = article.slice(parts[1]!.index, parts[2]!.index);
    expect(options).toMatch(/<div[^>]*data-options-table[^>]*>\s*<table[\s>]/);
    expect(options).toContain("data-chosen");
    expect(article.match(/<table[\s>]/g)).toHaveLength(1);
    // The invitation follows the last part and closes the article.
    const invitation = article.indexOf("data-invitation-block");
    expect(invitation).toBeGreaterThan(parts[3]!.index!);
    expect(article.indexOf("data-part=", invitation)).toBe(-1);
    expect(article).not.toMatch(/data-chapter|data-reveal|data-story-contents|Chapter \d/);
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
      expect(headerLinks(build.read("projects/index.html"))).toContain('href="/draft-page/"');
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
    expect(build.read("projects/index.html")).toContain('href="/hidden-draft-page/"');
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

  // Moved from the project drafts test.
  it("lists and builds the draft project with a Draft mark", () => {
    const index = build().read("projects/index.html");
    expect(index).toContain("Draft project");
    expect(index).toMatch(/data-draft-mark[^>]*>Draft</);
    const story = build().read("projects/draft/index.html");
    expect(story).toContain("Draft project");
    expect(story).toContain("data-draft-notice");
    expect(build().read("sitemap-0.xml")).toContain("/projects/draft/");
  });

  it("links the retired project's note to the draft story when drafts are shown (FR-007)", () => {
    const note = /<p[^>]*data-retired-note[^>]*>[\s\S]*?<\/p>/.exec(build().read("projects/retired/index.html"))?.[0] ?? "";
    expect(note).toMatch(/<a[^>]*href="\/projects\/draft\/"[^>]*>Draft project<\/a>/);
  });

  it("emits the draft project's own image, and leaves the published project unmarked", () => {
    expect(builtNames(build()).some((name) => name.includes("draft-only"))).toBe(true);
    expect(build().read("projects/minimal/index.html")).not.toContain("data-draft-notice");
  });

  it("puts the draft in the navigation where the index lists it", () => {
    // Draft (2026-01-02) is listed directly above minimal (2026-01-01), whatever else the site holds.
    const minimal = storyNav(build().read("projects/minimal/index.html"));
    expect(minimal).toMatch(/<a[^>]*href="\/projects\/draft\/"[^>]*rel="prev"|<a[^>]*rel="prev"[^>]*href="\/projects\/draft\/"/);
    expect(minimal).toContain("Draft project");
    expectNavAfterInvitation(build().read("projects/minimal/index.html"));
    const draft = storyNav(build().read("projects/draft/index.html"));
    expect(draft).toMatch(/<a[^>]*href="\/projects\/minimal\/"[^>]*rel="next"|<a[^>]*rel="next"[^>]*href="\/projects\/minimal\/"/);
  });
});
