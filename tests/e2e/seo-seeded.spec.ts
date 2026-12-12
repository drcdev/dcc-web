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
import { PANEL_LEFT_OUT, PANEL_NOINDEX, PANEL_OTHER_CANONICAL } from "./addresses.ts";
import { FIXTURE_SITE as SETTINGS } from "../helpers/fixture-settings.ts";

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
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", SETTINGS.name);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute("content", /\S/);
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "en_CA");
    await expect(page.locator('link[rel="sitemap"]')).toHaveAttribute("href", "/sitemap.xml");

    const image = await attr(page, 'meta[property="og:image"]');
    expect(image, path).toBeTruthy();
    // FR-007: the sharing picture's address is absolute, on the canonical host. The default picture and every resized
    // `/_image` address are built against `site` and so name the canonical host. Two entries share a picture of their own,
    // the one the SEO panel gives them (the fixture-only /seo-panel/ route): the rich fixture page and a post.
    const imageUrl = new URL(image!);
    expect(imageUrl.origin, `${path} og:image origin`).toBe(ORIGIN);
    // The panel's picture is sized by the image endpoint, which refuses this server's host (see the note at the top), so its
    // address is checked in the entry's own row below and not fetched here.
    if (imageUrl.pathname !== "/og-default.png") {
      expect(["/fixture-rich-page/", "/writing/fixture-post-12/"], `${path} shares a picture of its own`).toContain(path);
      continue;
    }
    const imageResponse = await page.request.get(new URL(image!).pathname);
    expect(imageResponse.status(), `${path} sharing image`).toBe(200);
    expect(imageResponse.headers()["content-type"]).toContain("image/");
    if (new URL(image!).pathname === "/og-default.png") await expectDefaultSharingImage(imageResponse);
  }
  expect(shared).toBe(SHARED_TITLE.size);
  expect(titles.size).toBe(entries.length - shared);
});

