// docs/content-model.md and the seed (seed/seed.json) say the same thing (specs/053-emdash-install FR-021).
// The generated baseline (emdash-env.d.ts) is pinned to the seed by generation in types.test.ts. Layer: unit.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));
const seed = JSON.parse(readFileSync(root("seed/seed.json"), "utf-8")) as {
  collections: { slug: string; fields: { slug: string }[] }[];
  taxonomies: { name: string; collections: string[] }[];
  menus: { name: string }[];
};
const doc = readFileSync(root("docs/content-model.md"), "utf-8");

/** The `##` sections of the description, by heading line. */
const sections = new Map<string, string[]>();
{
  let current = "";
  for (const line of doc.split("\n")) {
    if (line.startsWith("## ")) {
      current = line;
      sections.set(current, []);
    } else if (current) sections.get(current)!.push(line);
  }
}
const section = (match: RegExp) => {
  const found = [...sections.entries()].filter(([heading]) => match.test(heading));
  expect(found.length, String(match)).toBe(1);
  return found[0]![1];
};
/** First-column names of a section's table rows: `| \`name\` | ...`. */
const names = (lines: string[]) => lines.flatMap((l) => (/^\|\s*`([^`]+)`\s*\|/.exec(l) ? [/^\|\s*`([^`]+)`\s*\|/.exec(l)![1]!] : []));

describe("docs/content-model.md", () => {
  for (const c of seed.collections) {
    it(`${c.slug}: lists each field of the seed and no other`, () => {
      const lines = section(new RegExp("^## .*\\(`" + c.slug + "`\\)"));
      expect(names(lines).sort()).toEqual(c.fields.map((f) => f.slug).sort());
    });
  }

  // The label is where the rule is stated for the person writing (slice 10, FR-007): one sentence, at most
  // 140 characters, ending in . ? or !. The stored rule is checked in seed.test.ts and is unchanged.
  it.each(["seed/seed.json", "seed/fixtures.json"])("%s: the problem label states the rule", (path) => {
    const file = JSON.parse(readFileSync(root(path), "utf-8")) as { collections: { slug: string; fields: { slug: string; label?: string }[] }[] };
    const problem = file.collections.find((c) => c.slug === "projects")!.fields.find((f) => f.slug === "problem")!;
    expect(problem.label).toMatch(/one sentence/i);
    expect(problem.label).toMatch(/140 characters/);
    expect(problem.label).toMatch(/\. \? or !/);
  });

  it("names every collection heading once, and no collection the seed lacks", () => {
    const headings = [...sections.keys()].flatMap((h) => (/\(`([a-z_]+)`\)/.exec(h) ? [/\(`([a-z_]+)`\)/.exec(h)![1]!] : []));
    expect(headings.sort()).toEqual(seed.collections.map((c) => c.slug).sort());
  });

  it("lists the taxonomies and the menus of the seed, both ways", () => {
    expect(names(section(/^## Taxonomies/)).sort()).toEqual(seed.taxonomies.map((t) => t.name).sort());
    expect(names(section(/^## Menus/)).sort()).toEqual(seed.menus.map((m) => m.name).sort());
  });

  it("names the collections each taxonomy is used by, as the seed attaches them", () => {
    const rows = section(/^## Taxonomies/).filter((l) => /^\|\s*`/.test(l));
    for (const t of seed.taxonomies) {
      const row = rows.find((l) => l.includes(`\`${t.name}\``))!;
      const usedBy = (row.split("|")[2] ?? "").split(/,\s*|\s+and\s+/).map((s) => s.trim()).filter(Boolean);
      expect(usedBy.sort(), t.name).toEqual([...t.collections].sort());
    }
  });
});
