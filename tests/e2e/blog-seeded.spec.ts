// The reader-visible behaviour that tests/e2e/blog.spec.ts proved on the real-content server, moved to the
// seeded fixture server (port 4321, project `e2e`; slice 8, T087, FR-028), with fixed expectations and
// fixture slugs as literals (docs/testing.md, "Real content in tests"). Before slice 11 a second server held no posts, so no post case could run there.
//
// What is not here, and why: which posts a listing, the feed or the home page holds, and in what order, is
// tests/e2e/posts-seeded.spec.ts (R1 to R13) and home-about-seeded.spec.ts; the post body's blocks, CSP and
// table region are built-in-blocks.spec.ts and posts-seeded.spec.ts (B rows). The copy button, the code
// caption, the wide and full-width image classes and the syntax-highlight classes belonged to the post
// components Phase 13 deletes (FR-027), and EmDash's renderers replace them.
//
// The seeded posts used here: `every-part` (2099, featured, in the Drift series, with the questions panel,
// updated the next day) and `text-only` (no feature image, no series). Their titles and links are in
// seed/fixtures.json.
import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { FIXTURE_SITE as SETTINGS } from "../helpers/fixture-settings.ts";

const POST = "/writing/every-part/";
const POST_TITLE = "Every part of a post";
const PLAIN_POST = "/writing/text-only/";
const SERIES_NAME = "Drift";
const TOPIC = "/writing/topics/technology-teams/";

// The wording the fixture's Category terms give (seed/fixtures.json), read from the seed so the specs never repeat it.
const FIXTURE_TERMS = new Map(
  (JSON.parse(readFileSync(new URL("../../seed/fixtures.json", import.meta.url), "utf8")) as {
    taxonomies: { name: string; terms?: { slug: string; label: string; description?: string }[] }[];
  }).taxonomies
    .find((taxonomy) => taxonomy.name === "category")!
    .terms!.map((term) => [term.slug, term] as const),
);
const termOf = (slug: string) => FIXTURE_TERMS.get(slug)!;
// technology-teams holds EmDash's automatic label, shown as stored.
const TOPIC_NAME = termOf("technology-teams").label;

const noSidewaysScroll = async (page: Page) => {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
};

test.describe("post page", () => {
  test("shows the update date beside the publication date on an updated post, and not on one never updated", async ({ page }) => {
    await page.goto(POST);
    await expect(page.locator("article time[datetime='2099-01-01']")).toHaveText("January 1, 2099");
    await expect(page.locator("article time[datetime='2099-01-02']")).toHaveText("January 2, 2099");
    await expect(page.locator("[data-title-card]")).toContainText("Updated");
    await page.goto(PLAIN_POST);
    await expect(page.locator("[data-title-card]")).not.toContainText("Updated");
  });

  test("marks Writing as the current section", async ({ page }) => {
    await page.goto(POST);
    await expect(page.locator('#primary-nav-list a[href="/writing/"]')).toHaveAttribute("aria-current", "true");
  });

  test.describe("without scripts", () => {
    test.use({ javaScriptEnabled: false });

    test("shows the title, the body and the footer note", async ({ page }) => {
      await page.goto(POST);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(POST_TITLE);
      await expect(page.locator("[data-post-body]")).toContainText("This post exists only on the fixture site");
      await expect(page.locator(".table-wrapper table").first()).toBeVisible();
      await expect(page.locator("[data-views-note]")).toBeVisible();
    });
  });
});

