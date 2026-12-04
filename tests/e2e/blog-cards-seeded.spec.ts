// Blog cases checked on the fixture site (port 4322, playwright.config.ts project `sections`;
// scripts/build-fixture-site.ts). The fixture site holds fixture posts only, 16 in all: three
// fixture posts from tests/fixtures/posts/valid/: text-only.mdx, a post with no feature image
// (healthcare-leadership, technology-teams, fixture-cards), long-title.mdx, a post
// whose title is very long and holds an unbroken word (technology-teams, fixture-cards), and
// every-part.mdx, a featured post that shows every part of the post template (2099-01-01, so it
// is always the lead; drift, compliant-data, healthcare-leadership, fixture-cards). It also holds
// 13 generated posts, fixture-post-01 to -13, all on agentic-ai: fixture-post-01 is dated
// 2026-06-30 and featured, and posts 02 to 13 run 2026-06-29 back to 2026-06-18. With no real
// post in the build, the lead, Featured, Latest and Recent writing are fixed lists, asserted
// literally below and checked against the selection rules, and every check runs unconditionally.
// Where the real content guarantees live: the landing page over real posts (no post twice, parts in
// order) is blog.spec.ts "landing page", Recent writing over real posts is blog.spec.ts "home page
// recent writing (US7)", and the selection rules are tests/unit/content/post-order.test.ts (all
// port 4321 or unit).
// Card, title-card, series-tile, series-banner and topic-page cases checked on the seeded fixture server (port
// 4322, playwright.config.ts project `sections`; seed/fixtures.json). Renamed from blog-fixtures.spec.ts and
// rewritten with fixed expectations and fixture slugs as literals (slice 8, T087, FR-028): the old file derived
// its lists from the post files. The seed holds 19 listed posts: every-part (2099, featured, in Drift),
// fixture-no-alt, fixture-both-series, long-title (a very long title with an unbroken word), text-only (no
// feature picture), fixture-post-01 (featured) to -13 (all on agentic-ai; the last also on the free-form
// topic cloud-cost), and built-in-blocks. Which posts each listing holds is posts-seeded.spec.ts (R2 to R5) and
// home-about-seeded.spec.ts (L3); this file keeps the layout and interaction cases.
// Not here: the "card images at phone width pick the 400w file" case. The seeded pictures are not resized on
// this server (the image endpoint refuses its host), so cards have no srcset to choose from; the widths the
// card asks for are tests/component/post/PostCard.test.ts.
import { test, expect, type Page } from "@playwright/test";

const LANDING = "/writing/";
const TEXT_ONLY = "/writing/text-only/";
const LONG_TITLE = "/writing/long-title/";
const LONG_TITLE_START = "A very long title that keeps going to check wrapping";
const LEAD = "/writing/every-part/";
const FIXTURE_CARDS = "/writing/topics/fixture-cards/";

const noSidewaysScroll = async (page: Page, what: string) => {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, what).toBeLessThanOrEqual(clientWidth);
};

test.describe("landing page on the fixture site", () => {
  test("shows the text-only post as a card with no image and no empty picture box", async ({ page }) => {
    await page.goto(LANDING);
    const textOnly = page.locator(`[data-post-card]:has(a[href="${TEXT_ONLY}"])`);
    await expect(textOnly).toHaveCount(1);
    await expect(textOnly).toHaveAttribute("data-text-only", /.*/);
    await expect(textOnly.locator("img")).toHaveCount(0);
  });
});

test.describe("fixture-only topic page", () => {
  // Only the three fixture-owned posts carry fixture-cards, so they are always on its one page.
  test("shows the text-only post as a card with no image and no empty picture box", async ({ page }) => {
    await page.goto(FIXTURE_CARDS);
    const textOnly = page.locator(`[data-post-card]:has(a[href="${TEXT_ONLY}"])`);
    await expect(textOnly).toHaveCount(1);
    await expect(textOnly).toHaveAttribute("data-text-only", /.*/);
    await expect(textOnly.locator("img")).toHaveCount(0);
  });
});

