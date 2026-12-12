// Posts, lists, feed, sitemap, redirect and bodies served from EmDash, on the seeded fixture server (port
// 4321, project `e2e`; seed/fixtures.json; slice 8, tasks T032 to T034; contracts/public-routes.md rows
// R1 to R13, contracts/post-rendering.md P1 to P9, B-rows, L1). Written first and failing (FR-024a step 1):
// until the routes read EmDash, the seeded posts that only the seed holds (fixture-both-series,
// fixture-no-alt, the reserved-slug post `all`) are not served and the lists, feed and sitemap do not follow
// them. Fixed expectations and fixture slugs are literals on purpose: the seed is test-owned content
// (docs/testing.md, "Real content in tests"). Local servers do not run Workers Cache, so cache headers are
// checked in posts-preview-seeded.spec.ts and a cache hit is never checked.
//
// The seeded posts, published, newest first (every post has its own date in seed/fixtures.json):
//   every-part (2099, featured, drift), fixture-no-alt, fixture-both-series, long-title, text-only,
//   fixture-post-01 (featured) to fixture-post-13, built-in-blocks, fixture-empty (2020, the oldest: every optional
//   field empty, its picture naming a record that is not in the library).
// Not listed anywhere: fixture-draft (a draft) and `all` (a published post whose slug is a reserved
// code-route name, so the listing route wins).
import { test, expect, type Page } from "@playwright/test";
import { PANEL_LEFT_OUT, PANEL_OTHER_CANONICAL } from "./addresses.ts";
import { rssProblems } from "../helpers/rss-feed.ts";
import { FIXTURE_WIDGETS } from "../helpers/fixture-settings.ts";

const ORIGIN = "https://www.doncoleman.ca";
const PAGE_SIZE = 12;

const GENERATED = Array.from({ length: 13 }, (_, i) => `fixture-post-${String(i + 1).padStart(2, "0")}`);
// Newest first, as the listings must show them (L1).
const NEWEST_FIRST = [
  "every-part",
  "fixture-no-alt",
  "fixture-both-series",
  "long-title",
  "text-only",
  ...GENERATED,
  "built-in-blocks",
  "fixture-empty",
];
const PUBLISHED = [...NEWEST_FIRST];
const HIDDEN = ["fixture-draft"];
const path = (slug: string) => `/writing/${slug}/`;
const paths = (slugs: readonly string[]) => slugs.map(path);

const PAGE_1 = paths(NEWEST_FIRST.slice(0, PAGE_SIZE));
const PAGE_2 = paths(NEWEST_FIRST.slice(PAGE_SIZE));

// Cards on a listing page, in page order. `main` excludes the header and footer.
// Cards on a listing page carry an h2 (under the page's h1) and the landing page's and a post's related cards an
// h3, as today's markup does (blog-cards-seeded.spec.ts, once blog-fixtures.spec.ts), so either level counts.
const cardHrefs = (page: Page) =>
  page.locator("main [data-post-card] :is(h2, h3) a").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
const canonicalOf = (page: Page) => page.locator('link[rel="canonical"]').getAttribute("href");

