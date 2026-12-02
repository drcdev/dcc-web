import { readdirSync, readFileSync } from "node:fs";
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

  // The site builds with server output, so a page stays static (Principle V, Transition rule)
  // only while it says so.
  it.each(pageFiles)("%s is prerendered", (file) => {
    const source = readFileSync(join(pagesDir, file), "utf-8");
    expect(source).toMatch(/^export const prerender = true;?\s*$/m);
  });
});