test.describe("post with no feature image", () => {
  test("shows the title card without a picture or an update date and shares the default image", async ({ page }) => {
    await page.goto(TEXT_ONLY);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("A post with no feature image");
    // No hero figure and no picture in the title card or the body (the related-post cards below may have some).
    await expect(page.locator("[data-post-hero]")).toHaveCount(0);
    await expect(page.locator("[data-title-card] img, [data-post-body] img")).toHaveCount(0);
    await expect(page.locator("[data-title-card]")).not.toContainText("Updated");
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/og-default\.png$/);
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute("content", /\S/);
  });
});

test.describe("very long title", () => {
  test("wraps without sideways scrolling at 320 px on every page that shows it", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    // long-title is on the fixture-cards topic, the landing's Latest grid, the first page of all posts
    // and the first page of technology-teams, so each is checked (the home page lists the newest three,
    // which do not include it).
    const pages: Array<readonly [string, string]> = [
      [FIXTURE_CARDS, "h2"],
      [LONG_TITLE, "h1"],
      [LANDING, "h3"],
      ["/writing/all/", "h2"],
      ["/writing/topics/technology-teams/", "h2"],
    ];
    for (const [path, heading] of pages) {
      await page.goto(path);
      await expect(page.locator(heading, { hasText: LONG_TITLE_START }).first(), path).toBeVisible();
      await noSidewaysScroll(page, path);
    }
  });
});

// The oldest generated post, fixture-post-13, also carries the free-form topic `cloud-cost`
// (seed/fixtures.json). The empty series page needs a database with no posts, so it is checked on the 4321
// server in blog-fixture.a11y.spec.ts.
test.describe("free-form topic page on the fixture site", () => {
  test("renders a plain banner and a listing of the posts that name the topic", async ({ page }) => {
    await page.goto("/writing/topics/cloud-cost/");
    const main = page.locator("main");
    await expect(main.locator("[data-topic-banner]")).toBeVisible();
    await expect(main.locator("h1")).toHaveText("Cloud cost");
    await expect(main.getByRole("navigation", { name: "Topics" })).toHaveCount(0);
    const hrefs = await main
      .locator("[data-post-card] h2 a")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    expect(hrefs).toEqual(["/writing/fixture-post-13/"]);
    expect(await page.title()).toBe("Cloud cost · Don Coleman");
  });

  test("reaches the page from the neutral pill on the post's card", async ({ page }) => {
    // fixture-post-13 is the 18th of the 19 listed posts, so it is on page 2 of 12.
    await page.goto("/writing/all/2/");
    const pill = page.locator("main [data-post-card] a[data-topic-pill][data-free-form]");
    await expect(pill).toHaveText("Cloud cost");
    await pill.click();
    await expect(page).toHaveURL(/\/writing\/topics\/cloud-cost\/$/);
  });
});

test.describe("series lead on the fixture site", () => {
  // The lead links both series, whatever posts each holds.
  test("links both series", async ({ page }) => {
    await page.goto(LANDING);
    const lead = page.locator("[data-series-intro]");
    await expect(lead.getByRole("link", { name: "Read Convergence" })).toHaveAttribute("href", "/writing/convergence/");
    await expect(lead.getByRole("link", { name: "Read Drift" })).toHaveAttribute("href", "/writing/drift/");
  });
});

