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
  // Slice 8 moves pages onto the Worker one group at a time, and the list of the first group is in
  // src/lib/on-demand-pages.ts. Those say so with `prerender = false`; the rest stay static.
  const onDemand = (file: string) => ON_DEMAND_PAGES.has(file.replace(/\.astro$/, ""));

  // The allow list (FR-003, Principle V): the only routes that may be drawn on request, as the plan
  // names them. A route that moves to the Worker in a later phase is already listed, so it is the
  // route's own phase that flips it; nothing else may be on request, and the assessment page and every
  // other page stay prerendered. The first group (ON_DEMAND_PAGES) must already say so.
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
    "500",
  ]);
  const stem = (file: string) => file.replace(/\.(astro|ts|js|md|mdx)$/, "");
  const mayBeOnRequest = (file: string) => ALLOW_ON_REQUEST.has(stem(file));

  it("lists only routes that exist or are planned (no stale allow-list entry)", () => {
    expect([...ON_DEMAND_PAGES].every((name) => ALLOW_ON_REQUEST.has(name))).toBe(true);
    expect(ALLOW_ON_REQUEST.has("interactive/wayfinder")).toBe(false);
  });

  it.each(pageFiles.filter((file) => !mayBeOnRequest(file)))("%s is prerendered", (file) => {
    const source = readFileSync(join(pagesDir, file), "utf-8");
    expect(source).toMatch(/^export const prerender = true;?\s*$/m);
  });

  it.each(pageFiles.filter((file) => mayBeOnRequest(file) && !onDemand(file)))(
    "%s is on the allow list and says which way it is drawn",
    (file) => {
      const source = readFileSync(join(pagesDir, file), "utf-8");
      expect(source).toMatch(/^export const prerender = (true|false);?\s*$/m);
    },
  );

  it.each(pageFiles.filter(onDemand))("%s is drawn on request", (file) => {
    const source = readFileSync(join(pagesDir, file), "utf-8");
    expect(source).toMatch(/^export const prerender = false;?\s*$/m);
  });
});
