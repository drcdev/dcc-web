// Local layer of the site check: the crawler runs
// against the production build served by `wrangler dev`. A local build declares the fallback
// origin; the crawler maps it onto the base. No `expectNoindex`: a localhost host does not match
// the host-scoped `_headers` rules.
import { test, expect } from "@playwright/test";
import { crawl, formatFailures } from "../../scripts/site-check/crawl.ts";

const BASE = "http://127.0.0.1:4321";
const POST_PAGE = /^\/writing\/(?!all\/|rss\.xml|topics\/|drift\/|convergence\/)[^/]+\/$/;

test("every sitemap page and internal link resolves", async ({ playwright }) => {
  test.setTimeout(120_000);
  const context = await playwright.request.newContext();
  try {
    const result = await crawl({
      base: BASE,
      checkLinks: true,
      concurrency: 4,
      fetcher: async (url) => {
        const res = await context.get(url, { maxRedirects: 0, failOnStatusCode: false });
        return {
          status: res.status(),
          headers: res.headers(),
          body: res.status() === 200 ? await res.text() : "",
          location: res.headers()["location"] ?? null,
        };
      },
    });
    expect(result.pagesChecked).toBeGreaterThan(0);
    // A link to a post page (`/writing/<slug>/`) is not checked here: posts live in EmDash and this server's
    // local database holds none (slice 8, FR-028). That every post link resolves is the live site check
    // (scripts/site-check, run after a deploy); the seeded server's own links are checked by posts-seeded.spec.ts.
    const failures = result.failures.filter((f) => !(f.kind === "link" && POST_PAGE.test(f.target)));
    expect(formatFailures({ ...result, failures })).toEqual([]);
    expect(failures).toEqual([]);
  } finally {
    await context.dispose();
  }
});
