// docs/content-model.md, the seed (seed/seed.json) and the generated baseline (emdash-env.d.ts) say
// the same thing (specs/053-emdash-install FR-021), and the description accounts for every setting
// of the file collections it replaces (FR-018, FR-019). Layer: unit.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "astro/zod";
import { pageSchema } from "../../../src/content/collections/page-rules.ts";
import { careerSchema } from "../../../src/content/collections/career-rules.ts";
import { readingPathSchema } from "../../../src/content/collections/reading-path-rules.ts";
import { nowSchema } from "../../../src/content/collections/now-rules.ts";
import { landingSchema } from "../../../src/content/collections/landing-rules.ts";
import { assessmentSchema } from "../../../src/content/collections/assessment-rules.ts";

const root = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));
const seed = JSON.parse(readFileSync(root("seed/seed.json"), "utf-8")) as {
  collections: { slug: string; fields: { slug: string }[] }[];
  taxonomies: { name: string; collections: string[] }[];
  menus: { name: string }[];
};
const doc = readFileSync(root("docs/content-model.md"), "utf-8");
const types = readFileSync(root("emdash-env.d.ts"), "utf-8");

/** Fields EmDash adds to every entry. The seed does not list them. */
const builtInFields = new Set(["id", "slug", "status", "createdAt", "updatedAt", "publishedAt", "byline", "bylines", "terms"]);
/** The body of `interface <name> { ... }`, or an empty string when there is none. */
const interfaceBody = (text: string, name: string) => new RegExp(`interface ${name} \\{([\\s\\S]*?)\\n\\s*\\}`).exec(text)?.[1] ?? "";
/** Top-level property names of an interface body, one per line at the first indent. */
const propertyNames = (body: string) => [...body.matchAll(/^\s{2,4}([a-zA-Z_]+)\??:/gm)].map((m) => m[1]!);
/** Each collection of the generated types with the field names it carries. Built-in fields are left out. */
const generatedShape = (text: string) => {
  const map = interfaceBody(text, "EmDashCollections");
  const shape: Record<string, string[]> = {};
  for (const [, slug, type] of map.matchAll(/^\s+([a-z_]+):\s*([A-Za-z]+);/gm)) {
    const own = propertyNames(interfaceBody(text, type!));
    const refs = propertyNames(interfaceBody(text, `${type}References`));
    shape[slug!] = [...own, ...refs].filter((f) => !builtInFields.has(f)).sort();
  }
  return shape;
};
const seedShape = () => Object.fromEntries(seed.collections.map((c) => [c.slug, c.fields.map((f) => f.slug).sort()]));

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

const image = () => z.any();
const fileSchemas: Record<string, { shape: Record<string, unknown> }> = {
  pages: pageSchema({ image: image as never }) as never,
  career: careerSchema() as never,
  readingPaths: readingPathSchema() as never,
  now: nowSchema() as never,
  landing: landingSchema as never,
  assessments: assessmentSchema as never,
};

describe("docs/content-model.md", () => {
  for (const c of seed.collections) {
    it(`${c.slug}: lists each field of the seed and no other`, () => {
      const lines = section(new RegExp("^## .*\\(`" + c.slug + "`\\)"));
      expect(names(lines).sort()).toEqual(c.fields.map((f) => f.slug).sort());
    });
    it(`${c.slug}: appears in emdash-env.d.ts with each field`, () => {
      expect(types).toMatch(new RegExp(`\\b${c.slug}\\b`));
      for (const f of c.fields) expect(types, `${c.slug}.${f.slug}`).toMatch(new RegExp(`\\b${f.slug}\\??:`));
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

  it("emdash-env.d.ts holds the collections and fields of the seed and nothing else", () => {
    expect(generatedShape(types)).toEqual(seedShape());
  });

  it("notices a field or a collection in the types that the seed lacks", () => {
    const extraField = types.replace("export interface Now {", "export interface Now {\n  stale_field: string;");
    expect(generatedShape(extraField)).not.toEqual(seedShape());
    const extraCollection = types.replace("    now: Now;", "    now: Now;\n    stale: Now;");
    expect(generatedShape(extraCollection)).not.toEqual(seedShape());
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

  it("accounts for every top-level key of today's file schemas in the From files table", () => {
    const rows = names(section(/^## From files/));
    const expected = [
      ...Object.entries(fileSchemas).flatMap(([name, schema]) => Object.keys(schema.shape).map((key) => `${name}.${key}`)),
    ];
    expect(rows.sort()).toEqual(expected.sort());
  });

  it("says for each key what it becomes: a seed field, an EmDash built-in or code", () => {
    const fields = new Map(seed.collections.map((c) => [c.slug, new Set(c.fields.map((f) => f.slug))]));
    const lines = section(/^## From files/).filter((l) => /^\|\s*`/.test(l));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      const cells = line.split("|").map((s) => s.trim());
      const becomes = cells[2] ?? "";
      expect(becomes, line).toMatch(/^(Field `[a-z_]+` of `[a-z_]+`|Built in|Stays in code|Taxonomy `[a-z]+`|Menu `[a-z]+`|Relation `[a-z_]+`)/);
      const field = /^Field `([a-z_]+)` of `([a-z_]+)`/.exec(becomes);
      if (field) expect(fields.get(field[2]!)?.has(field[1]!), line).toBe(true);
      const taxonomy = /^Taxonomy `([a-z]+)`/.exec(becomes);
      if (taxonomy) expect(seed.taxonomies.map((t) => t.name), line).toContain(taxonomy[1]!);
    }
  });

  // Projects are in EmDash (slice 10): the From files table lists only collections still in files, and the
  // project rules that named slice 10 are settled, not deferred (FR-013, FR-029).
  it("lists no project key in the From files table, because projects are no longer files", () => {
    expect(names(section(/^## From files/)).filter((n) => n.startsWith("projects."))).toEqual([]);
  });

  it("says projects are filled, names the reusable section and the problem label", () => {
    expect(doc).toMatch(/Project stories are filled \(slice 10/);
    const text = section(/\(`projects`\)/).join("\n");
    expect(text).toMatch(/Filled in slice 10/);
    expect(text).toMatch(/`project-story`/);
    expect(text).toMatch(/written in the field's label/);
  });

  it("settles each lost rule that named slice 10 (11 to 20, 32 and 33), saying who covers it now", () => {
    const rows = section(/^## Lost rules/).filter((l) => /^\|\s*\d+\s*\|/.test(l));
    for (const n of [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 32, 33]) {
      const covered = (rows[n - 1]!.split("|")[5] ?? "").trim();
      expect(covered, `rule ${n}`).toMatch(/^(Editor|Template|Replaced|Relation|Accepted)/);
      expect(covered, `rule ${n}`).not.toMatch(/decides|, slice 10/i);
    }
  });

  it("carries the numbered list of lost rules, each with who covers it", () => {
    const rows = section(/^## Lost rules/).filter((l) => /^\|\s*\d+\s*\|/.test(l));
    expect(rows.length).toBe(35);
    rows.forEach((row, index) => {
      const cells = row.split("|").map((s) => s.trim());
      expect(cells[1], row).toBe(String(index + 1));
      expect(cells[5] ?? "", row).not.toBe("");
    });
  });
});
