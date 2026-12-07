// Slice 10 (FR-026, FR-027, T046 to T051): project stories live in EmDash, so the file-based
// collection, its validators, its parts and comparison components and the diagram font script are
// gone. Each assertion fails while the code or content still exists.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));

const removedPaths = [
  "src/lib/project-files.ts",
  "src/lib/content/project-order.ts",
  "src/lib/content/parts.ts",
  "src/lib/content/project-replacement.ts",
  "src/lib/markdown/project-parts.ts",
  "src/lib/markdown/markdown-reading-time.ts",
  "src/content/collections/project-rules.ts",
  "src/components/project/ProjectPart.astro",
  "src/components/project/PartPicture.astro",
  "src/components/project/OptionsTable.astro",
  "src/content/projects",
  "tests/fixtures/projects",
  "docs/projects.md",
  "scripts/fonts/embed-diagram-fonts.ts",
  "scripts/fonts/diagram-fonts.ts",
];

describe("the file-based project code and content are removed", () => {
  it.each(removedPaths)("%s does not exist", (path) => {
    expect(existsSync(root(path))).toBe(false);
  });

  // An absence check: Phase 11 of slice 11 deletes src/content.config.ts, so a file already gone passes.
  it("content.config.ts, when present, defines no projects collection", () => {
    if (!existsSync(root("src/content.config.ts"))) return;
    const source = readFileSync(root("src/content.config.ts"), "utf-8");
    expect(source).not.toMatch(/project-rules|projectSchema|const projects\b/);
    expect(source).not.toMatch(/collections = \{[^}]*\bprojects\b/);
  });

  it("package.json has no fonts:diagrams script", () => {
    const pkg = JSON.parse(readFileSync(root("package.json"), "utf-8")) as { scripts: Record<string, string> };
    expect(pkg.scripts).not.toHaveProperty("fonts:diagrams");
  });

  it("src/env.d.ts declares no locals.project", () => {
    expect(readFileSync(root("src/env.d.ts"), "utf-8")).not.toMatch(/project-files|project-rules|\bproject\b\s*[?:]/);
  });

  it("astro.config.mjs registers no reading-time plugin", () => {
    expect(readFileSync(root("astro.config.mjs"), "utf-8")).not.toMatch(/readingTimePlugin|markdown-reading-time/);
  });

  it("exactly one DRC_DEV is defined under src/", () => {
    const sources = ["src/lib/content-model.ts", "src/content/collections/project-rules.ts"]
      .filter((path) => existsSync(root(path)))
      .map((path) => readFileSync(root(path), "utf-8"));
    expect(sources.filter((text) => /export const DRC_DEV\b/.test(text))).toHaveLength(1);
  });
});
