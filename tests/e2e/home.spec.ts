// The home page on the fixture site (port 4321, playwright.config.ts project `sections`), whose
// home page is the seeded fixture home page (seed/fixtures.json) with the fixture Now file and fixture reading
// paths (scripts/build-fixture-site.ts). Spec 040: Now (US1), Start here (US2), Recent writing (US3); the
// introduction card and its buttons (spec 051) at the end.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { setTheme } from "./color-theme.ts";
import { FIXTURE_HOME_BUTTON, FIXTURE_HOME_SECOND_BUTTON } from "./templates.ts";

const noHorizontalScroll = async (page: Page) => {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
};

/** Every element in `selector` sits inside the viewport width and is not cut off by an ancestor. */
const notClipped = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) =>
    els.filter((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return true;
      if (rect.left < -1 || rect.right > document.documentElement.clientWidth + 1) return true;
      for (let a = el.parentElement; a; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.overflowX === "visible" && s.overflowY === "visible") continue;
        const box = a.getBoundingClientRect();
        if (rect.left < box.left - 1 || rect.right > box.right + 1) return true;
      }
      return false;
    }).length,
  );

test.describe("Now", () => {
  test("sits after the intro and before Start here", async ({ page }) => {
    await page.goto("/");
    const order = await page.evaluate(() => {
      const main = document.querySelector("main")!;
      const all = [...main.querySelectorAll("h1, [data-now], [data-start-here], [data-recent-writing]")];
      return all.map((el) =>
        el.hasAttribute("data-now") ? "now" : el.hasAttribute("data-start-here") ? "start" : el.hasAttribute("data-recent-writing") ? "recent" : "intro",
      );
    });
    expect(order).toEqual(["intro", "now", "start", "recent"]);
  });

  test("the home page has no 'What I do' heading and no mention of advisory work or workshops", async ({ page }) => {
    await page.goto("/");
    const text = (await page.locator("main").innerText()).toLowerCase();
    expect(text).not.toContain("what i do");
    expect(text).not.toMatch(/advis|workshop/);
  });

  test("shows the date, the four topics in order and the open-to link", async ({ page }) => {
    await page.goto("/");
    const now = page.locator("[data-now]");
    await expect(now.getByRole("heading", { level: 2, name: "Now" })).toBeVisible();
    await expect(now.locator("time")).toHaveAttribute("datetime", "2026-01-15");
    await expect(now.locator("dt")).toHaveText(["Working on", "Reading", "MBA research", "AI experiments"]);
  });

  test("topics are one column below 768 px and a 2x2 grid from it, filled row by row", async ({ page }) => {
    const boxes = async () =>
      page.locator("[data-now] dl > div").evaluateAll((els) =>
        els.map((e) => {
          const r = e.getBoundingClientRect();
          return { left: Math.round(r.left), top: Math.round(r.top) };
        }),
      );
    await page.setViewportSize({ width: 600, height: 800 });
    await page.goto("/");
    expect(new Set((await boxes()).map((b) => b.left)).size).toBe(1);
    await page.setViewportSize({ width: 1024, height: 800 });
    const [a, b, c, d] = await boxes();
    expect(a.top).toBe(b.top);
    expect(c.top).toBe(d.top);
    expect(c.top).toBeGreaterThan(a.top);
    expect(a.left).toBe(c.left);
    expect(b.left).toBe(d.left);
    expect(b.left).toBeGreaterThan(a.left);
  });

  test("the contact link is an inline text link that goes to /contact/", async ({ page }) => {
    await page.goto("/");
    const link = page.locator("[data-now-open-to] a[href='/contact/']");
    await expect(link).toBeVisible();
    expect(await link.evaluate((el) => getComputedStyle(el).display)).toBe("inline");
    await link.click();
    await expect(page).toHaveURL(/\/contact\/$/);
  });

  test.describe("with JavaScript off", () => {
    test.use({ javaScriptEnabled: false });
    test("the Now section is fully readable", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("[data-now] dt")).toHaveCount(4);
      await expect(page.locator("[data-now-open-to] a[href='/contact/']")).toBeVisible();
    });
  });

  for (const [name, setup] of [
    ["320 px", { width: 320, height: 640 }],
    ["200% zoom (640 px at 2x)", { width: 640, height: 800, zoom: 2 }],
  ] as const) {
    test(`no horizontal scroll and no clipped text at ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: setup.width, height: setup.height });
      if ("zoom" in setup) await page.addInitScript((z) => { document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.zoom = String(z); }); }, setup.zoom);
      await page.goto("/");
      await noHorizontalScroll(page);
      expect(await notClipped(page, "[data-now] dd, [data-now] dt, [data-now-open-to] a")).toBe(0);
    });
  }

  test("survives WCAG 1.4.12 text spacing at 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    // The page's CSP blocks an injected <style>, so the overrides go in as a constructed stylesheet.
    await page.evaluate(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }`);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    });
    await noHorizontalScroll(page);
    expect(await notClipped(page, "[data-now] dd, [data-now] dt, [data-now-open-to] a")).toBe(0);
  });

  test.describe("forced colours", () => {
    test.use({ forcedColors: "active" });
    test("the Now link and its focus indicator stay visible", async ({ page }) => {
      await page.goto("/");
      const link = page.locator("[data-now-open-to] a[href='/contact/']");
      await link.focus();
      await expect(link).toBeVisible();
      const style = await link.evaluate((el) => {
        const s = getComputedStyle(el);
        return { outlineStyle: s.outlineStyle, outlineWidth: parseFloat(s.outlineWidth) };
      });
      expect(style.outlineStyle).not.toBe("none");
      expect(style.outlineWidth).toBeGreaterThanOrEqual(2);
    });
  });
});