test.describe("landing page", () => {
  const LANDING = "/writing/";

  test("shows the parts in order: eyebrow and h1, feed link, series lead, lead story, pills, Featured, Latest", async ({ page }) => {
    await page.goto(LANDING);
    const main = page.locator("main");
    await expect(main.locator("h1")).toHaveText("Writing");
    const feed = main.getByRole("link", { name: "Subscribe (RSS)" });
    await expect(feed).toBeVisible();
    await expect(feed).toHaveAttribute("href", "/writing/rss.xml");
    await expect(main.locator("[data-lead-story] h2")).toHaveText(POST_TITLE);
    await expect(main.getByRole("navigation", { name: "Topics" })).toBeVisible();
    await expect(main.getByRole("heading", { level: 2, name: "Featured" })).toBeVisible();
    await expect(main.getByRole("heading", { level: 2, name: "Latest" })).toBeVisible();
    await expect(main.getByRole("link", { name: "All posts" }).first()).toBeVisible();
    const order = await page.evaluate(() => {
      const index = (el: Element | null | undefined) => (el ? Array.from(document.querySelectorAll("*")).indexOf(el) : -1);
      const heading = (text: string) =>
        index(Array.from(document.querySelectorAll("main h2")).find((h) => h.textContent?.trim() === text));
      return [
        index(document.querySelector("main h1")),
        index(document.querySelector('main a[href$="rss.xml"]')),
        index(document.querySelector("[data-series-intro]")),
        index(document.querySelector("[data-lead-story]")),
        index(document.querySelector('main nav[aria-label="Topics"]')),
        heading("Featured"),
        index(document.querySelector("[data-featured-grid]")),
        heading("Latest"),
        index(document.querySelector("[data-latest-grid]")),
      ];
    });
    expect(order.every((n) => n >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  test("opens with a framing lead between the h1 and the lead story, with a link into each series", async ({ page }) => {
    await page.goto(LANDING);
    const intro = page.locator("main [data-series-intro]");
    await expect(intro).toHaveCount(1);
    await expect(intro.getByRole("heading", { level: 2, name: "Drift & Convergence" })).toBeVisible();
    await expect(intro.getByRole("heading", { level: 3 })).toHaveText(["Convergence notes", "Drift"]);
    const headings = await page.locator("main h1, main h2").evaluateAll((els) => els.map((el) => el.textContent?.trim()));
    expect(headings.slice(0, 3)).toEqual(["Writing", "Drift & Convergence", POST_TITLE]);
    // The pill row does not offer the series.
    await expect(page.getByRole("navigation", { name: "Topics" }).getByRole("link", { name: /^(Drift|Convergence notes)$/ })).toHaveCount(0);
  });

  test("reaches each series page from the lead", async ({ page }) => {
    for (const [name, path] of [
      ["Convergence notes", "/writing/convergence/"],
      ["Drift", "/writing/drift/"],
    ] as const) {
      await page.goto(LANDING);
      await page.locator("[data-series-intro]").getByRole("link", { name: `Read ${name}` }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.locator("main h1")).toHaveText(name);
    }
  });

  test("shows no post twice, and every card has its picture or is marked text-only", async ({ page }) => {
    await page.goto(LANDING);
    const hrefs = (selector: string) =>
      page.locator(`${selector} [data-post-card] h3 a`).evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    const featured = await hrefs("[data-featured-grid]");
    const latest = await hrefs("[data-latest-grid]");
    const lead = await page.locator("[data-lead-story] h2 a").getAttribute("href");
    expect(new Set([lead, ...featured, ...latest]).size).toBe(1 + featured.length + latest.length);
    await expect(page.locator("[data-featured-grid] [data-featured-mark]")).toHaveCount(featured.length);
    // The lead story's picture is eager but not high priority: the Convergence series tile is the page's one
    // high-priority image (spec 025).
    await expect(page.locator("[data-lead-story] img")).toHaveAttribute("fetchpriority", "auto");
    await expect(page.locator("[data-lead-story] img")).toHaveAttribute("loading", "eager");
    const cards = page.locator("[data-featured-grid] [data-post-card], [data-latest-grid] [data-post-card]");
    const total = await cards.count();
    expect(total).toBe(featured.length + latest.length);
    expect((await cards.locator("img").count()) + (await page.locator("[data-featured-grid] [data-post-card][data-text-only], [data-latest-grid] [data-post-card][data-text-only]").count())).toBe(total);
    // `text-only` is in Latest and has no picture.
    await expect(page.locator(`[data-latest-grid] [data-post-card][data-text-only]:has(a[href="${PLAIN_POST}"])`)).toHaveCount(1);
  });

  test("advertises the feed in the head, and has its own title, description and canonical address", async ({ page }) => {
    await page.goto(LANDING);
    await expect(page.locator('head link[rel="alternate"][type="application/rss+xml"]')).toHaveAttribute("href", /\/writing\/rss\.xml$/);
    expect(await page.title()).toBe(`Writing · ${SETTINGS.name}`);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /compliant data/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/writing\/$/);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "website");
    // The site's default sharing image (a feature image is for posts only).
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /og-default\.png$/);
  });

  test("links each pill to its topic page and offers every topic, with All posts last", async ({ page }) => {
    await page.goto(LANDING);
    const links = page.locator('main nav[aria-label="Topics"] a');
    // Plain topics with a published post, most posts first then label A to Z, then All posts; fixture-empty has no post and healthcare-leadership no term.
    const hrefs = await links.evaluateAll((els) => els.map((a) => a.getAttribute("href")));
    expect(hrefs).toEqual([...["agentic-ai", "compliant-data", "technology-teams", "fixture-cards", "cloud-cost"].map((id) => `/writing/topics/${id}/`), "/writing/all/"]);
    await Promise.all([page.waitForURL(`**${hrefs[0]}`), links.first().click()]);
  });

  test("marks Writing as the current page", async ({ page }) => {
    await page.goto(LANDING);
    await expect(page.locator('#primary-nav-list a[href="/writing/"]')).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#primary-nav-list a[aria-current]")).toHaveCount(1);
  });

  test("does not scroll sideways at 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(LANDING);
    await noSidewaysScroll(page);
  });
});

