// The shell with JavaScript turned off, on the three representative templates, and the served HTML of every
// template (FR-007, FR-007a, FR-013, FR-022,
// FR-022a; contracts/shell-dom.md; research R6). Without script the links are
// a plain wrapping list in the "Main" navigation, there is no menu button or
// theme switch, and the page is dark.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FIXTURE_SITE, MENU_BUTTON, NAV_LIST, NOT_FOUND_PENDING, PRIMARY, SHELL_TEMPLATES, TEMPLATES } from "./templates.ts";

const THEME_INIT = readFileSync(
  fileURLToPath(new URL("../../src/scripts/theme-init.js", import.meta.url)),
  "utf-8",
).trim();

const WIDTHS = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 800 },
] as const;

// Slice 9 (T029): every page template is a seeded fixture page on 4321; `/` is the fixture home page.
test.use({ baseURL: FIXTURE_SITE, javaScriptEnabled: false });

// The shell is the same on every template, so the keyboard and navigation checks run on the representative three
// (SHELL_TEMPLATES). The a11y spec's JavaScript-off test checks the render of every template at phone width.
for (const template of SHELL_TEMPLATES) {
  for (const size of WIDTHS) {
    test.describe(`${template.name} at ${size.name} width without JavaScript`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      test.beforeEach(async ({ page }) => {
        await page.goto(template.path);
      });

      test("shows the navigation as a plain wrapping list inside the Main landmark", async ({ page }) => {
        const nav = page.getByRole("navigation", { name: "Main" });
        await expect(nav).toHaveCount(1);
        const list = nav.locator(NAV_LIST);
        await expect(list).toBeVisible();
        await expect(list).toHaveCSS("flex-wrap", "wrap");
        const links = list.locator("a");
        await expect(links).toHaveCount(6);
        for (let i = 0; i < PRIMARY.length; i += 1) await expect(links.nth(i)).toBeVisible();
        const { scrollWidth, clientWidth } = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      });

      test("shows no menu button and no theme switch", async ({ page }) => {
        await expect(page.locator(MENU_BUTTON)).toBeHidden();
        await expect(page.locator('button[aria-label^="Theme:"]')).toHaveCount(0);
        await expect(page.locator("button:visible:enabled")).toHaveCount(0);
      });

      test("reaches every navigation link with Tab in order", async ({ page }) => {
        const hrefs: string[] = [];
        for (let i = 0; i < 12; i += 1) {
          await page.keyboard.press("Tab");
          hrefs.push(await page.evaluate(() => document.activeElement?.getAttribute("href") ?? ""));
        }
        // Skip link, site name, then the six links (no menu button without script).
        expect(hrefs.slice(0, 8)).toEqual(["#main", "/", ...PRIMARY.map(([, href]) => href)]);
      });

      test("activates a navigation link with Enter", async ({ page }) => {
        await page.locator(`${NAV_LIST} a[href="/about/"]`).focus();
        await Promise.all([page.waitForURL("**/about/"), page.keyboard.press("Enter")]);
      });

      test("is dark, with the header, main content and footer readable", async ({ page }) => {
        await expect(page.locator("html")).toHaveClass(/\bdark\b/);
        await expect(page.locator("html")).not.toHaveClass(/\bjs\b/);
        await expect(page.getByRole("banner")).toBeVisible();
        await expect(page.locator("main h1")).toBeVisible();
        await expect(page.getByRole("contentinfo")).toHaveCount(1);
      });
    });
  }
}

