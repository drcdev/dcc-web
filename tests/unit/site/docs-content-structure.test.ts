import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const design = () => readFileSync(root("docs/design-source.md"), "utf-8");

function section(doc: string, heading: string): string {
  const start = doc.indexOf(`## ${heading}`);
  expect(start, `"${heading}" section`).toBeGreaterThanOrEqual(0);
  const rest = doc.slice(start + 3);
  const next = rest.search(/\n## /);
  return next === -1 ? rest : rest.slice(0, next);
}

describe("docs/design-source.md content structure", () => {
  const paths = [
    "src/content.config.ts",
    "src/content/collections/",
    "src/components/sections/",
    "src/components/page/",
    "src/layouts/PageLayout.astro",
    "src/lib/content/",
    "src/pages/[...slug].astro",
  ];
  it.each(paths)("names %s", (p) => {
    expect(section(design(), "Content structure")).toContain(p);
  });

  it.each(["page.hbs", "layout-author-hero.hbs", "content-feature-image.hbs", "kg-width-wide", "kg-width-full"])(
    "maps %s",
    (row) => {
      expect(design()).toContain(row);
    },
  );

  it("has an accessibility adjustments subsection", () => {
    expect(design()).toMatch(/^#{2,3} Accessibility adjustments/m);
  });
});

describe("removed sections are not named in guides", () => {
  const removed = /\b(TextBlock|Offerings?)\b/;
  function walk(path: string): string[] {
    if (!existsSync(root(path))) return [];
    if (!statSync(root(path)).isDirectory()) return [path];
    return readdirSync(root(path)).flatMap((f) => walk(`${path}/${f}`));
  }
  const files = [...walk("docs"), ...walk(".claude/skills")].filter((f) => /\.(md|mdx|txt|yml|yaml|json)$/.test(f));
  it.each(files)("%s", (file) => {
    expect(readFileSync(root(file), "utf-8")).not.toMatch(removed);
  });
});