test.describe("all posts page", () => {
  test("shows the h1 and the pill row, advertises the feed and keeps Writing current", async ({ page }) => {
    await page.goto("/writing/all/");
    await expect(page.locator("main h1")).toHaveText("All posts");
    await expect(page.locator("main").getByRole("navigation", { name: "Topics" })).toBeVisible();
    await expect(page.locator('head link[rel="alternate"][type="application/rss+xml"]')).toHaveAttribute("href", /\/writing\/rss\.xml$/);
    expect(await page.title()).toBe(`All posts · ${SETTINGS.name}`);
    await expect(page.locator('#primary-nav-list a[href="/writing/"]')).toHaveAttribute("aria-current", "true");
  });

  test("offers the same pills, in the same order, as the landing page", async ({ page }) => {
    await page.goto("/writing/all/");
    const hrefs = await page.locator('main nav[aria-label="Topics"] a').evaluateAll((els) => els.map((a) => a.getAttribute("href")));
    expect(hrefs).toEqual([...["agentic-ai", "compliant-data", "technology-teams", "fixture-cards", "cloud-cost"].map((id) => `/writing/topics/${id}/`), "/writing/all/"]);
  });

  test("does not scroll sideways at 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/writing/all/");
    await noSidewaysScroll(page);
  });

  test("reaches a topic page from a pill on a card", async ({ page }) => {
    await page.goto("/writing/all/");
    await page.locator(`main [data-post-card] a[data-topic-pill][href="${TOPIC}"]`).first().click();
    await page.waitForURL(`**${TOPIC}`);
    await expect(page.locator("main h1")).toHaveText(TOPIC_NAME);
  });
});

test.describe("topic page", () => {
  test("opens with a banner and h1, then the topic's posts, with no pill row", async ({ page }) => {
    await page.goto(TOPIC);
    const main = page.locator("main");
    await expect(main.locator("[data-topic-banner]")).toBeVisible();
    await expect(main.locator("h1")).toHaveText(TOPIC_NAME);
    await expect(main.getByRole("navigation", { name: "Topics" })).toHaveCount(0);
    await expect(main.locator("[data-post-card]").first()).toBeVisible();
    expect(await page.title()).toBe(`${TOPIC_NAME} · ${SETTINGS.name}`);
  });
});

