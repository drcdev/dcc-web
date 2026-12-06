import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ON_DEMAND_PAGES } from "../../../src/lib/on-demand-pages.ts";

const pagesDir = join(import.meta.dirname, "../../../src/pages");

/** Every file under src/pages, found from the directory so a new page is covered without an edit. */
const pageFiles = (readdirSync(pagesDir, { recursive: true }) as string[]).filter((file) =>
  /\.(astro|ts|js|md|mdx)$/.test(file),
);

describe("src/pages", () => {
  it("has pages to check", () => {
    expect(pageFiles.length).toBeGreaterThan(0);
  });

  // The site builds with server output, so a page stays static (Principle V, Transition rule)
  // only while it says so.
  // The routes that read posts are drawn on request (slice 8). The first group is listed in
  // src/lib/on-demand-pages.ts; the other routes of the allow list are named below. Each says so with
  // `prerender = false`; every other page stays static.
  // The allow list (FR-003, Principle V): the only routes that may be drawn on request, as the plan
  // names them. Each one exists and says `prerender = false`; nothing else may be on request.
  const ALLOW_ON_REQUEST = new Set([
    ...ON_DEMAND_PAGES,
    "writing/index",
    "writing/[slug]",
    "writing/rss.xml",
    "writing/[slug]/question-source.json",
    "writing/all/[...page]",
    "writing/convergence/[...page]",
    "writing/drift/[...page]",
    "writing/topics/[topic]/[...page]",
    "sitemap-writing.xml",
    // Slice 10: the Projects page and each project story are drawn on request from EmDash.
    "projects/index",
    "projects/[slug]",
    "500",
  ]);
  const stem = (file: string) => file.replace(/\.(astro|ts|js|md|mdx)$/, "");
  const mayBeOnRequest = (file: string) => ALLOW_ON_REQUEST.has(stem(file));

  it("adds no route file under src/pages/_emdash (the admin's routes come from the integration, FR-019)", () => {
    expect(pageFiles.filter((file) => file.startsWith("_emdash/"))).toEqual([]);
  });

  it("names only route files that exist", () => {
    const stems = new Set(pageFiles.map(stem));
    expect([...ALLOW_ON_REQUEST].filter((name) => !stems.has(name))).toEqual([]);
    expect(ALLOW_ON_REQUEST.has("interactive/wayfinder")).toBe(false);
  });

  it.each(pageFiles.filter((file) => !mayBeOnRequest(file)))("%s is prerendered", (file) => {
    const source = readFileSync(join(pagesDir, file), "utf-8");
    expect(source).toMatch(/^export const prerender = true;?\s*$/m);
  });

  it.each(pageFiles.filter(mayBeOnRequest))("%s is drawn on request", (file) => {
    const source = readFileSync(join(pagesDir, file), "utf-8");
    expect(source).toMatch(/^export const prerender = false;?\s*$/m);
  });
});
