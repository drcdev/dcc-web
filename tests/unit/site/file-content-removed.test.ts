// Content files are gone from the repository (slice 11, FR-023 to FR-025, FR-027, FR-030; contracts/removal-and-tooling.md
// rows RM1 to RM3, RM5 and RM7). Every check reads `git ls-files`, so it holds for the committed tree. Rows RM4
// (the Astro configuration) and RM6 (the CI tier) are tested in `astro-config.test.ts` and `changed-paths.test.ts`.
// This test names the removed paths and terms to assert their absence, so it is the one file the text search skips.
// It is the last of the slice's tests to go green: RM5 in Phase 9, RM1 and RM3 in Phase 11, RM2 and RM7 in Phase 12.
// Layer: unit.
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 })
  .split("\0")
  .filter(Boolean);

/** The tracked file's text, or undefined for a binary file (a NUL byte) or one that is not on disk. */
function textOf(path: string): string | undefined {
  try {
    const bytes = readFileSync(`${root}${path}`);
    return bytes.includes(0) ? undefined : bytes.toString("utf-8");
  } catch {
    return undefined;
  }
}

/** The roadmap without its dated history: "Slice 0 results" and every "Slice N status" section. */
function withoutDatedHistory(text: string): string {
  const kept: string[] = [];
  let skipping = false;
  for (const line of text.split("\n")) {
    if (/^#{1,3} /.test(line)) skipping = /^### Slice (0 results|\d+ status)\b/.test(line);
    if (!skipping) kept.push(line);
  }
  return kept.join("\n");
}

const underAny = (path: string, prefixes: readonly string[]) => prefixes.some((prefix) => path.startsWith(prefix));
const THIS_TEST = "tests/unit/site/file-content-removed.test.ts";

/** Searched text: tracked text files outside `specs/`, `.specify/`, the roadmap's dated history and this test. */
function searchable(extraExclusions: (path: string) => boolean = () => false): Array<{ path: string; text: string }> {
  return tracked.flatMap((path) => {
    if (underAny(path, ["specs/", ".specify/"]) || path === THIS_TEST || extraExclusions(path)) return [];
    const text = textOf(path);
    if (text === undefined) return [];
    return [{ path, text: path === "docs/emdash-roadmap.md" ? withoutDatedHistory(text) : text }];
  });
}

describe("RM1: the content files and their machinery are not tracked", () => {
  it("tracks nothing under the removed paths", () => {
    expect(tracked.length).toBeGreaterThan(100);
    const removed = (path: string) =>
      path.startsWith("src/content/") ||
      path === "src/content.config.ts" ||
      path === "tests/build/fixture-site.ts" ||
      path === "tests/helpers/content.ts" ||
      ["career", "reading-paths", "now", "assessments"].some((folder) => path.startsWith(`tests/fixtures/${folder}/`)) ||
      path === "src/lib/prune-unreferenced-assets.ts" ||
      path === "scripts/fixture-images.ts" ||
      path === "scripts/e2e-wrangler-config.ts";
    expect(tracked.filter(removed)).toEqual([]);
  });
});

describe("RM2: no tracked text names a removed file mechanism", () => {
  // Whole-file allowances: the migration tooling reads the old paths from `main` (FR-025), and the earlier slices' absence tests
  // name what they assert gone (SC-007).
  const allowedEverywhere = (path: string) =>
    underAny(path, ["scripts/migrate-content/", "tests/unit/migrate-content/", "tests/fixtures/migrate-content/"]) ||
    /^scripts\/operations\/migrate-[\w-]+\.sh$/.test(path) ||
    path === "scripts/operations/lib/migrate-round.sh" ||
    /^tests\/unit\/scripts\/migrate-[\w-]+-round\.test\.ts$/.test(path) ||
    path === "src/lib/content/addresses.ts" ||
    [
      "tests/unit/site/no-post-files.test.ts",
      "tests/unit/site/file-based-pages-removed.test.ts",
      "tests/unit/site/file-based-projects-removed.test.ts",
    ].includes(path);

  // Per-term allowances (contracts/removal-and-tooling.md RM2): each other file may name only the term the contract allows it.
  const allowedFor: Record<string, readonly string[]> = {
    // `astro:content` stays for the one live collection that EmDash needs; only the file collections went (FR-023).
    "astro:content": ["src/live.config.ts", "tests/unit/site/no-content-reads.test.ts"],
    // Astro itself depends on `@astrojs/markdown-satteri`, so the lock file names it (not a direct dependency; RM3 checks package.json).
    "@astrojs/markdown-satteri": ["pnpm-lock.yaml"],
    // RM6 (FR-028): the CI tier tests and the fixture-site test name a former `src/content/` path to prove the behaviour that replaced it.
    "src/content/": ["tests/unit/ci/changed-paths.test.ts", "tests/unit/ci/content-tier.test.ts", "tests/unit/site/fixture-site-content.test.ts"],
    // RM4: the Astro configuration test names what it asserts gone.
    "@astrojs/mdx": ["tests/unit/site/astro-config.test.ts"],
    "@astrojs/sitemap": ["tests/unit/site/astro-config.test.ts"],
    pruneDraftAssets: ["tests/unit/site/astro-config.test.ts"],
  };
  const allowed = (term: string) => (path: string) => allowedEverywhere(path) || (allowedFor[term] ?? []).includes(path);

  const terms: Array<[string, RegExp]> = [
    ["src/content/", /src\/content\//],
    ["content.config", /content\.config/],
    ["astro:content", /astro:content/],
    ["getCollection(", /\bgetCollection\(/],
    ["getEntry(", /\bgetEntry\(/],
    ["@astrojs/mdx", /@astrojs\/mdx/],
    ["@astrojs/markdown-satteri", /@astrojs\/markdown-satteri/],
    ["@astrojs/sitemap", /@astrojs\/sitemap/],
    ["pruneDraftAssets", /pruneDraftAssets/],
    ["tests/build/fixture-site", /tests\/build\/fixture-site/],
    ["tests/helpers/content", /tests\/helpers\/content/],
  ];

  it.each(terms)("finds %s in no tracked text file", (name, pattern) => {
    const hits = searchable(allowed(name)).filter(({ text }) => pattern.test(text)).map(({ path }) => path);
    expect(hits).toEqual([]);
  });
});

describe("RM3: the four packages are gone from package.json", () => {
  it.each(["@astrojs/mdx", "@astrojs/markdown-satteri", "satteri", "@astrojs/sitemap"])("does not name %s", (name) => {
    const text = readFileSync(`${root}package.json`, "utf-8");
    expect(text).not.toContain(`"${name}"`);
    const pkg = JSON.parse(text) as { dependencies?: object; devDependencies?: object };
    expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })).not.toContain(name);
  });
});

describe("RM5: no tracked text file names port 4322 (SC-011)", () => {
  it("finds 4322 in none", () => {
    // Not part of a longer number, hash or address; the lock file's integrity strings are base64.
    const port = /(?<![\w.+/=-])4322(?![\w.+/=-])/;
    const hits = searchable().filter(({ text }) => port.test(text)).map(({ path }) => path);
    expect(hits).toEqual([]);
  });
});

describe("RM7: the constitution has no Transition section and no content-in-files wording (FR-030)", () => {
  const constitution = readFileSync(`${root}.specify/memory/constitution.md`, "utf-8");
  const flat = constitution.replace(/\s+/g, " ");

  it("has no heading for the Transition to the CMS", () => {
    expect(constitution).not.toMatch(/^#{1,6}\s+Transition to the CMS\b/m);
  });

  // FR-029, FR-030 (T087): CLAUDE.md pointed at that section and at constitution 5.0.0.
  it("is not pointed at from CLAUDE.md", () => {
    expect(readFileSync(`${root}CLAUDE.md`, "utf-8")).not.toContain("Transition to the CMS");
  });

  it.each([
    "the schemas of content still in files",
    "schema tests for content still in files",
    "for content still in files, content collections with schemas and the official MDX and sitemap integrations",
    "Content still in files changes by pull request, as above",
  ])("does not contain the sentence %j", (sentence) => {
    expect(flat).not.toContain(sentence);
  });
});