test.describe("a topic with a term and no posts", () => {
  test("fixture-empty answers 200 with the empty message and is not in the pill row", async ({ page }) => {
    const response = await page.goto("/writing/topics/fixture-empty/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("main")).toContainText("There are no posts on this topic yet.");
    await page.goto("/writing/");
    await expect(page.locator('main nav[aria-label="Topics"] a[href="/writing/topics/fixture-empty/"]')).toHaveCount(0);
  });
});

test.describe("share", () => {
  test("shows the Share button and calls navigator.share with the title and address", async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { shared: unknown[] }).shared = [];
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: (data: unknown) => {
          (window as unknown as { shared: unknown[] }).shared.push(data);
          return Promise.resolve();
        },
      });
    });
    await page.goto(POST);
    const button = page.locator("[data-share]").getByRole("button", { name: "Share", exact: true });
    await expect(button).toBeVisible();
    await button.click();
    const shared = await page.evaluate(() => (window as unknown as { shared: unknown[] }).shared);
    const canonical = await page.locator("link[rel=canonical]").getAttribute("href");
    expect(canonical).toMatch(new RegExp(`${POST}$`));
    expect(shared).toEqual([{ title: POST_TITLE, url: canonical }]);
  });

  test("showing the button moves no other content", async ({ browser }) => {
    const shown = await browser.newPage();
    await shown.addInitScript(() => {
      Object.defineProperty(navigator, "share", { configurable: true, value: () => Promise.resolve() });
    });
    await shown.goto(`http://localhost:4321${POST}`);
    await shown.locator("[data-share] button").waitFor({ state: "visible" });
    const hidden = await browser.newPage();
    await hidden.addInitScript(() => {
      Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    });
    await hidden.goto(`http://localhost:4321${POST}`);
    await expect(hidden.locator("[data-share] button")).toBeHidden();
    for (const selector of ["[data-share] a", "[data-related]"]) {
      expect((await shown.locator(selector).first().boundingBox())!.y).toBe((await hidden.locator(selector).first().boundingBox())!.y);
    }
    await shown.close();
    await hidden.close();
  });

  test("has no button without navigator.share, and the plain links work", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    });
    await page.goto(POST);
    const share = page.locator("[data-share]");
    await expect(share.getByRole("heading", { level: 2, name: "Share this post" })).toBeVisible();
    await expect(share.getByRole("button")).toBeHidden();
    const canonical = await page.locator("link[rel=canonical]").getAttribute("href");
    await expect(share.getByRole("link", { name: "Share on LinkedIn" })).toHaveAttribute(
      "href",
      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(canonical!)}`,
    );
    await expect(share.getByRole("link", { name: "Share by email" })).toHaveAttribute(
      "href",
      /^mailto:\?subject=Every%20part%20of%20a%20post&body=https%3A%2F%2F/,
    );
  });

  test("A8: the writing link on a series post lands on that series page", async ({ page }) => {
    await page.goto(POST);
    const link = page.locator("[data-author-card] ul a").first();
    await expect(link).toHaveText(`More in ${SERIES_NAME}`);
    await link.click();
    await expect(page).toHaveURL(/\/writing\/drift\/$/);
    await expect(page.locator("main h1")).toHaveText(SERIES_NAME);
  });

  for (const width of [320, 375, 767]) {
    test(`A10: the post page does not scroll sideways at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(POST);
      await noSidewaysScroll(page);
    });
  }

  test.describe("without scripts", () => {
    test.use({ javaScriptEnabled: false });

    test("shows the LinkedIn and email links and no Share button", async ({ page }) => {
      await page.goto(PLAIN_POST);
      const share = page.locator("[data-share]");
      await expect(share.getByRole("link", { name: "Share on LinkedIn" })).toBeVisible();
      await expect(share.getByRole("link", { name: "Share by email" })).toBeVisible();
      await expect(share.getByRole("button")).toBeHidden();
    });

    test("F11: the whole footer block is present and the Share button is out of the tab order", async ({ page }) => {
      await page.goto(POST);
      const footer = page.locator("[data-post-footer]");
      await expect(footer.getByRole("heading", { level: 2, name: /^Written by / })).toBeVisible();
      await expect(footer.getByRole("heading", { level: 2, name: "Share this post" })).toBeVisible();
      await expect(footer.locator("img")).toHaveAttribute("alt", /.+/);
      await expect(footer.locator("[data-author-card] p:not([data-views-note], [data-views-note] p)")).toHaveCount(2);
      await expect(footer.locator("[data-author-card] ul a")).toHaveCount(3);
      await expect(footer.locator("[data-views-note]")).toBeVisible();
      await expect(footer.locator("[data-share] a")).toHaveCount(2);
      await expect(footer.locator("[data-share] button")).toBeHidden();
    });
  });
});

