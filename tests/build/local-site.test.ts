// The local fixture site: one shared set of default-environment builds (verify-gate phase 2, D2).
// Each build runs once in `beforeAll`, one after the other (parallel builds starve each other when
// the whole build suite runs at once), and every describe below reads from those results. The
// describes were separate files before; each keeps the contract it was written for:
//   - a page that is one file (SC-002, US3)
//   - code in a page is drawn as plain text, with no inline style (slice 8, FR-027)
//   - the page policy (no frame source since 014)
// The Projects page and the stories are drawn on request from EmDash since slice 10 (T036): the seeded specs
// (projects-seeded) read them, so this build holds none.
// A post is no longer a file, so the build tests of post files, drafts, the highlighting configuration
// and `getPostSummaries` were removed with slice 8 (T088, T090, FR-028); each behaviour is a seeded row: a
// post's page, address and metadata (posts-seeded R1), the listings (R2 to R5), the feed (R6), the sitemap
// (R10), a draft's notice (posts-preview-seeded V1, V2), and a post with no category, a free-form category
// or both series (R1 P9).
//   - the harness does not leak the runner's WORKERS_CI into a build
//   - public pages and the CMS admin in one build (053 P1, P2; FR-016)
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { filesUnder } from "../helpers/files.ts";
import { buildFixtureSite, type FixtureSiteOptions, type FixtureSiteResult } from "./fixture-site.ts";

// L1: the default environment, with every page the describes below need.
// L2: L1 with one word changed in workshops.mdx.
let l1: FixtureSiteResult;
let l2: FixtureSiteResult;

const codeFixture = "code-spike.mdx";

const l1Options: FixtureSiteOptions = {};

beforeAll(async () => {
  // The runner's own WORKERS_CI and WORKERS_CI_BRANCH are set while L1 builds. The harness must not
  // pass them on, so L1 is a local build with its own origin (replaces the fixture-site "does not leak" build).
  const saved = { ci: process.env.WORKERS_CI, branch: process.env.WORKERS_CI_BRANCH };
  process.env.WORKERS_CI = "1";
  process.env.WORKERS_CI_BRANCH = "main";
  try {
    l1 = await buildFixtureSite(["workshops.mdx", codeFixture], l1Options);
  } finally {
    if (saved.ci === undefined) delete process.env.WORKERS_CI;
    else process.env.WORKERS_CI = saved.ci;
    if (saved.branch === undefined) delete process.env.WORKERS_CI_BRANCH;
    else process.env.WORKERS_CI_BRANCH = saved.branch;
  }
  l2 = await buildFixtureSite([{ from: "workshops.mdx", replace: ["ordinary", "plain"] }, codeFixture], l1Options);
}, 900_000);

afterAll(() => {
  for (const build of [l1, l2]) build?.cleanup();
});

const robotsMeta = (html: string) => /<meta[^>]+name="robots"[^>]*>/.exec(html)?.[0] ?? "";
const navList = (html: string) => /<ul[^>]+id="primary-nav-list"[\s\S]*?<\/ul>/.exec(html)?.[0] ?? "";
// The current-page marker is `aria-current` plus underline styling; strip both so
// only the list of items is compared.
const withoutCurrent = (html: string) =>
  html.replace(/\s+aria-current="page"/g, "").replace(/<a href="([^"]*)" class="[^"]*"/g, '<a href="$1"');
const policyOf = (html: string) =>
  html.match(/<meta[^>]+http-equiv="content-security-policy"[^>]+content="([^"]*)"/i)?.[1] ?? "";
const cspOf = (html: string) =>
  /<meta[^>]+http-equiv="content-security-policy"[^>]*content="([^"]*)"/i.exec(html)?.[1] ?? "";

describe("the local site", () => {
  it("builds", () => {
    expect(l1.message).toBe("");
    expect(l1.ok).toBe(true);
  });

  it("does not leak WORKERS_CI from the test runner's own environment into a build", () => {
    expect(l1.message).toBe("");
    // The home page is drawn on request and listed by sitemap-writing.xml; a built page shows the origin.
    expect(l1.read("sitemap-0.xml")).toContain("https://www.doncoleman.ca/interactive/wayfinder/");
  });
});

