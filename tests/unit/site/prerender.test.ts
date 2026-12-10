import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const pagesDir = join(import.meta.dirname, "../../../src/pages");

/** Every file under src/pages, found from the directory so a new page is covered without an edit. */
const pageFiles = (readdirSync(pagesDir, { recursive: true }) as string[]).filter((file) =>
  /\.(astro|ts|js|md|mdx)$/.test(file),
);

describe("src/pages", () => {
  it("has pages to check", () => {
    expect(pageFiles.length).toBeGreaterThan(0);
  });

  // Slice 9 (specs/055-pages-from-emdash FR-011, GW3): no public page is prerendered. Pages, menus and the shell
  // come from EmDash on request, so a built page would show a menu the build saw, not the current one. Every
  // file under src/pages says `prerender = false`; the catch-all, the 404, the 500, the assessment page, the
  // sitemap and robots are on request too.
  it("adds no route file under src/pages/_emdash (the admin's routes come from the integration, FR-019)", () => {
    expect(pageFiles.filter((file) => file.startsWith("_emdash/"))).toEqual([]);
    expect(existsSync(join(pagesDir, "_emdash"))).toBe(false);
  });

  // FR-015, FR-006a: the fixture-only pages are copied into the fixture site's src/pages and never live in the real one.
  it.each(["preview-link.ts", "media-record.ts", "seo-panel.ts", "empty-listing-probe.astro"])("has no fixture-only page %s", (page) => {
    expect(pageFiles).not.toContain(page);
    expect(existsSync(join(pagesDir, page))).toBe(false);
  });

  it.each(pageFiles)("%s is drawn on request", (file) => {
    const source = readFileSync(join(pagesDir, file), "utf-8");
    expect(source).toMatch(/^export const prerender = false;?\s*$/m);
  });

  it("holds the catch-all, the 404, the 500, the assessment page, the sitemap and robots", () => {
    const stems = new Set(pageFiles.map((file) => file.replace(/\.(astro|ts|js|md|mdx)$/, "")));
    for (const name of ["[...slug]", "404", "500", "interactive/wayfinder", "sitemap.xml", "robots.txt"]) expect(stems.has(name), name).toBe(true);
  });
});
