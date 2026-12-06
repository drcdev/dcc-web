// Search and sharing metadata of the pages drawn from EmDash posts, on the seeded fixture server (port 4322,
// project `sections`; slice 8, T087, FR-028). tests/e2e/seo.spec.ts keeps the built pages on the 4321 server,
// whose database holds no posts. Here every address in `sitemap-writing.xml` (the home page, About, every
// listing, series and topic page, every published post) is opened.
//
// Not covered here: a post's sharing picture resized by the image endpoint. The seeded pictures carry no stored
// size and the endpoint refuses the fixture's host, so a post shares the site's default picture on 4322; the
// resized address is a component test (tests/component/post/PostLayout.test.ts) and a production check.
import { test, expect, type Page } from "@playwright/test";

const ORIGIN = "https://www.doncoleman.ca";

const attr = (page: Page, selector: string, name = "content") => page.locator(selector).first().getAttribute(name);

const isPostPath = (path: string) =>
  /^\/writing\/[^/]+\/$/.test(path) && !["/writing/all/", "/writing/drift/", "/writing/convergence/"].includes(path);

test("every address in sitemap-writing.xml has complete, consistent metadata", async ({ page, request }) => {
  const xml = await (await request.get("/sitemap-writing.xml")).text();
  const entries = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
  expect(entries.length).toBeGreaterThan(20);
  const titles = new Set<string>();
  for (const entry of entries) {
    const path = new URL(entry).pathname;
    expect(entry.startsWith(ORIGIN), entry).toBe(true);
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);

    const title = await page.title();
    expect(title.trim(), path).toBeTruthy();
    expect(titles.has(title), `duplicate title ${title}`).toBe(false);
    titles.add(title);

    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", entry);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", entry);

    const description = await attr(page, 'meta[name="description"]');
    expect(description?.trim(), path).toBeTruthy();
    // Slice 9 (GI1, GI2, GI3): indexing is decided per request from the Worker's `SITE_ENVIRONMENT`, which is unset
    // on this server, so a published page is indexable. This replaces the build-time rule (FR-010d: a local build is
    // noindex) that this line held until slice 9.
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /\S/);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", description!);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", isPostPath(path) ? "article" : "website");
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "Don Coleman");
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute("content", /\S/);

    const image = await attr(page, 'meta[property="og:image"]');
    expect(image, path).toBeTruthy();
    const imageResponse = await page.request.get(new URL(image!).pathname);
    expect(imageResponse.status(), `${path} sharing image`).toBe(200);
    expect(imageResponse.headers()["content-type"]).toContain("image/");
  }
  expect(titles.size).toBe(entries.length);
});

test("the feed's title is Drift & Convergence and its description names both series (FR-013)", async ({ request }) => {
  const xml = await (await request.get("/writing/rss.xml")).text();
  expect(xml).toContain("<title>Drift &amp; Convergence</title>");
  const description = /<channel>[\s\S]*?<description>([^<]*)<\/description>/.exec(xml)?.[1] ?? "";
  expect(description).toContain("Convergence");
  expect(description).toContain("Drift");
});