describe("a page that is one file", () => {
  it("publishes /workshops/ with its metadata, a sitemap entry and unchanged navigation", () => {
    const html = l1.read("workshops/index.html");
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>\s*Workshops\s*<\/h1>/);
    expect(html).toContain("Half-day and full-day workshops on systems leadership.");
    expect(html).toMatch(/<link[^>]+rel="canonical"[^>]+href="[^"]*\/workshops\/"/);
    expect(html).toMatch(/<meta[^>]+property="og:image"[^>]+content="[^"]*og-default\.png"/);

    const sitemap = l1.read("sitemap-0.xml");
    expect(sitemap).toContain("/workshops/");

    // Header navigation is unchanged: no entry for the new page.
    const about = l1.read("contact/index.html");
    expect(navList(html)).not.toContain("Workshops");
    expect(withoutCurrent(navList(html))).toBe(withoutCurrent(navList(about)));

    // Not a draft: no notice, and the robots meta matches a draft page's (Work with me is
    // still a draft; About went live with feature 010).
    const workWithMe = l1.read("work-with-me/index.html");
    expect(html).not.toContain("data-draft-notice");
    expect(workWithMe).toContain("data-draft-notice");
    expect(robotsMeta(html)).not.toBe("");
    expect(robotsMeta(html)).toBe(robotsMeta(workWithMe));
  });

  // Rendered headings (FR-005, FR-006): only the built HTML shows the page title's h1 next to the
  // body headings and the ids Astro gives them. The source order and counts are pinned in
  // tests/unit/content/site-pages.test.ts.
  it("builds /work-with-me/ with one h1, no skipped level and a unique id on every body heading", () => {
    const html = l1.read("work-with-me/index.html");
    const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));

    const headings = [...main.matchAll(/<h([1-6])([^>]*)>([\s\S]*?)<\/h\1>/g)].map((m) => ({
      level: Number(m[1]),
      id: /\bid="([^"]*)"/.exec(m[2]!)?.[1] ?? "",
      text: m[3]!.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(),
    }));
    expect(headings.filter((h) => h.level === 1)).toHaveLength(1);
    for (let i = 1; i < headings.length; i += 1) {
      expect(headings[i]!.level - headings[i - 1]!.level, `${headings[i]!.text} skips a level`).toBeLessThanOrEqual(1);
    }

    const body = headings.filter((h) => h.level >= 2 && h.level <= 6);
    expect(body).toHaveLength(12);
    for (const h of body) expect(h.id, `${h.text} has an id`).not.toBe("");
    expect(new Set(body.map((h) => h.id)).size).toBe(body.length);
    expect(body.find((h) => h.text === "Consulting")?.id).toBe("consulting");

    expect(main).not.toMatch(/data-offering|data-text-block/);
  });

  it("changes only its own HTML file when one word in it changes", () => {
    expect(l2.ok, l2.message).toBe(true);
    const before = l1.htmlFiles();
    const after = l2.htmlFiles();

    expect([...after.keys()].sort()).toEqual([...before.keys()].sort());
    const changed = [...after.keys()].filter((path) => before.get(path) !== after.get(path));
    expect(changed).toEqual(["workshops/index.html"]);
  });

  // The wiring for V6 (file-driven entries, one position each per menu): the header holds the
  // About entry, which comes only from src/content/pages/about.mdx's `nav` setting, between the
  // Projects and Contact entries that come from their own files. The full menus are compared with
  // the page files in navigation.test.ts.
  it("lists the page-sourced About entry in the header, between Projects and Contact", () => {
    const nav = navList(l1.read("workshops/index.html"));
    const labels = [...nav.matchAll(/<a\b[^>]*>\s*([^<]*?)\s*<\/a>/g)].map((m) => m[1]);
    expect(labels).toContain("About");
    expect(labels.indexOf("Projects")).toBeGreaterThanOrEqual(0);
    expect(labels.indexOf("About")).toBeGreaterThan(labels.indexOf("Projects"));
    expect(labels.indexOf("About")).toBeLessThan(labels.indexOf("Contact"));
  });
});

