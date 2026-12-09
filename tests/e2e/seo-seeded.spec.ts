// Search and sharing metadata of every public page, on the seeded fixture server (port 4321, project `e2e`;
// slice 8, T087, FR-028; slice 9, T055, FR-024). The built pages' rows of the removed tests/e2e/seo.spec.ts moved here:
// every address in `/sitemap.xml` (the pages, the home page and About, every listing, series and topic page, every
// published post and project and the assessment page) is opened, robots.txt names the page origin, and the not-found
// page has metadata and noindex but no canonical. The sitemap and robots rows themselves are G9 to G11 in
// chrome-seeded.spec.ts. The old row "robots.txt names the origin the canonical addresses use" has no row here: since
// slice 9 robots.txt names the origin of the request (FR-017, G11), which on this server is localhost, while the
// canonical address is always the public origin (T2 in pages-seeded.spec.ts).
//
// Not covered here: a post's sharing picture resized by the image endpoint. The seeded pictures carry no stored
// size and the endpoint refuses the fixture's host, so a post shares the site's default picture on 4321; the
// resized address is a component test (tests/component/post/PostLayout.test.ts) and a production check.
import { test, expect, type Page } from "@playwright/test";

const ORIGIN = "https://www.doncoleman.ca";

const attr = (page: Page, selector: string, name = "content") => page.locator(selector).first().getAttribute(name);

/** The default sharing image is a PNG, 1200 by 630. */
async function expectDefaultSharingImage(response: { headers(): Record<string, string>; body(): Promise<Buffer> }) {
  expect(response.headers()["content-type"]).toContain("image/png");
  const png = await response.body();
  expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
  expect(png.subarray(12, 16).toString("latin1")).toBe("IHDR");
  expect(png.readUInt32BE(16)).toBe(1200);
  expect(png.readUInt32BE(20)).toBe(630);
}

const SHARED_TITLE = new Set(["/fixture-home-text/", "/fixture-empty-home/", "/writing/built-in-blocks/"]);

const isPostPath = (path: string) =>
  /^\/writing\/[^/]+\/$/.test(path) && !["/writing/all/", "/writing/drift/", "/writing/convergence/"].includes(path);

test("every address in /sitemap.xml has complete, consistent metadata", async ({ page, request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const entries = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
  expect(entries.length).toBeGreaterThan(20);
  const titles = new Set<string>();
  let shared = 0;
  for (const entry of entries) {
    const path = new URL(entry).pathname;
    expect(entry.startsWith(ORIGIN), entry).toBe(true);
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);

    const title = await page.title();
    expect(title.trim(), path).toBeTruthy();
    // Two fixture addresses repeat a title by design: a home-template page draws no page title (the site name only), so
    // the second one the seed holds for the partial-fields case shares the home page's (the empty home-template page is one of them); and the built-in blocks post
    // shares its title with the built-in blocks page. Every other address has its own.
    if (SHARED_TITLE.has(path)) {
      shared += 1;
    } else {
      expect(titles.has(title), `duplicate title ${title} at ${path}`).toBe(false);
      titles.add(title);
    }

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
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "en_CA");
    await expect(page.locator('link[rel="sitemap"]')).toHaveAttribute("href", "/sitemap.xml");

    const image = await attr(page, 'meta[property="og:image"]');
    expect(image, path).toBeTruthy();
    // FR-007: the sharing picture's address is absolute, on the canonical host. One page is the exception on this
    // server only: a page that shares its own picture (the rich fixture page) gets the picture's source address,
    // because the fixture server cannot resize it (see the note at the top), so its host is the one that answered.
    // The default picture and every resized `/_image` address are built against `site` and so name the canonical host.
    const imageUrl = new URL(image!);
    if (imageUrl.pathname === "/og-default.png") expect(imageUrl.origin, `${path} og:image origin`).toBe(ORIGIN);
    else expect(path, `${path} shares a picture of its own`).toBe("/fixture-rich-page/");
    const imageResponse = await page.request.get(new URL(image!).pathname);
    expect(imageResponse.status(), `${path} sharing image`).toBe(200);
    expect(imageResponse.headers()["content-type"]).toContain("image/");
    if (new URL(image!).pathname === "/og-default.png") await expectDefaultSharingImage(imageResponse);
  }
  expect(shared).toBe(SHARED_TITLE.size);
  expect(titles.size).toBe(entries.length - shared);
});

test("the feed's title is Drift & Convergence and its description names both series (FR-013)", async ({ request }) => {
  const xml = await (await request.get("/writing/rss.xml")).text();
  expect(xml).toContain("<title>Drift &amp; Convergence</title>");
  const description = /<channel>[\s\S]*?<description>([^<]*)<\/description>/.exec(xml)?.[1] ?? "";
  expect(description).toContain("Convergence");
  expect(description).toContain("Drift");
});

// Ported from the removed seo.spec.ts: the not-found page has its own metadata and noindex but no canonical and no og:url
// (the noindex on every environment is GI2 in chrome-seeded.spec.ts).
test("the not-found page has metadata and noindex but no canonical and no og:url", async ({ page }) => {
  const response = await page.goto("/nope/");
  expect(response?.status()).toBe(404);
  const title = await page.title();
  expect(title.trim()).toBeTruthy();
  await page.goto("/work-with-me/");
  expect(await page.title()).not.toBe(title);
  await page.goto("/nope/");
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expect(page.locator('meta[property="og:url"]')).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const description = await attr(page, 'meta[name="description"]');
  expect(description?.trim()).toBeTruthy();
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /\S/);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", description!);
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "website");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute("content", /\S/);
  await expect(page.locator('link[rel="sitemap"]')).toHaveAttribute("href", "/sitemap.xml");
  const image = await attr(page, 'meta[property="og:image"]');
  await expectDefaultSharingImage(await page.request.get(new URL(image!).pathname));
});
