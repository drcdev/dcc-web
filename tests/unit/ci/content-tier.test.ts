// The content-only tier after slice 11 (RM6, FR-028, research R10): no path is content-only, and
// `test:build:content` stays as a script that runs the kept build tests, none of which reads real content.
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { decide } from "../../../scripts/ci/changed-paths.ts";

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

  it("test:build:content names the kept build tests: the on-demand routes and the production build", () => {
    expect(listed).toEqual(expect.arrayContaining(["tests/build/on-demand-routes.test.ts", "tests/build/production-build.test.ts"]));
  });

  it("no build test reads real content through the shared helper (the helper is gone)", () => {
    const files = readdirSync(join(root, "tests/build"), { recursive: true })
      .map((f) => String(f).split("\\").join("/"))
      .filter((f) => f.endsWith(".ts"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = readFileSync(join(root, "tests/build", file), "utf-8");
      expect(/from\s+["'][^"']*helpers\/content(\.ts)?["']/.test(text), `${file} reads the content helper`).toBe(false);
    }
  });

  it("a path under src/content/ runs the full gate, and no path is content-only (RM6)", () => {
    const d = decide({ event: "pull_request", files: ["src/content/career/example-entry.yaml"] });
    expect(d.tier).toBe("full");
    expect(d.tier).not.toBe("content-only");
  });
});
