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
  "exec", // a pnpm built-in command, not a package script
  "emdash", // a package bin (node_modules/.bin/emdash) that `pnpm emdash` runs, not a package script
  "being", // prose in docs/setup.md ("pnpm being ..."); goes when D1 retires that doc
  "version", // prose in docs/setup.md ("pnpm version matches"), not a command; goes with that doc
]);

describe("docs name only things that exist", () => {
  it("finds the docs", () => {
    expect(docs).toContain("docs/writing.md");
    expect(docs).toContain("docs/operations.md");
  });

  // Backticked paths under scripts/, docs/, tests/, src/, seed/ and .emdash/ only; other roots are not checked.
  const pathPattern = /`((?:scripts|docs|tests|src|seed|\.emdash)\/[\w./-]+[\w/])`/g;
  const scriptPattern = /pnpm (?:run )?([a-z][\w:-]*)/g;
  const named = (pattern: RegExp) =>
    docs.flatMap((f) => [...readFileSync(root(f), "utf-8").matchAll(pattern)]);

  it("finds named paths and named scripts, so a broken pattern cannot pass silently", () => {
    expect(named(pathPattern).length).toBeGreaterThan(0);
    expect(named(scriptPattern).length).toBeGreaterThan(0);
  });

  it.each(docs)("%s names only paths under the covered roots that exist", (file) => {
    const text = readFileSync(root(file), "utf-8");
    const paths = [...text.matchAll(pathPattern)].map((m) => m[1]);
    for (const p of paths.filter((p) => !pathExemptions.has(p))) {
      expect(existsSync(root(p)), `path ${p}`).toBe(true);
    }
  });

  it.each(docs)("%s names only pnpm scripts that exist", (file) => {
    const text = readFileSync(root(file), "utf-8");
    const names = [...text.matchAll(scriptPattern)].map((m) => m[1]);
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

// Secret-shaped values, taken from the guards in the removed docs-structure test (setup.md), now run on every doc.
const secretShapes: [string, RegExp][] = [
  ["a 32+ character token with a digit", /\b(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{32,}\b/],
  ["a 0x value", /\b0x[0-9A-Za-z]{10,}/],
  ["an sk- key or a Bearer header", /\bsk-|Bearer\s/i],
];

describe("docs show no secret-shaped value", () => {
  it.each(docs)("%s", (file) => {
    const text = readFileSync(root(file), "utf-8");
    for (const [what, shape] of secretShapes) {
      expect(text, what).not.toMatch(shape);
    }
  });
});
