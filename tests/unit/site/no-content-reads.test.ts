// N1 (contracts/configuration.md): no public route reads from the content database. Slice 5 installs
// the CMS but moves no page onto it, so nothing under the public code imports EmDash, asks for a live
// collection, or names the CMS bindings. The files that may are listed in ALLOWED and each is
// configuration or Worker plumbing that no route imports.
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const SCANNED = ["src/pages", "src/components", "src/layouts", "src/lib", "worker/src"];
const ALLOWED = new Set([
  "src/live.config.ts",
  "src/worker.ts",
  "src/lib/emdash-options.ts",
  "src/lib/prerender/cloudflare-workers-stub.mjs",
]);
// Slice 8: the one place a route reaches the CMS is src/lib/cms/ (the on-demand routes read through
// it, and the guard still bans the CMS in every route, component and layout).
const ALLOWED_DIRS = ["src/lib/cms/"];

const BANNED: [string, RegExp][] = [
  ["an import of emdash or an @emdash-cms package", /from\s+["'](emdash|@emdash-cms\/)|import\(\s*["'](emdash|@emdash-cms\/)|require\(\s*["'](emdash|@emdash-cms\/)/],
  ["getLiveCollection or getLiveEntry", /\bgetLive(Collection|Entry)\b/],
  ["the CONTENT_DB or MEDIA binding", /\b(CONTENT_DB|MEDIA)\b/],
];

/** The ways a source text breaks N1. */
function violations(text: string): string[] {
  return BANNED.filter(([, pattern]) => pattern.test(text)).map(([what]) => what);
}

function files(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(dir, name);
    return statSync(join(root, path)).isDirectory() ? files(path) : [path];
  });
}

describe("no public route reads the content database (N1)", () => {
  it("catches each banned form (the guard can fail)", () => {
    expect(violations('import { x } from "emdash/runtime";')).toHaveLength(1);
    expect(violations('import { y } from "@emdash-cms/cloudflare";')).toHaveLength(1);
    expect(violations('const m = await import("emdash");')).toHaveLength(1);
    expect(violations("await getLiveCollection('posts')")).toHaveLength(1);
    expect(violations("await getLiveEntry('posts', 'a')")).toHaveLength(1);
    expect(violations("env.CONTENT_DB.prepare('x')")).toHaveLength(1);
    expect(violations("env.MEDIA.get('x')")).toHaveLength(1);
    expect(violations('import { a } from "astro:content";')).toEqual([]);
  });

  it("finds source files to scan in every directory", () => {
    for (const dir of SCANNED) expect(files(dir).length, dir).toBeGreaterThan(0);
  });

  it.each(SCANNED)("%s imports no CMS code and names no CMS binding", (dir) => {
    for (const file of files(dir)) {
      if (ALLOWED.has(relative(".", file)) || ALLOWED_DIRS.some((dir) => file.startsWith(dir))) continue;
      expect(violations(readFileSync(join(root, file), "utf-8")), file).toEqual([]);
    }
  });

  it("keeps the CMS out of every route, component and layout, and lets only src/lib/cms/ import it", () => {
    for (const dir of ["src/pages", "src/components", "src/layouts"]) {
      for (const file of files(dir)) expect(violations(readFileSync(join(root, file), "utf-8")), file).toEqual([]);
    }
    for (const dir of ALLOWED_DIRS) expect(() => statSync(join(root, dir)), dir).not.toThrow();
  });

  it("keeps the allowed files to the ones that exist (no stale exception)", () => {
    for (const file of ALLOWED) expect(() => statSync(join(root, file)), file).not.toThrow();
  });
});

// Slice 9 (FR-011, T016): the two new readers are the ones allowed to reach EmDash for pages and menus. A
// route, component or layout still imports neither; the guards above hold that.
describe("the page and menu readers (slice 9)", () => {
  it.each(["src/lib/cms/pages.ts", "src/lib/cms/navigation.ts"])("%s is a module under src/lib/cms/ that imports EmDash", (file) => {
    expect(ALLOWED_DIRS.some((dir) => file.startsWith(dir))).toBe(true);
    // A value import of one of EmDash's readers, not only a type import.
    expect(readFileSync(join(root, file), "utf-8")).toMatch(/import\s*\{[^}]*\bget\w+[^}]*\}\s*from\s*["']emdash["']/);
  });
});


// Content lives in EmDash, not in files (Principle VI). Astro's file-content API is the one way a page could read
// Markdown again without an MDX integration, so no content config exists and nothing under src/ or worker/src/
// calls it. getLiveCollection and getLiveEntry are not matched: the word boundary stops at "getLive".
describe("no file-content API (the removed content collections stay removed)", () => {
  const tracked = execFileSync("git", ["ls-files", "-z", "--", "src", "worker/src"], { cwd: root, encoding: "utf-8" })
    .split("\0")
    .filter(Boolean);
  const FILE_CONTENT_CALL = /\bgetCollection\(|\bgetEntry\(/;

  it("catches each file-content call and spares the live ones (the guard can fail)", () => {
    expect(FILE_CONTENT_CALL.test('await getCollection("posts")')).toBe(true);
    expect(FILE_CONTENT_CALL.test("await getEntry('posts', 'a')")).toBe(true);
    expect(FILE_CONTENT_CALL.test("await getLiveCollection('posts')")).toBe(false);
    expect(FILE_CONTENT_CALL.test("await getLiveEntry('posts', 'a')")).toBe(false);
  });

  it("has no content config and no src/content/ folder", () => {
    expect(tracked.length).toBeGreaterThan(100);
    for (const name of ["ts", "js", "mjs"]) expect(() => statSync(join(root, `src/content.config.${name}`))).toThrow();
    expect(() => statSync(join(root, "src/content"))).toThrow();
    expect(tracked.filter((path) => path.startsWith("src/content/") || /^src\/content\.config\./.test(path))).toEqual([]);
  });

  it("calls neither getCollection( nor getEntry( in any tracked file under src/ or worker/src/", () => {
    const hits = tracked.filter((path) => {
      try {
        return FILE_CONTENT_CALL.test(readFileSync(join(root, path), "utf-8"));
      } catch {
        return false;
      }
    });
    expect(hits).toEqual([]);
  });
});
