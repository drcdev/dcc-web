import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PAGE_RESERVED_SEGMENTS } from "../../../src/lib/content-model.ts";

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

// Spec 055 FR-025: docs/content-model.md says how pages are written now that they are EmDash entries.
describe("docs/content-model.md pages guidance", () => {
  const model = () => readFileSync(root("docs/content-model.md"), "utf-8");
  const pages = () => section(model(), "Pages (`pages`)");

  it.each([
    "Reserved page addresses",
    "Addresses Don keeps",
    "Redirect sources to avoid",
    "What a page body uses",
    "Headings",
    "Job title",
  ])("has the %s paragraph", (label) => {
    expect(pages()).toContain(`**${label}`);
  });

  it("names every reserved first segment of a page address", () => {
    const reserved = pages().slice(pages().indexOf("**Reserved page addresses"), pages().indexOf("**Addresses Don keeps"));
    for (const word of PAGE_RESERVED_SEGMENTS) expect(reserved, word).toContain(`\`${word}\``);
  });

  it("names the addresses Don keeps", () => {
    const kept = pages().slice(pages().indexOf("**Addresses Don keeps"), pages().indexOf("**Redirect sources to avoid"));
    for (const address of ["`/`", "`/contact/`", "`/privacy-policy/`"]) expect(kept).toContain(address);
  });
});