// Series tile images on /writing/ (specs/025-topic-images contracts/series-cards.md section 1;
// FR-002, FR-005, FR-016). Only a browser shows rendered size, alignment and text fit.
const addTextSpacing = (page: Page) =>
  // The page's CSP blocks an inline <style>, so the WCAG 1.4.12 overrides go in as a constructed stylesheet.
  page.evaluate(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
      p { margin-bottom: 2em !important; }`);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  });

test.describe("series tile images on the fixture site", () => {
  const TILES = "[data-series-intro-item]";
  const SIZES = [
    { name: "phone 390", width: 390, height: 844 },
    { name: "tablet 800", width: 800, height: 900 },
    { name: "desktop 1280", width: 1280, height: 900 },
  ];

  for (const size of SIZES) {
    test(`each tile image spans the tile and is 2:1 at ${size.name}`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto(LANDING);
      const tiles = page.locator(TILES);
      await expect(tiles).toHaveCount(2);
      const boxes = await tiles.evaluateAll((els) =>
        els.map((el) => {
          const tile = el.getBoundingClientRect();
          const image = el.querySelector("img")!.getBoundingClientRect();
          const style = getComputedStyle(el);
          const inner = tile.width - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth);
          return { tile: { top: tile.top, height: tile.height }, image: { top: image.top, width: image.width, height: image.height }, inner };
        }),
      );
      for (const box of boxes) {
        expect(Math.abs(box.image.width - box.inner)).toBeLessThanOrEqual(1);
        expect(Math.abs(box.image.height - box.image.width / 2)).toBeLessThanOrEqual(1);
      }
      if (size.width >= 768) {
        // Side by side: equal tile height, images aligned at the top.
        expect(Math.abs(boxes[0]!.tile.top - boxes[1]!.tile.top)).toBeLessThanOrEqual(1);
        expect(Math.abs(boxes[0]!.tile.height - boxes[1]!.tile.height)).toBeLessThanOrEqual(1);
        expect(Math.abs(boxes[0]!.image.top - boxes[1]!.image.top)).toBeLessThanOrEqual(1);
      }
    });
  }

  for (const width of [320, 640]) {
    test(`grows to fit its text with WCAG 1.4.12 spacing at ${width}px, focus ring inside the tile`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(LANDING);
      await addTextSpacing(page);
      const fits = await page.locator(TILES).evaluateAll((els) =>
        els.map((el) => {
          const tile = el.getBoundingClientRect();
          const image = el.querySelector("img")!.getBoundingClientRect();
          const text = el.querySelector("div")!.getBoundingClientRect();
          const last = [...el.querySelectorAll("div *")].reduce((max, child) => Math.max(max, child.getBoundingClientRect().bottom), 0);
          return { textTop: text.top, imageBottom: image.bottom, textBottom: last, tileBottom: tile.bottom };
        }),
      );
      for (const fit of fits) {
        expect(fit.textTop).toBeGreaterThanOrEqual(fit.imageBottom - 1);
        expect(fit.textBottom).toBeLessThanOrEqual(fit.tileBottom + 1);
      }
      for (const name of ["Read Convergence", "Read Drift"]) {
        const link = page.getByRole("link", { name });
        await link.focus();
        const inside = await link.evaluate((el) => {
          const tile = el.closest("[data-series-intro-item]")!.getBoundingClientRect();
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          const reach = parseFloat(style.outlineWidth) + Math.max(0, parseFloat(style.outlineOffset));
          return rect.left - reach >= tile.left && rect.right + reach <= tile.right && rect.bottom + reach <= tile.bottom && rect.top - reach >= tile.top;
        });
        expect(inside, `${name} focus indicator`).toBe(true);
      }
    });
  }

  test("only the series tiles carry a series image", async ({ page }) => {
    await page.goto(LANDING);
    await expect(page.locator("[data-series-image]")).toHaveCount(2);
    await expect(page.locator(`${TILES} [data-series-image]`)).toHaveCount(2);
    for (const outside of ["[data-topic-pill]", "[data-lead-story]", "[data-post-card]"]) {
      await expect(page.locator(`${outside} [data-series-image]`), outside).toHaveCount(0);
    }
  });
});

test.describe("series banner strip on the fixture site", () => {
  const BANNER = "[data-series-banner]";

  for (const width of [320, 390, 1280]) {
    test(`the strip is joined flush on top of the banner and 4:1 at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/writing/drift/");
      const m = await page.locator(BANNER).evaluate((el) => {
        const header = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        const img = el.querySelector("img")!.getBoundingClientRect();
        const text = el.querySelector("img ~ div")!.getBoundingClientRect();
        return {
          inner: header.width - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth),
          img: { width: img.width, height: img.height, bottom: img.bottom },
          textTop: text.top,
          radii: [style.borderTopLeftRadius, style.borderTopRightRadius],
          overflow: style.overflow,
        };
      });
      expect(Math.abs(m.img.width - m.inner)).toBeLessThanOrEqual(1);
      expect(Math.abs(m.img.height - m.img.width / 4)).toBeLessThanOrEqual(1);
      expect(Math.abs(m.img.bottom - m.textTop)).toBeLessThanOrEqual(1);
      expect(m.radii).toEqual(["12px", "12px"]);
      expect(m.overflow).toBe("hidden");
    });
  }

  for (const width of [320, 640]) {
    test(`grows to fit its text with WCAG 1.4.12 spacing at ${width}px, focus rings inside the header`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/writing/drift/");
      await addTextSpacing(page);
      const fit = await page.locator(BANNER).evaluate((el) => {
        const header = el.getBoundingClientRect();
        const text = el.querySelector("img ~ div")!;
        const last = [...text.querySelectorAll("*")].reduce((max, child) => Math.max(max, child.getBoundingClientRect().bottom), 0);
        return { textBottom: last, headerBottom: header.bottom };
      });
      expect(fit.textBottom).toBeLessThanOrEqual(fit.headerBottom + 1);
      for (const name of ["Read Convergence", "All writing"]) {
        const link = page.locator(BANNER).getByRole("link", { name });
        await link.focus();
        const inside = await link.evaluate((el) => {
          const header = el.closest("[data-series-banner]")!.getBoundingClientRect();
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          const reach = parseFloat(style.outlineWidth) + Math.max(0, parseFloat(style.outlineOffset));
          return rect.left - reach >= header.left && rect.right + reach <= header.right && rect.bottom + reach <= header.bottom && rect.top - reach >= header.top;
        });
        expect(inside, `${name} focus indicator`).toBe(true);
      }
    });
  }
});