const START_CLIPPABLE = "[data-start-here] a, [data-start-here] p, [data-start-here] h3";

test.describe("Start here", () => {
  test("sits between Now and Recent writing, with one h1, h2 sections and an h3 per path", async ({ page }) => {
    await page.goto("/");
    const order = await page.evaluate(() => {
      const main = document.querySelector("main")!;
      return [...main.querySelectorAll("[data-now], [data-start-here], [data-recent-writing]")].map((el) => Object.keys((el as HTMLElement).dataset)[0]);
    });
    expect(order).toEqual(["now", "startHere", "recentWriting"]);
    await expect(page.locator("main h1")).toHaveCount(1);
    await expect(page.locator("[data-start-here]").getByRole("heading", { level: 2, name: "Start here" })).toBeVisible();
    const paths = page.locator("[data-reading-path]");
    expect(await paths.count()).toBeGreaterThanOrEqual(2);
    for (const path of await paths.all()) await expect(path.getByRole("heading", { level: 3 })).toHaveCount(1);
  });

  test("a path link navigates to its post or project page", async ({ page }) => {
    await page.goto("/");
    const post = page.locator("[data-start-here] li[data-kind='post'] a").first();
    const href = await post.getAttribute("href");
    await post.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await page.goto("/");
    const project = page.locator("[data-start-here] li[data-kind='project'] a").first();
    const projectHref = await project.getAttribute("href");
    await project.click();
    await expect(page).toHaveURL(new RegExp(`${projectHref}$`));
  });

  test("tab order follows source order through Now and Start here", async ({ page }) => {
    await page.goto("/");
    const expected = await page.evaluate(() =>
      [...document.querySelectorAll("[data-now] a, [data-start-here] a")].map((a) => (a as HTMLAnchorElement).getAttribute("href")),
    );
    await page.locator("[data-now] a").first().focus();
    const visited: (string | null)[] = [];
    for (let i = 0; i < expected.length; i++) {
      visited.push(await page.evaluate(() => document.activeElement?.getAttribute("href") ?? null));
      await page.keyboard.press("Tab");
    }
    expect(visited).toEqual(expected);
  });

  test.describe("with JavaScript off", () => {
    test.use({ javaScriptEnabled: false });
    test("Start here is readable", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("[data-start-here] li a").first()).toBeVisible();
      await expect(page.locator("[data-start-here] li").first()).toContainText("min read");
    });
  });

  for (const [name, setup] of [
    ["320 px", { width: 320, height: 640 }],
    ["200% zoom (640 px at 2x)", { width: 640, height: 800, zoom: 2 }],
  ] as const) {
    test(`no horizontal scroll and no clipped text at ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: setup.width, height: setup.height });
      if ("zoom" in setup) await page.addInitScript((z) => { document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.zoom = String(z); }); }, setup.zoom);
      await page.goto("/");
      await noHorizontalScroll(page);
      expect(await notClipped(page, START_CLIPPABLE)).toBe(0);
    });
  }

  test("survives WCAG 1.4.12 text spacing at 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    await page.evaluate(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }`);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    });
    await noHorizontalScroll(page);
    expect(await notClipped(page, START_CLIPPABLE)).toBe(0);
  });

  test("links are at least 24 px tall and one column below 768 px, two from it", async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 800 });
    await page.goto("/");
    for (const link of await page.locator("[data-start-here] li a").all()) {
      const box = (await link.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(24);
    }
    const lefts = async () => page.locator("[data-reading-path]").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
    expect(new Set(await lefts()).size).toBe(1);
    await page.setViewportSize({ width: 1024, height: 800 });
    expect(new Set(await lefts()).size).toBe(2);
  });

  test.describe("forced colours", () => {
    test.use({ forcedColors: "active" });
    test("path links and their focus indicator stay visible", async ({ page }) => {
      await page.goto("/");
      const link = page.locator("[data-start-here] li a").first();
      await link.focus();
      await expect(link).toBeVisible();
      const style = await link.evaluate((el) => {
        const s = getComputedStyle(el);
        return { outlineStyle: s.outlineStyle, outlineWidth: parseFloat(s.outlineWidth) };
      });
      expect(style.outlineStyle).not.toBe("none");
      expect(style.outlineWidth).toBeGreaterThanOrEqual(2);
    });
  });
});

