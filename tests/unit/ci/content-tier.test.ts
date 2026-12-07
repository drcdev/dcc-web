import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf-8"));
const script: string = pkg.scripts["test:build:content"] ?? "";
const words = script.split(/\s+/);
const positional = words.slice(words.indexOf("build") + 1).filter((a) => !a.startsWith("-"));
const listed = positional.filter((a) => a.startsWith("tests/build/"));

describe("content-only tier guard", () => {
  it("test:build:content names existing build test files", () => {
    expect(listed.length).toBeGreaterThan(0);
    for (const arg of positional) {
      expect(arg.startsWith("tests/build/"), arg).toBe(true);
    }
    for (const file of listed) {
      expect(file.endsWith(".test.ts"), file).toBe(true);
      expect(existsSync(join(root, file)), file).toBe(true);
    }
  });

  const others = readdirSync(join(root, "tests/build"), { recursive: true })
    .map((f) => String(f).split("\\").join("/"))
    .filter((f) => f.endsWith(".test.ts") && !listed.includes(`tests/build/${f}`));

  // A build test reads real content through the shared helper, or builds a copy of the repository's own site
  // (`buildFixtureSite` copies the real Now file, source and configuration), so a content edit that breaks that
  // build fails it. Pages are not content files since slice 9, so no build test names a page file.
  const readsHelper = (text: string) => /from\s+["'][^"']*helpers\/content(\.ts)?["']/.test(text);
  const buildsRepositorySite = (text: string) => /\bbuildFixtureSite\(/.test(text);

  it("every file listed in test:build:content reads real content or builds the repository's site", () => {
    for (const file of listed) {
      const text = readFileSync(join(root, file), "utf-8");
      expect(
        readsHelper(text) || buildsRepositorySite(text),
        `${file} reads no real content: drop it from test:build:content`,
      ).toBe(true);
    }
  });

  it("no build test outside test:build:content reads the real content", () => {
    for (const file of others) {
      const text = readFileSync(join(root, "tests/build", file), "utf-8");
      expect(
        readsHelper(text),
        `${file} reads the content helper: add this file to test:build:content or stop reading real content`,
      ).toBe(false);
    }
  });
});