for (const template of TEMPLATES) {
  test(`${template.name}: the served HTML has only the inline theme-init script and same-origin bundled module scripts, and a robots meta tag only on the not-found page`, async ({
    request,
    baseURL,
  }) => {
    test.fixme(!template.built, NOT_FOUND_PENDING);
    const response = await request.get(template.path);
    const html = await response.text();
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].map((m) => ({
      attrs: m[1] ?? "",
      body: (m[2] ?? "").trim(),
    }));
    expect(scripts.length).toBeGreaterThan(0);
    const inlineClassic = scripts.filter((s) => !/\bsrc=/.test(s.attrs) && !/type="module"/.test(s.attrs));
    expect(inlineClassic.map((s) => s.body)).toEqual([THEME_INIT]);
    for (const script of scripts) {
      expect(script.attrs).not.toMatch(/\son[a-z]+=/i);
      const src = /\bsrc="([^"]*)"/.exec(script.attrs)?.[1];
      if (src === undefined) continue;
      expect(script.attrs).toMatch(/type="module"/);
      expect(new URL(src, baseURL).origin).toBe(new URL(baseURL!).origin);
    }
    // Indexing is decided per request from SITE_ENVIRONMENT (slice 9, GI2, GI3), unset on this server, so only the
    // not-found page asks not to be indexed.
    const robots = html.match(/<meta\b[^>]*\bname\s*=\s*(?:"robots"|'robots'|robots(?=[\s/>]))[^>]*>/i)?.[0];
    if (template.name === "not-found") expect(robots).toMatch(/content="[^"]*noindex/);
    else expect(robots).toBeUndefined();
  });
}

// The post and writing-landing cases run on the seeded server (port 4321), because the real-content server holds no posts (slice 8,
// specs/054 FR-028). The e2e project depends on the seed, so it is loaded whichever project is selected.
const SEEDED_SITE = "http://localhost:4321";
const SEEDED_POST = "/writing/text-only/";

test.describe("a seeded post without JavaScript", () => {
  test.use({ baseURL: SEEDED_SITE });

  test("the writing landing lead and both series links are present and usable without JavaScript", async ({ page }) => {
    await page.goto("/writing/");
    const lead = page.locator("main [data-series-intro]");
    await expect(lead.getByRole("heading", { level: 2, name: "Drift & Convergence" })).toBeVisible();
    await expect(lead.getByRole("link", { name: "Read Convergence" })).toBeVisible();
    await lead.getByRole("link", { name: "Read Drift" }).click();
    await expect(page).toHaveURL(/\/writing\/drift\/$/);
    await expect(page.locator("main h1")).toHaveText("Drift");
  });

  // specs/022 P05, FR-011: without JavaScript the questions panel is not shown at all (no dead
  // button) and the post reads in full (specs/054 P10, P11).
  test("a writing post shows no questions panel without JavaScript and reads normally", async ({ page }) => {
    await page.goto(SEEDED_POST);
    await expect(page.locator("[data-questions]")).toBeHidden();
    await expect(page.getByRole("button", { name: "Get questions" })).toHaveCount(0);
    await expect(page.locator("main h1")).toBeVisible();
    await expect(page.locator("[data-post-body]")).toBeVisible();
    await expect(page.locator("[data-post-body]")).not.toBeEmpty();
  });

  // specs/046 D09, SC-006: with JavaScript off, at phone and desktop width, nothing in the questions
  // area is displayed or focusable, and the post body follows the title card.
  for (const size of WIDTHS) {
    test(`the questions area is not shown or focusable without JavaScript at ${size.name} width`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto(SEEDED_POST);
      const aside = page.locator("[data-questions]");
      await expect(aside).toBeHidden();
      await expect(page.locator("[data-questions-toggle]")).toBeHidden();
      await expect(page.locator("[data-questions-content]")).toBeHidden();
      // No focusable element survives inside the area: nothing is displayed, so Tab cannot land there.
      const focusable = await aside.evaluate(
        (el) =>
          [...el.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [tabindex]")].filter(
            (node) => node.getClientRects().length > 0,
          ).length,
      );
      expect(focusable).toBe(0);
      const order = await page.evaluate(() => {
        const card = document.querySelector("[data-title-card]");
        const body = document.querySelector("[data-post-body]");
        return card && body ? Boolean(card.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING) : false;
      });
      expect(order).toBe(true);
      await expect(page.locator("[data-post-body]")).toBeVisible();
    });
  }
});