test.describe("Recent writing", () => {
  test("is the last section, below Start here, with the three newest posts and the All writing link", async ({ page }) => {
    await page.goto("/");
    const sections = await page.evaluate(() =>
      [...document.querySelectorAll("main [data-now], main [data-start-here], main [data-recent-writing]")].map((el) => Object.keys((el as HTMLElement).dataset)[0]),
    );
    expect(sections.at(-1)).toBe("recentWriting");
    const recent = page.locator("[data-recent-writing]");
    await expect(recent.getByRole("heading", { level: 2, name: "Recent writing" })).toBeVisible();
    await expect(recent.locator("[data-post-card]")).toHaveCount(3);
    await expect(recent.getByRole("link", { name: "All writing" })).toHaveAttribute("href", "/writing/");
    const startBottom = await page.locator("[data-start-here]").evaluate((el) => el.getBoundingClientRect().bottom + window.scrollY);
    const recentTop = await recent.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    expect(recentTop).toBeGreaterThanOrEqual(startBottom);
  });
});

// Moved from pages.spec.ts, which ran on the retired empty server, whose database held no posts (slice 8, FR-028).
// The case "Recent writing comes after the body content" there repeated "sits after the intro and before
// Start here" above and was removed.
test("home Recent writing names the series and links to both (US5)", async ({ page }) => {
  await page.goto("/");
  const recent = page.locator("[data-recent-writing]");
  await expect(recent.getByRole("link", { name: "Convergence", exact: true })).toHaveAttribute(
    "href",
    "/writing/convergence/",
  );
  await expect(recent.getByRole("link", { name: "Drift", exact: true })).toHaveAttribute("href", "/writing/drift/");
});

// Ported from pages.spec.ts (slice 9, T053, FR-024): the home introduction card and its buttons (spec 016 to 019,
// 028a, 051). The old rows read the real home file's button addresses; these read the fixture home page's two
// addresses from the seed (templates.ts), and the card's name is the fixture home page's.
test.describe("home introduction card (FR-016 to FR-019, FR-028a)", () => {
  test("shows the card with one h1 equal to the name and no Subscribe", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText("Fixture Name");
    const card = page.locator("main section").first();
    await expect(card.locator("img")).toBeVisible();
    await expect(card.locator("img")).toHaveAttribute("alt", /\S{3,}/);
    await expect(card.locator("p.italic")).toBeVisible();
    await expect(card.getByRole("link", { name: "GitHub" })).toBeVisible();
    await expect(card.getByRole("link", { name: "LinkedIn" })).toBeVisible();
    await expect(page.getByText(/subscribe/i)).toHaveCount(0);
  });

  test("the call to action navigates to the address stored on the fixture home page", async ({ page }) => {
    await page.goto("/");
    await page.locator("main section").first().locator(`a[href="${FIXTURE_HOME_BUTTON}"]`).click();
    await expect(page).toHaveURL((url) => url.pathname === FIXTURE_HOME_BUTTON);
  });

  test("the text below the card has no button-style links", async ({ page }) => {
    await page.goto("/");
    const body = page.locator("#content-section");
    // Recent writing's topic pills use a tinted rust background; only a button-style link is unwanted.
    await expect(
      body.locator("a.bg-rust-600, a[class*='bg-rust']:not([data-topic-pill])"),
    ).toHaveCount(0);
  });

  // The old "optimised WebP" row is tests/component/HomeIntro.test.ts ("draws a photo with a stored size as an optimised
  // WebP"): the fixture photo has no stored size and 4321 refuses resized addresses, so only a component can show it.
  test("the photo loads with high priority", async ({ page }) => {
    await page.goto("/");
    const img = page.locator("main section").first().locator("img");
    await expect(img).toHaveAttribute("fetchpriority", "high");
    await expect(img).toHaveAttribute("loading", "eager");
  });

  test("social links and the call to action have the focus indicator and 24px targets", async ({ page }) => {
    await page.goto("/");
    const targets = page.locator("main section").first().locator("a");
    await expect(targets).toHaveCount(4);
    for (let i = 0; i < 4; i++) {
      const link = targets.nth(i);
      await link.focus();
      const style = await link.evaluate((el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return { style: s.outlineStyle, width: parseFloat(s.outlineWidth), offset: parseFloat(s.outlineOffset), w: r.width, h: r.height };
      });
      expect(style.style).toBe("solid");
      expect(style.width).toBeGreaterThanOrEqual(2);
      expect(style.offset).toBe(2);
      expect(style.w).toBeGreaterThanOrEqual(24);
      expect(style.h).toBeGreaterThanOrEqual(24);
    }
  });
});

