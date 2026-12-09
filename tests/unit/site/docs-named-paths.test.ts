import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const scripts = Object.keys(
  (JSON.parse(readFileSync(root("package.json"), "utf-8")) as { scripts: Record<string, string> })
    .scripts,
);

// Every Markdown file under docs/, found by walking the folder, so a new doc is checked without an edit here.
function docFiles(dir = "docs"): string[] {
  return readdirSync(root(dir), { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) return docFiles(p);
    return e.name.endsWith(".md") ? [p] : [];
  });
}
const docs = docFiles();

// Named exemptions, each with its reason. Nothing else is skipped.
const pathExemptions = new Set([
  ".emdash/seed.json", // written by the fixture build (docs/testing.md), not committed
  "src/content/", // the tier table names the folder that was removed
]);
const scriptExemptions = new Set([
  "exec", // pnpm built-ins, not package scripts
  "install",
  "emdash",
  "being", // prose in docs/setup.md ("pnpm being ..."); goes when D1 retires that doc
  "version", // pnpm built-in named in docs/setup.md; goes with it
]);

describe("docs name only things that exist", () => {
  it("finds the docs", () => {
    expect(docs).toContain("docs/writing.md");
    expect(docs).toContain("docs/operations.md");
  });

  it.each(docs)("%s names only repository paths that exist", (file) => {
    const text = readFileSync(root(file), "utf-8");
    const paths = [
      ...text.matchAll(/`((?:scripts|docs|tests|src|seed|\.emdash)\/[\w./-]+[\w/])`/g),
    ].map((m) => m[1]);
    for (const p of paths.filter((p) => !pathExemptions.has(p))) {
      expect(existsSync(root(p)), `path ${p}`).toBe(true);
    }
  });

  it.each(docs)("%s names only pnpm scripts that exist", (file) => {
    const text = readFileSync(root(file), "utf-8");
    const names = [...text.matchAll(/pnpm (?:run )?([a-z][\w:-]*)/g)].map((m) => m[1]);
    for (const name of names.filter((n) => !scriptExemptions.has(n))) {
      expect(scripts, `pnpm script "${name}"`).toContain(name);
    }
  });

  it.each(["docs/writing.md", "docs/operations.md"])("%s keeps the secrets out of the record", (file) => {
    const text = readFileSync(root(file), "utf-8");
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(text).not.toMatch(/\b[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{32}\b/);
  });
});