describe("code in a page with syntax highlighting off", () => {
  it("is drawn as plain text, with no highlighting class and no style attribute", () => {
    expect(l1.message).toBe("");
    const html = l1.read("code-spike/index.html");
    const blocks = html.match(/<pre[\s\S]*?<\/pre>/g) ?? [];
    expect(blocks).toHaveLength(3);
    expect(blocks.join("")).toContain("const answer: number = 42;");
    expect(blocks.join("")).toContain("text in a language nobody has heard of");
    for (const block of blocks) {
      expect(block).not.toContain("style=");
      expect(block).not.toMatch(/astro-code|\bhl-/);
    }
  });

  it("leaves the content security policy without 'unsafe-inline' for styles", () => {
    const policy = cspOf(l1.read("code-spike/index.html"));
    const styleSrc = /style-src[^;]*/.exec(policy)?.[0] ?? "";
    expect(styleSrc).toContain("'self'");
    expect(policy).not.toContain("'unsafe-inline'");
  });
});

describe("the page policy", () => {
  it("builds", () => {
    expect(l1.message).toBe("");
  });

  it("leaves the built pages on the site policy, with no frame source", () => {
    for (const path of ["workshops/index.html", "terms-of-use/index.html"]) {
      const policy = policyOf(l1.read(path));
      expect(policy, path).not.toContain("frame-src");
      expect(policy, path).toContain("default-src 'self'");
    }
  });

  it("does not put a frame source in public/_headers", () => {
    const headers = readFileSync(new URL("../../public/_headers", import.meta.url), "utf-8");
    expect(headers).not.toContain("frame-src");
    expect(headers).not.toContain("drc.dev");
  });
});

// About, which renders the career timeline, is drawn on request, so it is not a built file: the script is
// checked on the seeded server (career-timeline.spec.ts). Here, no built page carries it (slice 10, T079).
describe("the career filter script", () => {
  it("ships the career filter script on no built page", () => {
    const pages = [...l1.htmlFiles()];
    expect(pages.length).toBeGreaterThan(0);
    for (const [path, html] of pages) expect(html, path).not.toContain("career-timeline");
  });
});

// The CMS admin is built with the public pages (specs/053-emdash-install contracts/configuration.md
// P1, P2; FR-016). Astro keeps one style-hash list for the whole build and puts it in every page's
// policy, and the admin's client code sits in the same `_astro/` folder, so only the real build shows
// whether either reaches a public page. A build test, on the build the describes above already make.
const sha256 = (text: string) => `sha256-${createHash("sha256").update(text).digest("base64")}`;
// Astro's own island style, which it hashes into every policy once any renderer is installed.
const islandStyles: string = createRequire(createRequire(import.meta.url).resolve("astro/package.json"))(
  "@astrojs/runtime/_internal/server/astro-island-styles.js",
).ISLAND_STYLES;
// Admin code: a script or stylesheet that names EmDash, or a stylesheet that names Kumo, the admin's
// component library. The site's own stylesheet must name neither: when a fixture build scanned
// EmDash's sources it wrote their classes into that stylesheet (research.md R16).
// The site's own block rules name EmDash's classes (`.emdash-code`, `--emdash-caption-color`; src/styles/
// built-in-blocks.css), so those names are not counted.
const siteBlockNames = /[.-]{1,2}emdash-[\w-]+/gi;
const isAdminCode = (url: string, text: string) =>
  url.endsWith(".js") ? /emdash/i.test(text) : /emdash|kumo/i.test(text.replace(siteBlockNames, ""));