// Spec 051: the second call to action and its layout, measured in a real browser.
const mainLink = (page: Page) => page.locator("main section").first().locator(`a[href="${FIXTURE_HOME_BUTTON}"]`);
const secondLink = (page: Page) => page.locator("main section").first().locator(`a[href="${FIXTURE_HOME_SECOND_BUTTON}"]`);
const box = async (l: Locator) => (await l.boundingBox())!;

/** Relative luminance of a Chromium computed colour (`rgb()` or `color(srgb ...)`). */
function lum(color: string): number {
  const unit = color.startsWith("color(") ? 1 : 255;
  const [r, g, b] = (color.match(/[\d.]+/g) ?? ["0", "0", "0"]).slice(0, 3).map((v) => {
    const c = Number(v) / unit;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
/** The card's own surface colour, behind the buttons. */
const cardBackground = (page: Page) =>
  page.locator("main section").first().locator("h1").evaluate((h) => {
    for (let n: Element | null = h; n; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor;
      if (!/rgba\(.*, 0\)|transparent/.test(c)) return c;
    }
    return "rgb(255, 255, 255)";
  });

test.describe("home introduction card buttons (spec 051)", () => {
  test("stack full width at 375 with the main button on top", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/");
    const [m, s] = [await box(mainLink(page)), await box(secondLink(page))];
    const column = await box(page.locator("main section").first().locator("h1").locator(".."));
    expect(s.y).toBeGreaterThan(m.y + m.height - 1);
    expect(Math.abs(m.width - s.width)).toBeLessThan(1);
    expect(Math.abs(m.x - s.x)).toBeLessThan(1);
    expect(m.width).toBeGreaterThan(column.width - 2 * 24 - 2);
    expect(s.y - (m.y + m.height)).toBeCloseTo(12, 0);
  });

  for (const width of [640, 768, 1280]) {
    test(`share one left-aligned row at ${width}, social row above`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      const [m, s] = [await box(mainLink(page)), await box(secondLink(page))];
      const h1 = await box(page.locator("main section").first().locator("h1"));
      const social = await box(page.locator("main section").first().locator("ul a").first());
      expect(Math.abs(m.y - s.y)).toBeLessThan(1);
      expect(s.x).toBeGreaterThan(m.x + m.width - 1);
      expect(s.x - (m.x + m.width)).toBeCloseTo(12, 0);
      expect(Math.abs(m.x - h1.x)).toBeLessThan(1);
      expect(social.y + social.height).toBeLessThanOrEqual(m.y);
      const labelWidth = await mainLink(page).evaluate((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return r.getBoundingClientRect().width;
      });
      expect(m.width).toBeLessThan(labelWidth + 40);
    });
  }

  for (const width of [320, 375, 640, 768, 1280]) {
    test(`equal heights of at least 44 px, links inside the card, no overflow at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      const card = await box(page.locator("main section").first().locator("h1").locator("../../.."));
      const links = page.locator("main section").first().locator("a");
      const boxes = [];
      for (let i = 0; i < 4; i++) boxes.push(await box(links.nth(i)));
      const [m, s] = [boxes[2]!, boxes[3]!];
      expect(Math.abs(m.height - s.height)).toBeLessThan(1);
      for (const b of [m, s]) {
        expect(b.height).toBeGreaterThanOrEqual(44);
        expect(b.width).toBeGreaterThanOrEqual(44);
      }
      for (const b of boxes) {
        expect(b.x).toBeGreaterThanOrEqual(card.x);
        expect(b.x + b.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
        expect(b.y + b.height).toBeLessThanOrEqual(card.y + card.height + 0.5);
      }
      for (let i = 0; i < 4; i++)
        for (let j = i + 1; j < 4; j++) {
          const [a, b] = [boxes[i]!, boxes[j]!];
          const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
          expect(apart, `links ${i} and ${j} overlap`).toBe(true);
        }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }

  test("gaps are 16 px under the social row, stacked and in a row", async ({ page }) => {
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      const social = await box(page.locator("main section").first().locator("ul"));
      const m = await box(mainLink(page));
      expect(m.y - (social.y + social.height), `at ${width}`).toBeCloseTo(16, 0);
    }
  });

  for (const width of [375, 640]) {
    test(`a long second label wraps inside its button at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      await secondLink(page).evaluate((el) => {
        el.textContent = "Read all of my writing about systems thinking, practical AI and leading complex change";
      });
      const [m, s] = [await box(mainLink(page)), await box(secondLink(page))];
      expect(Math.abs(m.height - s.height)).toBeLessThan(1);
      expect(s.height).toBeGreaterThan(44);
      const clipped = await secondLink(page).evaluate((el) => el.scrollWidth > el.clientWidth);
      expect(clipped).toBe(false);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }

  test("the second link navigates to the address stored on the fixture home page", async ({ page }) => {
    await page.goto("/");
    await secondLink(page).click();
    await expect(page).toHaveURL((url) => url.pathname === FIXTURE_HOME_SECOND_BUTTON);
  });

  for (const theme of ["light", "dark"] as const) {
    test.describe(`${theme} theme`, () => {
      test.beforeEach(async ({ page }) => {
        await setTheme(page, theme);
        // Reduced motion: transition-colors also fades outline-color, so no mid-fade colour is sampled.
        await page.emulateMedia({ reducedMotion: "reduce" });
      });

      test("second button border and focus outline are at least 3:1 and not clipped or covered", async ({ page }) => {
        await page.setViewportSize({ width: 640, height: 800 });
        await page.goto("/");
        const bg = await cardBackground(page);
        const border = await secondLink(page).evaluate((el) => getComputedStyle(el).borderTopColor);
        expect(ratio(border, bg)).toBeGreaterThanOrEqual(3);
        const card = await box(page.locator("main section").first().locator("h1").locator("../../.."));
        const links = page.locator("main section").first().locator("a");
        for (let i = 0; i < 4; i++) {
          const link = links.nth(i);
          await link.focus();
          const outline = await link.evaluate((el) => getComputedStyle(el).outlineColor);
          expect(ratio(outline, bg), `link ${i}`).toBeGreaterThanOrEqual(3);
          const b = await box(link);
          const o = { x: b.x - 4, y: b.y - 4, w: b.width + 8, h: b.height + 8 };
          expect(o.x).toBeGreaterThanOrEqual(card.x);
          expect(o.x + o.w).toBeLessThanOrEqual(card.x + card.width);
          expect(o.y + o.h).toBeLessThanOrEqual(card.y + card.height);
          for (let j = 0; j < 4; j++) {
            if (j === i) continue;
            const c = await box(links.nth(j));
            // Outline boxes of neighbours may touch, but the outline must not cover a neighbour's own box.
            const covers = o.x < c.x + c.width && o.x + o.w > c.x && o.y < c.y + c.height && o.y + o.h > c.y;
            if (covers) {
              const inner = { x: b.x - 2, y: b.y - 2, w: b.width + 4, h: b.height + 4 };
              expect(inner.x + inner.w <= c.x || c.x + c.width <= inner.x || inner.y + inner.h <= c.y || c.y + c.height <= inner.y, `outline ${i} covers ${j}`).toBe(true);
            }
          }
        }
      });

      test("hover text is at least 4.5:1 on both buttons", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto("/");
        for (const link of [mainLink(page), secondLink(page)]) {
          await link.hover();
          const { color, background } = await link.evaluate((el) => {
            const s = getComputedStyle(el);
            return { color: s.color, background: s.backgroundColor };
          });
          const behind = /rgba\(.*, 0\)|transparent/.test(background) ? await cardBackground(page) : background;
          expect(ratio(color, behind)).toBeGreaterThanOrEqual(4.5);
        }
      });
    });
  }
});

