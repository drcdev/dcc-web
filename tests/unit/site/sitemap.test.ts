// The sitemap integration as configured in astro.config.mjs (research R9;
// contracts/head-metadata.md; FR-018): run its build hook against a fixed page
// list and check the entries it writes. `@astrojs/sitemap` already drops the
// exact `/404` status page; the configured `filter` must also drop anything
// else under `/404` (for example `404.html` or a nested path), and every entry
// must use the configured `site`. The paths are not the home page or another page that may be a
// draft: the filter also drops draft pages (issue #119), and the build test covers that.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

type Hook = (options: Record<string, unknown>) => Promise<void> | void;
interface Integration {
  name: string;
  hooks: Record<string, Hook>;
}

const ORIGINAL_ENV = { ...process.env };
const logger = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} };

async function buildSitemap(env: Record<string, string>, pathnames: string[]) {
  vi.resetModules();
  delete process.env.WORKERS_CI;
  delete process.env.WORKERS_CI_BRANCH;
  Object.assign(process.env, env);
  const config = (await import("../../../astro.config.mjs")).default as unknown as {
    site: string;
    trailingSlash: string;
    integrations: Integration[];
  };
  const sitemap = config.integrations.find((i) => i.name === "@astrojs/sitemap");
  expect(sitemap, "the sitemap integration is registered").toBeDefined();

  const dir = mkdtempSync(join(tmpdir(), "dcc-web-sitemap-"));
  await sitemap!.hooks["astro:routes:resolved"]!({ routes: [] });
  await sitemap!.hooks["astro:config:done"]!({
    config: { site: config.site, base: "/", trailingSlash: config.trailingSlash, build: { format: "directory" } },
  });
  await sitemap!.hooks["astro:build:done"]!({
    dir: pathToFileURL(`${dir}/`),
    pages: pathnames.map((pathname) => ({ pathname })),
    logger,
  });
  const xml = readFileSync(join(dir, "sitemap-0.xml"), "utf-8");
  const index = readFileSync(join(dir, "sitemap-index.xml"), "utf-8");
  rmSync(dir, { recursive: true, force: true });
  const entries = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  return { site: config.site, entries, index };
}

describe("astro.config.mjs sitemap", () => {
  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("excludes every page whose pathname starts with /404", async () => {
    const { site, entries } = await buildSitemap({}, ["contact/", "technology/", "404/", "404.html", "404/nested/"]);
    expect(entries).toEqual([`${site}/contact/`, `${site}/technology/`]);
    for (const entry of entries) expect(new URL(entry!).pathname.startsWith("/404")).toBe(false);
  });

  it("excludes the per-post question source files (specs/022 T023)", async () => {
    const { site, entries } = await buildSitemap({}, ["contact/", "technology/", "technology/question-source.json"]);
    expect(entries).toEqual([`${site}/contact/`, `${site}/technology/`]);
  });

  // The sitemap integration lists a route that is not prerendered too. The home page, About and every
  // /writing/ and /projects/ page are drawn on request and listed by sitemap-writing.xml, so the built sitemap leaves
  // them out and the two never overlap (slice 8, FR-026, R12). The assessment page is built, so it stays.
  it("leaves out the pages drawn on request, and lists the assessment page", async () => {
    const { site, entries } = await buildSitemap({}, [
      "",
      "about/",
      "writing/",
      "writing/all/2/",
      "writing/topics/a-topic/",
      "writing/a-post/",
      "projects/",
      "projects/a-story/",
      "contact/",
      "interactive/wayfinder/",
    ]);
    expect(entries).toEqual([`${site}/contact/`, `${site}/interactive/wayfinder/`]);
  });

  // EmDash injects its admin and visual-editing routes under /_emdash/, and the sitemap integration
  // lists a route that is not prerendered. The admin is never a page to index (slice 5, R14).
  it("excludes every route under /_emdash/", async () => {
    const { site, entries } = await buildSitemap({}, ["contact/", "_emdash/visual-editing/comments/", "_emdash/admin/"]);
    expect(entries).toEqual([`${site}/contact/`]);
  });

  it.each([
    ["local build", {}, "https://www.doncoleman.ca"],
    ["main branch build", { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }, "https://www.doncoleman.ca"],
  ])("uses the configured site for every entry (%s)", async (_label, env, origin) => {
    const { site, entries, index } = await buildSitemap(env, ["contact/", "404/"]);
    expect(site).toBe(origin);
    expect(entries).toEqual([`${origin}/contact/`]);
    expect(index).toContain(`<loc>${origin}/sitemap-0.xml</loc>`);
  });
});
