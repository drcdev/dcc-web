// Local layer of the site check: the crawler runs against the seeded fixture site served by `wrangler dev` (port 4321,
// project `sections`; slice 9, T056, FR-024: the empty server it replaced served no page). It starts from `/sitemap.xml`, which
// lists the pages, posts, projects and the assessment page, and follows every internal link, including
// `/privacy-policy/` from the contact template. A broken internal link fails it. The crawler maps the fallback origin
// the sitemap declares onto the base. No `expectNoindex`: a localhost host does not match the host-scoped `_headers`
// rules.
import { test, expect } from "@playwright/test";
import { crawl, formatFailures } from "../../scripts/site-check/crawl.ts";

const BASE = "http://localhost:4321";
const POST_PAGE = /^\/writing\/(?!all\/|rss\.xml|topics\/|drift\/|convergence\/)[^/]+\/$/;
const WAYFINDER = "/interactive/wayfinder/";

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
    // The assessment page's definition is a typed module in the repository, and it links to real posts that
    // this seeded server does not hold. A link from that page to a post page is not checked here; that every one
    // resolves is the live site check (scripts/site-check, run after a deploy). Every other link, including every link
    // to a seeded post, is checked: a post link from any other page that fails is a failure.
    const failures = result.failures.filter((f) => !(f.kind === "link" && POST_PAGE.test(f.target) && f.linkedFrom.every((from) => from === WAYFINDER)));
    expect(formatFailures({ ...result, failures })).toEqual([]);
    expect(failures).toEqual([]);
  } finally {
    await context.dispose();
  }
});