test.describe("views note caption (specs/045 F9)", () => {
  test("F9: the views note appears once", async ({ page }) => {
    await page.goto(POST);
    await expect(page.locator("[data-views-note]")).toHaveCount(1);
  });
});

test.describe("post footer order", () => {
  test("F2: orders the author part, the views note, the share part and then the related posts", async ({ page }) => {
    await page.goto(POST);
    const top = async (selector: string) => (await page.locator(selector).boundingBox())!.y;
    const author = await top("[data-author-card]");
    const views = await top("[data-views-note]");
    const share = await top("[data-share]");
    const related = await top("[data-related]");
    expect(views).toBeGreaterThan(author);
    expect(share).toBeGreaterThan(views);
    expect(related).toBeGreaterThan(share);
  });
});

test.describe("feed", () => {
  test("serves /writing/rss.xml as well-formed XML with an XML content type", async ({ page, request }) => {
    const response = await request.get("/writing/rss.xml");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/^application\/(rss\+)?xml/);
    const xml = await response.text();
    await page.goto("/writing/");
    const parsed = await page.evaluate((text) => {
      const doc = new DOMParser().parseFromString(text, "application/xml");
      return {
        error: doc.querySelector("parsererror")?.textContent ?? null,
        root: doc.documentElement.nodeName,
        version: doc.documentElement.getAttribute("version"),
        title: doc.querySelector("channel > title")?.textContent ?? null,
      };
    }, xml);
    expect(parsed).toEqual({ error: null, root: "rss", version: "2.0", title: "Drift & Convergence" });
  });

  for (const path of ["/writing/", "/writing/all/", TOPIC, POST, "/writing/drift/"]) {
    test(`advertises the feed in the head of ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('head link[rel="alternate"][type="application/rss+xml"]')).toHaveAttribute("href", /\/writing\/rss\.xml$/);
    });
  }
});

test("reaches the newest post in 2 selections from Home (SC-001)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: POST_TITLE }).first().click();
  await expect(page).toHaveURL(new RegExp(`${POST}$`));
});

test.describe("series pages", () => {
  const SERIES = [
    { id: "drift", name: "Drift", other: "Convergence notes", otherPath: "/writing/convergence/" },
    { id: "convergence", name: "Convergence notes", other: "Drift", otherPath: "/writing/drift/" },
  ] as const;
  for (const series of SERIES) {
    const path = `/writing/${series.id}/`;

    test(`${series.id}: shows the banner and h1, no pill row, and its own title and canonical address`, async ({ page }) => {
      await page.goto(path);
      const main = page.locator("main");
      await expect(main.locator(`[data-series-banner="${series.id}"]`)).toBeVisible();
      await expect(main.locator("h1")).toHaveText(series.name);
      await expect(main.getByRole("navigation", { name: "Topics" })).toHaveCount(0);
      expect(await page.title()).toBe(`${series.name} · ${SETTINGS.name}`);
      await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", new RegExp(`${path}$`));
    });

    test(`${series.id}: the other-series link and the All writing link work`, async ({ page }) => {
      await page.goto(path);
      const banner = page.locator(`[data-series-banner="${series.id}"]`);
      await banner.getByRole("link", { name: `Read ${series.other}` }).click();
      await expect(page).toHaveURL(new RegExp(`${series.otherPath}$`));
      await page.goto(path);
      await banner.getByRole("link", { name: "All writing" }).click();
      await expect(page).toHaveURL(/\/writing\/$/);
    });
  }

  test("page 1, a page past the last, a non-number and a word that is no series answer the not-found page with status 404", async ({ page }) => {
    for (const path of ["/writing/drift/1/", "/writing/drift/99/", "/writing/drift/x/", "/writing/convergence/1/", "/writing/nonsense/2/"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
    }
  });
});

test.describe("series markers", () => {
  // Posts in a series carry a "Series: ..." marker; `text-only` has none.
  const listings = [
    ["the landing page", "/writing/"],
    ["/writing/all/", "/writing/all/"],
    ["a topic page", "/writing/topics/fixture-cards/"],
    ["a series page", "/writing/drift/"],
    ["the home page's Recent writing", "/"],
  ] as const;
  for (const [name, path] of listings) {
    test(`${name} shows markers on tagged cards`, async ({ page }) => {
      await page.goto(path);
      const markers = page.locator("[data-series-marker]");
      expect(await markers.count()).toBeGreaterThan(0);
      for (const text of await markers.allInnerTexts()) expect(text).toMatch(/^Series: (Drift|Convergence)$/);
      const untagged = page.locator("[data-post-card], [data-lead-story]").filter({ has: page.locator(`a[href="${PLAIN_POST}"]`) });
      for (let i = 0; i < (await untagged.count()); i += 1) {
        await expect(untagged.nth(i).locator("[data-series-marker]")).toHaveCount(0);
      }
    });
  }

  test("the marker comes first in a card's topic list", async ({ page }) => {
    await page.goto("/writing/drift/");
    const card = page.locator("[data-post-card]").filter({ has: page.locator(`a[href="${POST}"]`) });
    await expect(card.locator('ul[aria-label="Topics"] a').first()).toHaveText(`Series: ${SERIES_NAME}`);
  });

  test("a tagged post header shows a marker that links to the series page", async ({ page }) => {
    await page.goto(POST);
    const link = page.locator("[data-series-marker]", { hasText: `Series: ${SERIES_NAME}` }).first();
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/\/writing\/drift\/$/);
  });

  test("an untagged post header has no marker", async ({ page }) => {
    await page.goto(PLAIN_POST);
    // Related posts below the post may carry markers; the header (everything outside them) has none.
    const all = await page.locator("[data-series-marker]").count();
    const inRelated = await page.locator("[data-related] [data-series-marker]").count();
    expect(all - inRelated).toBe(0);
  });

  test("related posts show a marker on posts in a series and none on the others", async ({ page }) => {
    await page.goto(PLAIN_POST);
    const cards = page.locator("[data-related] [data-post-card]");
    expect(await cards.count()).toBeGreaterThan(0);
    for (let i = 0; i < (await cards.count()); i += 1) {
      const card = cards.nth(i);
      const href = await card.locator("h3 a").getAttribute("href");
      const tagged = href === POST || href === "/writing/fixture-both-series/";
      await expect(card.locator("[data-series-marker]")).toHaveCount(tagged ? 1 : 0);
    }
  });
});

test.describe("topic wording from the Category terms (spec 062)", () => {
  test("the Convergence series page draws the term's name and description in h1, title and meta description", async ({ page }) => {
    const { label, description } = termOf("convergence");
    await page.goto("/writing/convergence/");
    await expect(page.locator("main h1")).toHaveText(label);
    expect(await page.title()).toBe(`${label} · ${SETTINGS.name}`);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", description!);
  });

  test("the writing landing draws the term's name in the series intro and the other series' banner link", async ({ page }) => {
    const { label, description } = termOf("convergence");
    await page.goto("/writing/");
    const item = page.locator('[data-series-intro-item="convergence"]');
    await expect(item.getByRole("heading", { level: 3 })).toHaveText(label);
    await expect(item).toContainText(description!);
    await expect(item.getByRole("link", { name: `Read ${label}` })).toHaveAttribute("href", "/writing/convergence/");
    await page.goto("/writing/drift/");
    await expect(page.locator('[data-series-banner="drift"]').getByRole("link", { name: `Read ${label}` })).toHaveAttribute("href", "/writing/convergence/");
  });

  test("the home Recent writing names the series with the term's name", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-recent-writing]").getByRole("link", { name: termOf("convergence").label, exact: true })).toHaveAttribute("href", "/writing/convergence/");
  });

  test("a post's series marker and More in link read the Drift term (unedited here, so the label equals today's name; this checks wiring only)", async ({ page }) => {
    await page.goto(POST);
    await expect(page.locator("[data-series-marker]").first()).toHaveText(`Series: ${termOf("drift").label}`);
    await expect(page.getByRole("link", { name: `More in ${termOf("drift").label}` })).toBeVisible();
  });

  test("a controlled topic draws its edited name and description, with & escaped, on its page and as a post pill", async ({ page }) => {
    const { label, description } = termOf("compliant-data");
    await page.goto("/writing/topics/compliant-data/");
    await expect(page.locator("main h1")).toHaveText(label);
    expect(await page.title()).toBe(`${label} · ${SETTINGS.name}`);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", description!);
    await expect(page.locator("main [data-topic-banner]")).toContainText(description!);
    await page.goto(POST);
    await expect(page.locator('[data-title-card] [data-topic-pill][href="/writing/topics/compliant-data/"]')).toHaveText(label);
    const html = await (await page.request.get("/writing/topics/compliant-data/")).text();
    expect(html).toContain(label.replace(/&/g, "&amp;"));
    expect(html).not.toContain(label);
  });

  test("a free-form topic with an edited term draws its name and description", async ({ page }) => {
    const { label, description } = termOf("cloud-cost");
    await page.goto("/writing/topics/cloud-cost/");
    await expect(page.locator("main h1")).toHaveText(label);
    await expect(page.locator("main [data-topic-banner]")).toContainText(description!);
  });

  test("agentic-ai shows its term's name and description as stored", async ({ page }) => {
    const { label, description } = termOf("agentic-ai");
    expect(label).toBe("Agentic AI in legacy environments");
    await page.goto("/writing/topics/agentic-ai/");
    await expect(page.locator("main h1")).toHaveText(label);
    await expect(page.locator("main [data-topic-banner]")).toContainText(description!);
  });

  test("technology-teams shows its automatic label as stored, with no banner paragraph and a generated meta description", async ({ page }) => {
    await page.goto("/writing/topics/technology-teams/");
    await expect(page.locator("main h1")).toHaveText("Technology Teams");
    await expect(page.locator("main [data-topic-banner] p")).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", "Posts on technology teams.");
  });

  test("fixture-cards shows its automatic label as stored", async ({ page }) => {
    await page.goto("/writing/topics/fixture-cards/");
    await expect(page.locator("main h1")).toHaveText("Fixture Cards");
  });

  test("healthcare-leadership has no term: its address is not a topic and answers 404", async ({ page }) => {
    expect(FIXTURE_TERMS.has("healthcare-leadership")).toBe(false);
    const response = await page.goto("/writing/topics/healthcare-leadership/");
    expect(response?.status()).toBe(404);
  });

  test("healthcare-leadership has no term: no pill row and no post shows it", async ({ page }) => {
    const href = "/writing/topics/healthcare-leadership/";
    for (const path of ["/writing/", "/writing/all/", POST]) {
      await page.goto(path);
      await expect(page.locator(`[data-topic-pill][href="${href}"]`)).toHaveCount(0);
    }
    await expect(page.locator(`a[href="${href}"]`)).toHaveCount(0);
  });
});
