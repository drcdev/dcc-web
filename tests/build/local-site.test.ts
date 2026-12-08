// The local fixture site: one shared default-environment build (verify-gate phase 2, D2). The build runs once in
// `beforeAll` and every describe below reads from it. What this file still holds is what only a real build shows:
//   - the page policy's frame rule in `public/_headers` (no frame source since 014)
//   - no built page carries the career filter script
//   - self-hosted fonts in the build output
// Pages moved to EmDash in slice 9 and are drawn on request, so the rows that read a built page moved (FR-024):
//   - a page that is one file (SC-002, US3), its metadata, sitemap entry and menus: tests/e2e/pages-seeded.spec.ts
//     (T1 to T3), chrome-seeded.spec.ts (G9, GM1); a word changed in one page changing only its own file has no
//     counterpart, because no page is a built file (GW3 in on-demand-routes.test.ts holds that dist has none)
//   - one h1, no skipped level and a unique id on every heading of a page body: pages-seeded.spec.ts (T1, "headings")
//   - code in a page drawn as plain text, no highlighting class, no style attribute: pages-seeded.spec.ts (T9)
//   - the built page's policy has no frame source and no 'unsafe-inline': pages-seeded.spec.ts (T4)
//   - public pages and the CMS admin in one build (053 P1, P2; FR-016): pages-seeded.spec.ts (P1, P2), which reads
//     the assets a served page loads
//   - the harness does not leak the runner's WORKERS_CI into a build: nothing a build holds shows the origin any
//     more (the sitemap and robots are drawn on request), so the filter in `runAstro` is the only place it lives
// A post is no longer a file, so the build tests of post files, drafts, the highlighting configuration
// and `getPostSummaries` were removed with slice 8 (T088, T090, FR-028).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { filesUnder } from "../helpers/files.ts";
import { buildSite, builtFiles, type SiteBuildResult } from "./site-build.ts";

let l1: SiteBuildResult;

beforeAll(async () => {
  l1 = await buildSite({});
}, 900_000);

afterAll(() => {
  l1?.cleanup();
});

describe("the local site", () => {
  it("builds", () => {
    expect(l1.message).toBe("");
    expect(l1.ok).toBe(true);
  });
});

describe("the page policy", () => {
  it("does not put a frame source in public/_headers", () => {
    const headers = readFileSync(new URL("../../public/_headers", import.meta.url), "utf-8");
    expect(headers).not.toContain("frame-src");
    expect(headers).not.toContain("drc.dev");
  });
});

// About, which renders the career timeline, is drawn on request, so it is not a built file: the script is
// checked on the seeded server (career-timeline.spec.ts). Here, no built page carries it (slice 10, T079). Since
// slice 9 no page is built at all (GW3 in on-demand-routes.test.ts), so this holds for any page that ever is.
describe("the career filter script", () => {
  it("ships the career filter script on no built page", () => {
    for (const path of builtFiles(l1.dist, [".html"])) expect(readFileSync(path, "utf-8"), path).not.toContain("career-timeline");
  });
});

describe("self-hosted fonts in the build", () => {
  // Layer build: only the real `astro build` shows the hashed output (F09; FR-004, FR-015).
  it("emits exactly eight hashed woff2 files, identical to the sources, and no other font file (M09)", () => {
    const fontsDir = join(l1.dist, "_astro", "fonts");
    const emitted = readdirSync(fontsDir).sort();
    expect(emitted).toHaveLength(8);
    for (const name of emitted) expect(name).toMatch(/^[0-9a-f]+\.woff2$/);
    const sources = ["src/assets/fonts", "src/assets/fonts/jetbrains-mono"].flatMap((dir) =>
      readdirSync(dir)
        .filter((n) => n.endsWith(".woff2"))
        .map((n) => readFileSync(join(dir, n))),
    );
    const outputs = emitted.map((n) => readFileSync(join(fontsDir, n)));
    expect(sources).toHaveLength(8);
    for (const source of sources) expect(outputs.some((o) => o.equals(source))).toBe(true);
    const stray = filesUnder(l1.dist).filter((f) => /\.(woff2?|ttf|otf|eot)$/i.test(f) && !f.startsWith(fontsDir));
    expect(stray).toEqual([]);
  });
});