/** Every `/_astro/` script or stylesheet a page loads, following the imports between scripts. */
function loadedAssets(build: FixtureSiteResult, html: string): Set<string> {
  const queue = [...html.matchAll(/(?:src|href)="(\/_astro\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]!);
  const seen = new Set<string>();
  while (queue.length > 0) {
    const url = queue.pop()!;
    if (seen.has(url)) continue;
    seen.add(url);
    if (!url.endsWith(".js")) continue;
    for (const m of readFileSync(join(build.dist, url), "utf-8").matchAll(/(?:from|import)\s*\(?\s*["'`](\.\/[^"'`]+\.(?:js|css))["'`]/g)) {
      queue.push(`/_astro/${m[1]!.slice(2)}`);
    }
  }
  return seen;
}

describe("public pages and the CMS admin in one build", () => {
  it("puts in a public page's style policy only hashes of styles that public pages render (P1)", () => {
    expect(l1.ok, l1.message).toBe(true);
    const pages = l1.htmlFiles();
    const rendered = new Set([sha256(islandStyles)]);
    for (const html of pages.values()) {
      for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) rendered.add(sha256(m[1]!));
    }
    for (const [path, html] of pages) {
      const styleSrc = /style-src[^;"]*/.exec(cspOf(html))?.[0] ?? "";
      expect(styleSrc, path).toContain("'self'");
      for (const hash of styleSrc.match(/sha(?:256|384|512)-[A-Za-z0-9+/=]+/g) ?? []) {
        expect(rendered.has(hash), `${path}: ${hash} is the hash of no style a public page renders`).toBe(true);
      }
    }
  });

  it("loads none of the admin's scripts or stylesheets on any public page (P2)", () => {
    expect(l1.ok, l1.message).toBe(true);
    const assetsDir = join(l1.dist, "_astro");
    const admin = filesUnder(assetsDir).filter((file) => /\.(js|css)$/.test(file) && isAdminCode(file, readFileSync(file, "utf-8")));
    // The build carries both kinds of admin file, so the guard can fail.
    expect(admin.some((file) => file.endsWith(".js")), "admin scripts").toBe(true);
    expect(admin.some((file) => file.endsWith(".css")), "admin stylesheets").toBe(true);
    let stylesheets = 0;
    for (const [path, html] of l1.htmlFiles()) {
      for (const url of loadedAssets(l1, html)) {
        if (url.endsWith(".css")) stylesheets += 1;
        const text = readFileSync(join(l1.dist, url), "utf-8");
        const hit = /.{0,40}(emdash|kumo).{0,40}/i.exec(text.replace(siteBlockNames, ""))?.[0];
        expect(isAdminCode(url, text), `${path} loads ${url}, which is admin code (${hit})`).toBe(false);
      }
    }
    // The site's own stylesheet is among the files checked.
    expect(stylesheets, "stylesheets loaded by public pages").toBeGreaterThan(0);
  });
});

describe("self-hosted fonts in the build", () => {
  // Layer build: only the real `astro build` shows the hashed output (F09; FR-004, FR-015).
  it("emits exactly eight hashed woff2 files, identical to the sources, and no other font file (M09)", () => {
    const fontsDir = join(l1.dist, "_astro", "fonts");
    const emitted = readdirSync(fontsDir).sort();
    expect(emitted).toHaveLength(8);
    for (const name of emitted) expect(name).toMatch(/^[0-9a-f]+\.woff2$/);
    const sources = ["src/assets/fonts", "src/assets/fonts/jetbrains-mono"].flatMap((dir) =>
      readdirSync(dir)
        .filter((n) => n.endsWith(".woff2"))
        .map((n) => readFileSync(join(dir, n))),
    );
    const outputs = emitted.map((n) => readFileSync(join(fontsDir, n)));
    expect(sources).toHaveLength(8);
    for (const source of sources) expect(outputs.some((o) => o.equals(source))).toBe(true);
    const stray = filesUnder(l1.dist).filter((f) => /\.(woff2?|ttf|otf|eot)$/i.test(f) && !f.startsWith(fontsDir));
    expect(stray).toEqual([]);
  });
});