test.describe("title card width", () => {
  const edges = (page: Page, selector: string) =>
    page.locator(selector).first().evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right };
    });

  for (const width of [768, 1024, 1280, 1440]) {
    test(`matches the feature image at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(LEAD);
      const card = await edges(page, "[data-title-card]");
      const hero = await edges(page, "[data-post-hero] img");
      expect(Math.abs(card.left - hero.left)).toBeLessThanOrEqual(1);
      expect(Math.abs(card.right - hero.right)).toBeLessThanOrEqual(1);
    });
  }

  test("fills the article when there is no feature image", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(TEXT_ONLY);
    const card = await edges(page, "[data-title-card]");
    const article = await edges(page, "#main > article");
    expect(Math.abs(card.left - article.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(card.right - article.right)).toBeLessThanOrEqual(1);
  });
});

// Full-card click, focus outline and hover feedback on post cards (spec 049).
const CARD_IMAGE = "/writing/fixture-post-02/";
const cardFor = (page: Page, selector: string, href: string) =>
  page.locator(selector).filter({ has: page.locator(`a[data-post-link][href="${href}"]`) }).first();

/** The href of the link at a point of the card, found by hit-testing, or null for none. */
const hitHref = (page: Page, card: ReturnType<Page["locator"]>, where: string) =>
  card.evaluate((el, target) => {
    const box = el.getBoundingClientRect();
    const rect = (sel: string) => el.querySelector(sel)?.getBoundingClientRect();
    const mid = (r: DOMRect | undefined) => (r ? [r.left + r.width / 2, r.top + r.height / 2] : [NaN, NaN]);
    const [x, y] =
      target === "image"
        ? mid(rect("img"))
        : target === "summary"
          ? mid(rect("p"))
          : target === "date"
            ? mid(rect("time"))
            : [box.right - 6, box.top + box.height / 2];
    return document.elementFromPoint(x!, y!)?.closest("a")?.getAttribute("href") ?? null;
  }, where);

test.describe("full-card click on the fixture site", () => {
  test.use({ viewport: { width: 1280, height: 900 } });
  const CASES = [
    { name: "lead story", selector: "[data-lead-story]", href: LEAD, parts: ["image", "summary", "date", "empty"] },
    { name: "image card", selector: "[data-post-card]", href: CARD_IMAGE, parts: ["image", "summary", "date", "empty"] },
    { name: "text-only card", selector: "[data-post-card]", href: TEXT_ONLY, parts: ["summary", "date", "empty"] },
  ];
  for (const { name, selector, href, parts } of CASES) {
    test(`the ${name} opens the post from ${parts.join(", ")}`, async ({ page }) => {
      await page.goto(LANDING);
      const card = cardFor(page, selector, href);
      await card.scrollIntoViewIfNeeded();
      for (const part of parts) expect(await hitHref(page, card, part), part).toBe(href);
    });
  }

  test("a real click on the card image opens the post", async ({ page }) => {
    await page.goto(LANDING);
    const card = cardFor(page, "[data-post-card]", CARD_IMAGE);
    await card.scrollIntoViewIfNeeded();
    // The link overlay covers the image, so click the image's position rather than the element.
    const box = (await card.locator("img").boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page).toHaveURL(new RegExp(`${CARD_IMAGE}$`));
  });

  test("a topic pill and a series marker open their own page, not the post", async ({ page }) => {
    await page.goto(LANDING);
    const lead = page.locator("[data-lead-story]");
    await lead.locator("[data-topic-pill]").first().click();
    await expect(page).toHaveURL(/\/writing\/topics\//);
    await page.goto(LANDING);
    await lead.locator("[data-series-marker]").click();
    await expect(page).toHaveURL(/\/writing\/drift\/$/);
  });

  test("keyboard focus outlines the card, not the link, and does not lift it", async ({ page }) => {
    await page.goto(LANDING);
    const card = cardFor(page, "[data-post-card]", CARD_IMAGE);
    const link = card.locator("a[data-post-link]");
    for (let i = 0; i < 80 && !(await link.evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press("Tab");
    }
    await expect(link).toBeFocused();
    await expect(card).toHaveCSS("outline-style", "solid");
    await expect(card).toHaveCSS("outline-width", "2px");
    await expect(link).toHaveCSS("outline-style", "none");
    await expect(card).toHaveCSS("transform", "none");
  });
});

test.describe("hover feedback on post cards", () => {
  test.use({ viewport: { width: 1280, height: 900 } });
  const lift = async (page: Page) => {
    await page.goto(LANDING);
    const card = cardFor(page, "[data-post-card]", CARD_IMAGE);
    await card.scrollIntoViewIfNeeded();
    const before = await card.boundingBox();
    await card.hover();
    return { card, before };
  };

  test.describe("motion allowed", () => {
    test.use({ reducedMotion: "no-preference" });
    test("the card lifts, gains a shadow and the image grows", async ({ page }) => {
      const { card, before } = await lift(page);
      await expect.poll(async () => (await card.boundingBox())!.y).toBeLessThan(before!.y - 2);
      await expect(card).not.toHaveCSS("box-shadow", "none");
      await expect.poll(() => card.locator("img").evaluate((el) => getComputedStyle(el).scale)).not.toMatch(/^(none|1)$/);
    });
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("nothing moves or scales", async ({ page }) => {
      const { card, before } = await lift(page);
      await expect(card).not.toHaveCSS("box-shadow", "none");
      expect((await card.boundingBox())!.y).toBe(before!.y);
      expect(await card.locator("img").evaluate((el) => getComputedStyle(el).scale)).toMatch(/^(none|1)$/);
    });
  });

  test.describe("touch device", () => {
    test.use({ hasTouch: true, isMobile: true, reducedMotion: "no-preference", viewport: { width: 390, height: 844 } });
    test("hover shows no lift or shadow", async ({ page }) => {
      await page.goto(LANDING);
      const card = cardFor(page, "[data-post-card]", CARD_IMAGE);
      await card.scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => matchMedia("(hover: none)").matches)).toBe(true);
      const before = await card.boundingBox();
      await card.hover();
      await expect(card).toHaveCSS("box-shadow", "none");
      expect((await card.boundingBox())!.y).toBe(before!.y);
    });
  });
});