test.describe("post pages (R1)", () => {
  test("R1 P1 shows the parts of a post in order: title card, body, footer, related", async ({ page }) => {
    const response = await page.goto(path("every-part"));
    expect(response?.status()).toBe(200);
    await expect(page.locator("[data-title-card] h1")).toHaveText("Every part of a post");
    await expect(page.locator("[data-title-card]")).toContainText("A fixture post that shows every part of the post template");
    await expect(page.locator("[data-title-card] [data-featured-mark]")).toHaveCount(1);
    await expect(page.locator("[data-title-card]")).toContainText("min read");
    await expect(page.locator("[data-title-card] time").first()).toBeVisible();
    await expect(page.locator("[data-post-hero] img")).toHaveAttribute(
      "alt",
      "A plain blue-grey rectangle used as the feature image of a fixture post",
    );
    await expect(page.locator("[data-questions]")).toHaveCount(1);
    await expect(page.locator("[data-post-body]")).toContainText("This post exists only on the fixture site");
    await expect(page.locator("[data-post-footer]")).toHaveCount(1);
    await expect(page.locator("[data-post-footer]")).toContainText(FIXTURE_WIDGETS.viewsNote.text);
    const order = await page.evaluate(() => {
      const mark = (selector: string) => document.querySelector(selector);
      const parts = ["[data-title-card]", "[data-questions]", "[data-post-body]", "[data-post-footer]", "[data-related]"].map(mark);
      return parts.every(Boolean)
        ? parts.slice(1).every((el, i) => !!(parts[i]!.compareDocumentPosition(el!) & Node.DOCUMENT_POSITION_FOLLOWING))
        : false;
    });
    expect(order, "title card, questions panel, body, footer and related posts, in that order").toBe(true);
  });

  test("R1 P2 leaves the assessment link out of the title card", async ({ page }) => {
    await page.goto(path("every-part"));
    await expect(page.locator('[data-title-card] a[href^="/interactive/"]')).toHaveCount(0);
  });

  test("R1 FR-008a gives every post page and listing page a canonical link to its own address, with no query string", async ({
    page,
  }) => {
    // The one post whose panel canonical names another address is proved in seo-seeded.spec.ts (spec 058).
    const addresses = [...paths(PUBLISHED).filter((address) => !PANEL_OTHER_CANONICAL.includes(address)), "/writing/", "/writing/all/", "/writing/all/2/", "/writing/drift/", "/writing/convergence/", "/writing/topics/agentic-ai/", "/writing/topics/agentic-ai/2/"];
    for (const address of addresses) {
      expect((await page.goto(address))?.status(), address).toBe(200);
      expect(await canonicalOf(page), address).toBe(`${ORIGIN}${address}`);
      // Requested with a query string, the canonical link still names the bare address.
      expect((await page.goto(`${address}?utm_source=fixture&x=1`))?.status(), address).toBe(200);
      expect(await canonicalOf(page), `${address} with a query string`).toBe(`${ORIGIN}${address}`);
    }
  });

  test("R1 FR-012 P9 draws a mist pill for every category and none for a post with no category", async ({
    page,
  }) => {
    await page.goto(path("every-part"));
    const pills = page.locator("[data-title-card] [data-topic-pill]");
    const hrefs = await pills.evaluateAll((els) => els.map((el) => el.getAttribute("href")));
    expect(hrefs).toEqual(expect.arrayContaining(["/writing/topics/compliant-data/", "/writing/topics/fixture-cards/"]));
    // every-part is not in the healthcare-leadership topic in the fixture seed, so it has no pill for it.
    expect(hrefs).not.toContain("/writing/topics/healthcare-leadership/");
    // Both categories draw the same mist pill, and nothing is marked free-form.
    await expect(page.locator('[data-title-card] [data-topic-pill].bg-mist-200[href="/writing/topics/fixture-cards/"]')).toHaveCount(1);
    await expect(page.locator('[data-title-card] [data-topic-pill].bg-mist-200[href="/writing/topics/compliant-data/"]')).toHaveCount(1);
    await expect(page.locator("[data-free-form]")).toHaveCount(0);
    // A category appears once however many places name it.
    expect(new Set(hrefs).size).toBe(hrefs.length);

    // built-in-blocks has no category at all: no pill, and the page still draws.
    const response = await page.goto(path("built-in-blocks"));
    expect(response?.status()).toBe(200);
    await expect(page.locator("[data-title-card] [data-topic-pill]")).toHaveCount(0);
    await expect(page.locator("[data-title-card] [data-series-marker]")).toHaveCount(0);
  });

  test("R1 P9 shows one series marker, for a post in a series and for a post in both", async ({ page }) => {
    await page.goto(path("every-part"));
    // The title card holds the one marker; a related post's card may carry its own.
    await expect(page.locator("[data-title-card] [data-series-marker]")).toHaveCount(1);
    await expect(page.locator("[data-title-card] [data-series-marker]")).toHaveAttribute("href", "/writing/drift/");

    await page.goto(path("fixture-both-series"));
    await expect(page.locator("[data-title-card]")).toContainText("A post in both series");
    await expect(page.locator("[data-title-card] [data-series-marker]")).toHaveCount(1);
  });

  test("R1 P8 FR-006 shows at most 3 related posts, published only, never the post itself", async ({ page }) => {
    for (const slug of ["fixture-post-02", "fixture-post-05", "every-part"]) {
      await page.goto(path(slug));
      const related = await page
        .locator("[data-related] [data-post-card] h3 a")
        .evaluateAll((links) => links.map((a) => a.getAttribute("href")));
      expect(related.length, slug).toBeLessThanOrEqual(3);
      expect(related, slug).not.toContain(path(slug));
      for (const href of related) {
        expect(href, slug).not.toBe(path("fixture-draft"));
        expect(href, slug).not.toBe(path("all"));
      }
    }
    // fixture-post-02 shares agentic-ai with every other generated post, so it has related posts.
    await page.goto(path("fixture-post-02"));
    expect(await page.locator("[data-related] [data-post-card]").count()).toBeGreaterThan(0);
  });

  test("R1 answers 404 for an unknown slug and for a draft, with the same page", async ({ request }) => {
    const unknown = await request.get(path("no-such-post"));
    const draft = await request.get(path("fixture-draft"));
    expect(unknown.status()).toBe(404);
    expect(draft.status()).toBe(404);
    expect(await draft.text()).toBe(await unknown.text());
  });

  test("R1 the reserved-slug post `all` is not served at its own address: the code route wins", async ({ page }) => {
    const response = await page.goto("/writing/all/");
    expect(response?.status()).toBe(200);
    // The listing, not the post whose slug is `all`.
    expect(await cardHrefs(page)).toEqual(PAGE_1);
    await expect(page.locator("[data-title-card]")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText("This post is unreachable by design");
  });
});

test.describe("lists (R2 to R5)", () => {
  test("R2 L2 the landing page shows the lead, the featured post and the latest posts, newest first", async ({ page }) => {
    const response = await page.goto("/writing/");
    expect(response?.status()).toBe(200);
    expect(await page.locator("[data-lead-story] h2 a").getAttribute("href")).toBe(path("every-part"));
    const featured = await page
      .locator("[data-featured-grid] [data-post-card] h3 a")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    expect(featured).toEqual([path("fixture-post-01")]);
    const latest = await page
      .locator("[data-latest-grid] [data-post-card] h3 a")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    expect(latest).toEqual(paths(["fixture-no-alt", "fixture-both-series", "long-title", "text-only", "fixture-post-02", "fixture-post-03"]));
    const html = await page.content();
    for (const hidden of HIDDEN) expect(html, hidden).not.toContain(`href="${path(hidden)}"`);
    // The reserved-slug post shares /writing/all/ with the listing, which the landing page links to, so it is
    // checked by its title.
    expect(html).not.toContain("A post with a reserved slug");
  });

  test("R3 L1 /writing/all/ lists 12 posts newest first with the pagination landmark and page 1 marked", async ({ page }) => {
    const response = await page.goto("/writing/all/");
    expect(response?.status()).toBe(200);
    expect(await cardHrefs(page)).toEqual(PAGE_1);
    const pages = page.getByRole("navigation", { name: "Pages" });
    await expect(pages).toBeVisible();
    await expect(pages.locator('[aria-current="page"]')).toHaveText("1");
    await expect(pages.getByRole("link", { name: "Next page" })).toHaveAttribute("href", "/writing/all/2/");
  });

  test("R3 L1 /writing/all/2/ lists the rest, marks page 2 and never lists a draft or the reserved-slug post", async ({ page }) => {
    const response = await page.goto("/writing/all/2/");
    expect(response?.status()).toBe(200);
    expect(await cardHrefs(page)).toEqual(PAGE_2);
    const pages = page.getByRole("navigation", { name: "Pages" });
    await expect(pages.locator('[aria-current="page"]')).toHaveText("2");
    await expect(pages.getByRole("link", { name: "Page 1", exact: true })).toHaveAttribute("href", "/writing/all/");
    await expect(pages.getByRole("link", { name: "Next page" })).toHaveCount(0);
    await expect(page.locator("main h1")).toContainText("page 2");
  });

  test("R3 answers 404 for a page past the last, for page 1 with a number and for a non-number", async ({ request }) => {
    for (const address of ["/writing/all/3/", "/writing/all/1/", "/writing/all/0/", "/writing/all/x/"]) {
      expect((await request.get(address)).status(), address).toBe(404);
    }
  });

  test("R4 /writing/drift/ and /writing/convergence/ list the posts in that series, newest first", async ({ page }) => {
    await page.goto("/writing/drift/");
    expect(await cardHrefs(page)).toEqual(paths(["every-part", "fixture-both-series"]));
    await page.goto("/writing/convergence/");
    expect(await cardHrefs(page)).toEqual(paths(["fixture-both-series"]));
    expect((await page.request.get("/writing/drift/2/")).status()).toBe(404);
  });

  test("R5 a topic page lists the posts in that category, newest first, with the reserved-slug post left out", async ({ page }) => {
    // `all` is in fixture-cards too; it must not appear.
    await page.goto("/writing/topics/fixture-cards/");
    expect(await cardHrefs(page)).toEqual(paths(["every-part", "fixture-no-alt", "long-title", "text-only"]));
    await page.goto("/writing/topics/cloud-cost/");
    expect(await cardHrefs(page)).toEqual(paths(["fixture-post-13"]));
  });

  test("R5 a topic with more than 12 posts pages, 12 then 1, with the landmark", async ({ page }) => {
    await page.goto("/writing/topics/agentic-ai/");
    expect(await cardHrefs(page)).toEqual(paths(GENERATED.slice(0, PAGE_SIZE)));
    const pages = page.getByRole("navigation", { name: "Pages" });
    await expect(pages.locator('[aria-current="page"]')).toHaveText("1");
    await page.goto("/writing/topics/agentic-ai/2/");
    expect(await cardHrefs(page)).toEqual(paths(GENERATED.slice(PAGE_SIZE)));
    await expect(page.getByRole("navigation", { name: "Pages" }).locator('[aria-current="page"]')).toHaveText("2");
    expect((await page.request.get("/writing/topics/agentic-ai/3/")).status()).toBe(404);
  });

  test("R5 an unknown topic answers 404", async ({ request }) => {
    expect((await request.get("/writing/topics/no-such-topic/")).status()).toBe(404);
  });

  test("V1 the draft is in no listing", async ({ page }) => {
    for (const address of ["/writing/", "/writing/all/", "/writing/all/2/", "/writing/topics/agentic-ai/", "/writing/topics/agentic-ai/2/"]) {
      await page.goto(address);
      const html = await page.content();
      expect(html, address).not.toContain("fixture-draft");
      expect(html, address).not.toContain("A draft post");
    }
  });
});

test.describe("feed, sitemap, redirect", () => {
  test("R6 FR-007 the feed lists published posts only, with title, address, date and summary", async ({ request }) => {
    const response = await request.get("/writing/rss.xml");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("xml");
    const xml = await response.text();
    expect(xml).toContain("<rss");
    const items = xml.split("<item>").slice(1);
    expect(items).toHaveLength(PUBLISHED.length);
    const link = (slug: string) => `${ORIGIN}${path(slug)}`;
    const textOnly = items.find((item) => item.includes(link("text-only")));
    expect(textOnly, "an item for text-only").toBeDefined();
    expect(textOnly).toContain("A post with no feature image");
    expect(textOnly).toContain("A post used by the fixture site.");
    expect(textOnly).toMatch(/<pubDate>[^<]*2026[^<]*<\/pubDate>/);
    for (const slug of PUBLISHED) expect(xml, slug).toContain(link(slug));
    for (const slug of [...HIDDEN, "all"]) expect(xml, slug).not.toContain(path(slug));
    expect(xml).not.toContain("A draft post");
  });

  test("R6 the served feed is a valid RSS 2.0 feed", async ({ request }) => {
    const response = await request.get("/writing/rss.xml");
    expect(response.status()).toBe(200);
    expect(rssProblems(await response.text())).toEqual([]);
  });

  // FR-016 (slice 9) changes R10, R11 and R12: the sitemap index, the built sitemap and sitemap-writing.xml become
  // one `/sitemap.xml`, and the three old addresses forward to it. Every address the old rows proved listed is
  // still proved listed, here and in chrome-seeded.spec.ts G9.
  test("R10 R11 (FR-016) the old sitemap index, built sitemap and writing sitemap addresses forward to /sitemap.xml", async ({ request }) => {
    for (const address of ["/sitemap-index.xml", "/sitemap-0.xml", "/sitemap-writing.xml"]) {
      const response = await request.get(address, { maxRedirects: 0 });
      expect(response.status(), address).toBe(301);
      expect(new URL(response.headers()["location"]!, "http://localhost:4321").pathname, address).toBe("/sitemap.xml");
    }
  });

  test("R10 FR-026 (FR-016) /sitemap.xml lists the home, About, every listing, series and topic page with page numbers, every published post, the Projects page and every published project, addresses only", async ({
    request,
  }) => {
    const response = await request.get("/sitemap.xml");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("xml");
    const xml = await response.text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]!);
    const expected = [
      "/",
      "/about/",
      "/writing/",
      "/writing/all/",
      "/writing/all/2/",
      "/writing/drift/",
      "/writing/convergence/",
      "/writing/topics/agentic-ai/",
      "/writing/topics/agentic-ai/2/",
      "/writing/topics/compliant-data/",
      "/writing/topics/technology-teams/",
      "/writing/topics/cloud-cost/",
      "/writing/topics/fixture-cards/",
      // Slice 10 (PR4): the Projects page and the eleven published projects.
      "/projects/",
      ...["minimal", "every-part", "every-setting", "fixture-project-01", "fixture-project-02", "fixture-project-03", "fixture-project-04", "retired", "retired-named", "retired-to-draft", "fixture-empty"].map((slug) => `/projects/${slug}/`),
      ...paths(PUBLISHED),
    ]
      .filter((address) => !PANEL_LEFT_OUT.includes(address))
      .map((address) => `${ORIGIN}${address}`);
    // The one sitemap also lists the published pages, so each address the old row listed is present (the exact
    // list is chrome-seeded.spec.ts G9).
    const origin = new URL(locs[0]!).origin;
    for (const address of expected) expect(locs, address).toContain(address.replace(ORIGIN, origin));
    // Addresses only: no last-modified, change-frequency or priority.
    expect(xml).not.toContain("<lastmod>");
    expect(xml).not.toContain("fixture-draft");
  });

  test("R12 (FR-016) /sitemap.xml lists the self-assessment page", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]!).pathname);
    expect(locs).toContain("/interactive/wayfinder/");
  });

  test("R13 FR-031 the old address of a renamed post answers 301 to the new address, with no query string", async ({ request }) => {
    for (const address of ["/writing/fixture-old-address/", "/writing/fixture-old-address/?x=1"]) {
      const response = await request.get(address, { maxRedirects: 0 });
      expect(response.status(), address).toBe(301);
      const target = new URL(response.headers()["location"]!, "http://localhost:4321");
      expect(target.pathname, address).toBe("/writing/text-only/");
      expect(target.search, address).toBe("");
    }
  });
});

