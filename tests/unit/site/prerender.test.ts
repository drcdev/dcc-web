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
  it.each(pageFiles.filter((file) => !onDemand(file)))("%s is prerendered", (file) => {
    const source = readFileSync(join(pagesDir, file), "utf-8");
    expect(source).toMatch(/^export const prerender = true;?\s*$/m);
  });

  it.each(pageFiles.filter(onDemand))("%s is drawn on request", (file) => {
    const source = readFileSync(join(pagesDir, file), "utf-8");
    expect(source).toMatch(/^export const prerender = false;?\s*$/m);
  });
});
