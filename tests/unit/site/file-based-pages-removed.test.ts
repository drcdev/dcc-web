// Slice 9 (FR-026, SC-008, T072 to T078): pages live in EmDash, so the page files, the pages and
// landing collections, their validators, the page body components and the page fixtures are gone.
// Each assertion fails while the file or code still exists. On the pattern of slice 10's
// file-based-projects-removed.test.ts.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));

const removedPaths = [
  "src/content/pages",
  "src/content/collections/page-rules.ts",
  "src/content/collections/landing-rules.ts",
  "src/lib/pages.ts",
  "src/lib/on-demand-pages.ts",
  "src/lib/content/navigation.ts",
  "src/lib/content/draft-pages.ts",
  "src/lib/content/body.ts",
  "src/lib/content/twins.ts",
  "src/lib/content/images.ts",
  "src/components/page/PageEntry.astro",
  "src/components/page/FeatureImage.astro",
  "src/components/sections/SideImage.astro",
  "src/components/sections/Lead.astro",
  "src/components/sections/CallToAction.astro",
  "src/components/sections/WideImage.astro",
  "src/components/sections/FullImage.astro",
  "src/components/sections/schemas.ts",
  "src/components/sections/validate.ts",
  "src/components/sections/index.ts",
  "src/pages/index.astro",
  "src/pages/about.astro",
  "src/pages/sitemap-writing.xml.ts",
  "public/_redirects",
  "tests/fixtures/pages",
  "docs/pages.md",
];

describe("the file-based page code and content are removed", () => {
  it.each(removedPaths)("%s does not exist", (path) => {
    expect(existsSync(root(path))).toBe(false);
  });

  // Absence checks: Phase 11 of slice 11 deletes src/content.config.ts and schema-fields.ts, so a file that is
  // already gone passes, and one still present must name nothing page-related.
  it("content.config.ts, when present, defines no pages or landing collection", () => {
    if (!existsSync(root("src/content.config.ts"))) return;
    const source = readFileSync(root("src/content.config.ts"), "utf-8");
    expect(source).not.toMatch(/page-rules|landing-rules|pageSchema|landingSchema|const pages\b|const landing\b/);
    expect(source).not.toMatch(/collections = \{[^}]*\b(pages|landing)\b/);
  });

  it("the shared content helpers keep no page-only part", () => {
    expect(readFileSync(root("src/lib/content/addresses.ts"), "utf-8")).not.toMatch(/assertPageAddressesFree/);
    if (existsSync(root("src/lib/content/schema-fields.ts"))) {
      expect(readFileSync(root("src/lib/content/schema-fields.ts"), "utf-8")).not.toMatch(/navField/);
    }
    expect(readFileSync(root("src/lib/build-mode.ts"), "utf-8")).not.toMatch(/includeDrafts|isIndexableBuild/);
  });

  it("astro.config.mjs registers no image folder check and no sitemap integration", () => {
    const source = readFileSync(root("astro.config.mjs"), "utf-8");
    expect(source).not.toMatch(/imageFolderCheck|content\/images\.ts/);
    expect(source).not.toMatch(/@astrojs\/sitemap/);
  });
});