test.describe("bodies", () => {
  const BODY_PAGES = [...paths(PUBLISHED)];

  test("B FR-010b no drawn body has a style attribute, an inline script or an on* attribute", async ({ page }) => {
    for (const address of [...BODY_PAGES, "/built-in-blocks/"]) {
      const response = await page.goto(address);
      expect(response?.status(), address).toBe(200);
      const found = await page.evaluate(() => {
        const body = document.querySelector("[data-post-body]") ?? document.querySelector("article");
        if (!body) return { body: false, style: 0, script: 0, handlers: [] as string[] };
        const all = [body, ...body.querySelectorAll("*")];
        return {
          body: true,
          style: all.filter((el) => el.hasAttribute("style")).length,
          script: body.querySelectorAll("script").length,
          handlers: all.flatMap((el) => [...el.attributes].map((a) => a.name).filter((name) => name.startsWith("on"))),
        };
      });
      expect(found.body, `${address} has a body`).toBe(true);
      expect(found.style, `${address} style attributes`).toBe(0);
      expect(found.script, `${address} inline scripts`).toBe(0);
      expect(found.handlers, `${address} event handler attributes`).toEqual([]);
    }
  });

  test("B FR-010a tables sit in a keyboard-reachable region named Table 1, Table 2 in body order, with header cells marked", async ({
    page,
  }) => {
    for (const address of BODY_PAGES) {
      await page.goto(address);
      const regions = await page.locator("[data-post-body] .table-wrapper").evaluateAll((els) =>
        els.map((el) => ({
          role: el.getAttribute("role"),
          label: el.getAttribute("aria-label"),
          tabindex: el.getAttribute("tabindex"),
        })),
      );
      regions.forEach((region, index) => {
        expect(region, `${address} table ${index + 1}`).toEqual({ role: "region", label: `Table ${index + 1}`, tabindex: "0" });
      });
    }
    // built-in-blocks holds one table with a header row of three cells.
    await page.goto(path("built-in-blocks"));
    await expect(page.getByRole("region", { name: "Table 1", exact: true })).toHaveCount(1);
    await expect(page.getByRole("region", { name: "Table 1" }).getByRole("columnheader")).toHaveCount(3);
  });

  test("B FR-013 P5 a feature picture with no alt text draws as alt=\"\", and a post with no picture has no hero", async ({ page }) => {
    await page.goto(path("fixture-no-alt"));
    await expect(page.locator("[data-post-hero] img")).toHaveCount(1);
    await expect(page.locator("[data-post-hero] img")).toHaveAttribute("alt", "");
    await page.goto(path("text-only"));
    await expect(page.locator("[data-post-hero]")).toHaveCount(0);
  });

  // Issue #244. The migration stored some body pictures without a width or height, so EmDash drew the original
  // file. The size comes from the picture's media record, read on the page's own request. A request with no
  // cookies is the one every visitor makes, and EmDash gives it a smaller `locals.emdash` than a signed-in
  // one, so only a test through the real middleware shows whether the lookup works for visitors. The
  // fixture-only /media-record/ route (set up in fixture-seed.setup.ts) holds the record, 2400 x 1200; the
  // post's block names it and has no size. The column caps the width at 1280 (P4). `localhost` is not an
  // allowed image host, so the `/_image` srcset cannot show here (a preview check does).
  test("B #244 an anonymous request draws a body picture stored without a size at its media record's size", async ({ request }) => {
    const response = await request.get(path("fixture-post-11"), { headers: { cookie: "" } });
    expect(response.status()).toBe(200);
    const html = await response.text();
    const tag = /<img\b[^>]*alt="A plain coloured rectangle, stored without a width or height"[^>]*>/.exec(html)?.[0];
    expect(tag, "the body picture is on the page").toBeDefined();
    expect(tag).toMatch(/\swidth="1280"/);
    expect(tag).toMatch(/\sheight="640"/);
  });
});
