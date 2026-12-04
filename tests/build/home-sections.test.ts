// Slice 8 (T088, FR-028): the home page is drawn on request, so a build no longer renders it. Removed here, each
// mapped to where it is covered now: "a valid Now entry and the home page holds the Now section", "shows paths in
// position order ...", "a non-production build keeps draft items", "the production build drops a draft item" and
// "with no reading paths the section is hidden" are the seeded home rows (tests/e2e/home.spec.ts, home-about-seeded
// L3, L4, FR-003); "N06 no contact link" is checkNowBody (tests/unit/content/collections/now-body.test.ts);
// "N07 two Now files / no Now file" is checkNowFiles (same file); "R04 a path item that does not exist" is
// checkReadingPaths (tests/unit/content/collections/reading-paths.test.ts), and a missing post is left out of the
// page by FR-003 instead of failing. What stays is what the sync step still rejects.
// Wiring runs for the Now rows of specs/040-home-now-start-here/contracts/build-errors.md. The rules
// are unit-tested (tests/unit/content/collections/now-schema.test.ts, now-body.test.ts); these runs
// prove the real build runs them and renders the section. Each run holds one broken file, because a
// build stops at the first error. Fixtures live in tests/fixtures/now/ and tests/fixtures/reading-paths/broken/.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { buildFixtureSite, type FixtureSiteResult } from "./fixture-site.ts";

let result: FixtureSiteResult | undefined;
afterEach(() => result?.cleanup());

describe("Now wiring", () => {
  it("N03: the build fails on a future-dated Now", async () => {
    result = await buildFixtureSite([], { mode: "build", now: "../reading-paths/broken/future-now/now.mdx" });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("is in the future");
    expect(result.message).toContain("now.mdx");
  });

  it("a now.md fails, naming the file and saying to rename it to .mdx", async () => {
    result = await buildFixtureSite([], {
      mode: "sync",
      now: false,
      write: { "src/content/now/now.md": readFileSync(new URL("../fixtures/now/now.mdx", import.meta.url), "utf-8") },
    });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("now.md");
    expect(result.message).toContain("rename it to .mdx");
  });

});

const POSTS = ["valid/minimal.mdx", "valid/draft.mdx"];
const PROJECTS = ["minimal.mdx", "draft.mdx"];
const base = { mode: "build", posts: POSTS, projects: PROJECTS, withoutRealProjects: true } as const;

describe("Start here wiring", () => {
  it("a .yml reading path fails, naming the file and saying to rename it to .yaml", async () => {
    result = await buildFixtureSite([], {
      mode: "sync",
      readingPaths: [{ from: "harness/minimal-path.yaml", to: "minimal-path.yml" }],
    });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("minimal-path.yml");
    expect(result.message).toContain("rename it to .yaml");
  });

  it("R09: the build fails on YAML that does not parse, naming the file", async () => {
    result = await buildFixtureSite([], { ...base, readingPaths: ["broken/bad-yaml/path.yaml"] });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("path.yaml");
  });
});