// Spec 058 (FR-009, FR-010): the six entries the sitemap now leaves out are not in the loop above, so they keep here the
// metadata checks that do not depend on robots or canonical (those two are proved in the SEO panel rows below).
test("an entry the sitemap leaves out keeps complete metadata", async ({ page }) => {
  for (const path of PANEL_LEFT_OUT) {
    expect((await page.goto(path))?.status(), path).toBe(200);
    expect((await page.title()).trim(), path).toBeTruthy();
    const description = await attr(page, 'meta[name="description"]');
    expect(description?.trim(), path).toBeTruthy();
    await expect(page.locator('meta[property="og:title"]'), path).toHaveAttribute("content", /\S/);
    await expect(page.locator('meta[property="og:description"]'), path).toHaveAttribute("content", description!);
    await expect(page.locator('meta[property="og:type"]'), path).toHaveAttribute("content", isPostPath(path) ? "article" : "website");
    await expect(page.locator('meta[property="og:site_name"]'), path).toHaveAttribute("content", SETTINGS.name);
    await expect(page.locator('meta[name="twitter:card"]'), path).toHaveAttribute("content", "summary_large_image");
    await expect(page.locator('meta[property="og:image:alt"]'), path).toHaveAttribute("content", /\S/);
    await expect(page.locator('meta[property="og:locale"]'), path).toHaveAttribute("content", "en_CA");
    await expect(page.locator('link[rel="sitemap"]'), path).toHaveAttribute("href", "/sitemap.xml");
    const image = await attr(page, 'meta[property="og:image"]');
    expect(image, path).toBeTruthy();
    const imageUrl = new URL(image!);
    if (imageUrl.pathname === "/og-default.png") {
      expect(imageUrl.origin, `${path} og:image origin`).toBe(ORIGIN);
      const imageResponse = await page.request.get(imageUrl.pathname);
      expect(imageResponse.status(), `${path} sharing image`).toBe(200);
      await expectDefaultSharingImage(imageResponse);
    }
  }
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

// Spec 058 (FR-001 to FR-006, FR-019): the panel values the fixture-only route wrote are what the served head carries.
// An anonymous request is the one every visitor makes, so a read that worked only for a signed-in request would fail here.
test.describe("the SEO panel on the served head", () => {
  test("a post's head carries the panel title, description and image, and its h1 is the post's title", async ({ page }) => {
    const response = await page.goto("/writing/fixture-post-12/");
    expect(response?.status()).toBe(200);
    expect(await page.title()).toContain("Panel title for post 12");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", "Panel description for post 12.");
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Panel title for post 12");
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", "Panel description for post 12.");
    const image = await attr(page, 'meta[property="og:image"]');
    const imageUrl = new URL(image!);
    expect(imageUrl.pathname, "the panel image replaces the default").toBe("/_image");
    expect(imageUrl.searchParams.get("href"), "it is the media record's file, sized to 1200 by 600").toContain("/_emdash/api/media/file/fixture-post-11.png");
    expect(imageUrl.searchParams.get("w")).toBe("1200");
    expect(imageUrl.searchParams.get("h")).toBe("600");
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute("content", "Fixture post 12");
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator("main h1")).toHaveText("Fixture post 12");
  });

  test("a page's head carries the panel image, sized by the image endpoint, in place of the default", async ({ page }) => {
    const response = await page.goto("/fixture-rich-page/");
    expect(response?.status()).toBe(200);
    const imageUrl = new URL((await attr(page, 'meta[property="og:image"]'))!);
    expect(imageUrl.pathname, "the panel image replaces the default").toBe("/_image");
    expect(imageUrl.searchParams.get("href")).toContain("/_emdash/api/media/file/fixture-post-11.png");
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute("content", /\S/);
  });

  test("a page's head carries the panel description and a canonical naming its own path", async ({ page }) => {
    const response = await page.goto("/fixture-no-alt-page/");
    expect(response?.status()).toBe(200);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", "Panel description for the page with no alt text.");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${ORIGIN}/fixture-no-alt-page/`);
    await expect(page.locator("main h1")).toHaveText("A page whose picture has no alt text");
  });

  test("a project's head carries the panel title and its h1 is the project's title", async ({ page }) => {
    const response = await page.goto("/projects/fixture-project-03/");
    expect(response?.status()).toBe(200);
    expect(await page.title()).toContain("Panel title for project 03");
    await expect(page.locator("main h1")).toHaveText("Fixture project 03");
  });

  for (const path of PANEL_NOINDEX) {
    test(`${path} is marked noindex in the panel and its head says so`, async ({ page }) => {
      expect((await page.goto(path))?.status()).toBe(200);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    });
  }

  test("an entry whose canonical names another address still serves its page, and the head says so", async ({ page }) => {
    for (const [path, canonical] of [
      ["/writing/fixture-post-08/", `${ORIGIN}/writing/fixture-post-01/`],
      ["/fixture-contact-plain/", `${ORIGIN}/contact/`],
      ["/projects/fixture-project-02/", "https://example.com/projects/fixture-project-02/"],
    ] as const) {
      expect((await page.goto(path))?.status(), path).toBe(200);
      await expect(page.locator('link[rel="canonical"]'), path).toHaveAttribute("href", canonical);
    }
  });

  test("an entry with an empty panel keeps today's head", async ({ page }) => {
    await page.goto("/writing/fixture-post-11/");
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    expect(await page.title()).not.toContain("Panel title");
  });

  // Plan, Risks: a `seo`-only update must leave a published entry published, with no draft revision. The route is
  // idempotent, so calling it again is the same write the setup project made.
  test("a seo-only update leaves every entry published with no draft revision", async ({ request }) => {
    const response = await request.post("/seo-panel/");
    expect(response.status()).toBe(200);
    const { written } = (await response.json()) as { written: { collection: string; slug: string; status: string; draftRevision: string | null }[] };
    expect(written).toHaveLength(10);
    for (const entry of written) {
      expect(entry.status, `${entry.collection}/${entry.slug}`).toBe("published");
      expect(entry.draftRevision, `${entry.collection}/${entry.slug} has a draft revision`).toBeNull();
    }
  });
});

// Spec 058 (FR-009 to FR-012, FR-022): the sitemap leaves out an entry marked noindex or with a canonical naming another
// address, keeps one whose canonical names its own path, and every listing keeps the entry it listed before.
test.describe("the sitemap and the SEO panel", () => {
  test("/sitemap.xml lacks the noindex and other-canonical entries and keeps the own-canonical page", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
    expect(PANEL_NOINDEX).toHaveLength(3);
    expect(PANEL_OTHER_CANONICAL).toHaveLength(3);
    for (const address of PANEL_LEFT_OUT) expect(paths, address).not.toContain(address);
    expect(paths, "a page whose canonical names its own path stays listed").toContain("/fixture-no-alt-page/");
    expect(paths, "an entry with a panel title and no noindex stays listed").toContain("/writing/fixture-post-12/");
    expect(paths, "an entry with an empty panel stays listed").toContain("/writing/fixture-post-11/");
  });

  test("a noindex post is still in the all-posts list, its topic page and the feed", async ({ page, request }) => {
    const post = "/writing/fixture-post-10/";
    expect(await (await request.get("/writing/rss.xml")).text()).toContain(`${ORIGIN}${post}`);
    let listed = 0;
    for (const address of ["/writing/all/", "/writing/all/2/"]) {
      await page.goto(address);
      listed += await page.locator(`a[href="${post}"]`).count();
    }
    expect(listed, "the all-posts list").toBeGreaterThan(0);
    await page.goto("/writing/topics/compliant-data/");
    await expect(page.locator(`a[href="${post}"]`).first(), "its topic page").toBeVisible();
  });
});
