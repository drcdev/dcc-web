// What a production build (Workers Builds, main) and a preview build (another branch) still show of the real
// build after pages moved to EmDash (slice 9, FR-024). Draft, visible and hidden page files were built and
// labelled here; a page is now an entry in the content database, drawn on request, so those rows moved:
//   - a draft page's notice, noindex and absence from the sitemap and the menus: tests/e2e/pages-preview-seeded.spec.ts
//     (G4, T7) and tests/e2e/chrome-seeded.spec.ts (G9, GM2, GI2);
//   - the `visible` and `draft` file flags and the page menus built from them: removed with the page files (FR-026).
// Posts and projects have no draft build rule either (tests/e2e/posts-preview-seeded.spec.ts,
// projects-preview-seeded.spec.ts). What stays is what only a real build of each environment shows: that it builds,
// and that the asset pruning keeps what the server code names.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildFixtureSite, type FixtureSiteResult } from "./fixture-site.ts";
import { filesUnder } from "../helpers/files.ts";

const builds: Record<string, FixtureSiteResult> = {};

beforeAll(async () => {
  // One after the other: parallel builds starve each other when the whole build suite runs at once.
  // Workers Builds sets WORKERS_CI; the harness supplies the Turnstile test key the build then requires.
  builds.production = await buildFixtureSite({ env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" } });
  builds.preview = await buildFixtureSite({ env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "some-branch" } });
}, 900_000);

afterAll(() => {
  for (const build of Object.values(builds)) build.cleanup();
});

describe("a production build (Workers Builds, main)", () => {
  const build = () => builds.production!;

  it("builds", () => {
    expect(build().message).toBe("");
  });

  // The CMS admin page is rendered on request, so only the server code names its entry scripts
  // and stylesheets. The asset pruning must not take them (issue #218: it did, and
  // the admin could not load on production).
  it("keeps every script and stylesheet the server code names", () => {
    const serverDir = resolve(build().dist, "../server");
    const serverText = filesUnder(serverDir)
      .filter((path) => path.endsWith(".mjs"))
      .map((path) => readFileSync(path, "utf-8"))
      .join("\n");
    const named = [...new Set([...serverText.matchAll(/\/_astro\/([\w.@-]+\.(?:js|css))/g)].map((m) => m[1]!))];
    expect(named.some((name) => name.endsWith(".css"))).toBe(true);
    expect(named.some((name) => name.endsWith(".js"))).toBe(true);
    expect(named.filter((name) => !existsSync(join(build().dist, "_astro", name)))).toEqual([]);
  });
});

describe("a preview build (Workers Builds, another branch)", () => {
  it("builds", () => {
    expect(builds.preview!.message).toBe("");
  });
});
