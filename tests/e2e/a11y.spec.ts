// Accessibility gate (successor of placeholder.a11y.spec.ts). Runs axe with
// every WCAG 2.0/2.1/2.2 A and AA tag against each page template at phone and
// desktop widths in both themes, with the mobile menu open, and with
// JavaScript disabled, plus forced-colours, reduced-motion, reflow and
// text-spacing checks (FR-020, FR-020a, FR-020b, FR-021, FR-021a, FR-022a,
// FR-027, SC-002; contracts/verify-gate.md).
//
// Carried forward from the placeholder: one main, one h1 and no skipped
// heading levels, a non-empty title, lang="en", no horizontal scroll at
// 200% zoom (the 320 px check lives in geometry.spec.ts), readable without JavaScript, and a
// first Tab stop with an accessible name and a visible focus style (now the skip link).
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TEMPLATES } from "./templates.ts";
import { expectThemeClass, setTheme } from "./color-theme.ts";
import { recordCspViolations, cspViolations } from "./csp-violations.ts";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"];


const WIDTHS = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 800 },
] as const;

const THEMES = ["dark", "light"] as const;

const MENU_BUTTON = 'button[aria-controls="primary-nav-list"]';
// The switch is named by its own visually hidden text ("Theme: Dark"), never
// aria-label (contracts/theme.md "Toggle"; tests/component/ThemeToggle.test.ts).
const THEME_SWITCH = "footer button[data-theme-toggle]";

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(results.violations).toEqual([]);
}

async function expectNoHorizontalScroll(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

for (const template of TEMPLATES) {
  test.describe(`${template.name} template`, () => {
    for (const size of WIDTHS) {
      for (const theme of THEMES) {
        test(`has zero axe violations at ${size.name} width in the ${theme} theme`, async ({ page }) => {
          await page.setViewportSize({ width: size.width, height: size.height });
          await setTheme(page, theme);
          await page.goto(template.path);
          await expectThemeClass(page, theme);
          await expectNoAxeViolations(page);
        });
      }
    }

    for (const theme of THEMES) {
      test(`has zero axe violations with the mobile menu open at phone width in the ${theme} theme`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await setTheme(page, theme);
        await page.goto(template.path);
        const button = page.locator(MENU_BUTTON);
        await button.click();
        await expect(button).toHaveAttribute("aria-expanded", "true");
        await expect(page.locator("#primary-nav-list")).toBeVisible();
        await expectNoAxeViolations(page);
      });
    }

    test("has zero axe violations with JavaScript disabled at phone width", async ({ browser }) => {
      const viewport = { width: 390, height: 844 };
      const stripScripts = (html: string) => html.replace(/<script\b[\s\S]*?<\/script>/gi, "");

      // 1. The genuine no-JavaScript render.
      const noJs = await browser.newContext({ javaScriptEnabled: false, viewport });
      const noJsPage = await noJs.newPage();
      await noJsPage.goto(template.path);
      await expect(noJsPage.locator(MENU_BUTTON)).toBeHidden();
      await expect(noJsPage.locator("#primary-nav-list")).toBeVisible();
      const noJsDom = stripScripts(await noJsPage.evaluate(() => document.documentElement.outerHTML));
      await noJs.close();

      // 2. axe-core schedules its checks with timers, which never fire while
      // script execution is disabled, so it cannot run in that context. Serve
      // the same response with its <script> elements removed instead: none of
      // the page's own code runs, the resulting DOM is checked to be identical
      // to the no-JavaScript render, and axe audits that.
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      await page.route(`**${template.path}`, async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, body: stripScripts(await response.text()) });
      });
      await page.goto(template.path);
      expect(stripScripts(await page.evaluate(() => document.documentElement.outerHTML))).toBe(noJsDom);
      await expect(page.locator(MENU_BUTTON)).toBeHidden();
      await expect(page.locator("#primary-nav-list")).toBeVisible();
      await expectNoAxeViolations(page);
      await context.close();
    });

    // A colour transition that runs while the page loads leaves axe sampling a
    // half-faded colour (the home call to action once read 4.23:1 mid-fade).
    // Chromium started one from the browser's default link style for every
    // transitioned element inside a size container (container-type), so no
    // transition may run during load, in either theme or at either width.
    for (const size of WIDTHS) {
      for (const theme of THEMES) {
        test(`runs no CSS transitions while loading at ${size.name} width in the ${theme} theme`, async ({ page }) => {
          await page.setViewportSize({ width: size.width, height: size.height });
          await setTheme(page, theme);
          await page.addInitScript(() => {
            const started: string[] = [];
            (window as unknown as { __transitions: string[] }).__transitions = started;
            document.addEventListener(
              "transitionrun",
              (event) => {
                const target = event.target as Element;
                started.push(`${target.tagName.toLowerCase()}.${String(target.className)} ${event.propertyName}`);
              },
              true,
            );
          });
          await page.goto(template.path);
          // Longer than any transition on the site (300 ms), so a late one is caught.
          await page.waitForTimeout(500);
          const started = await page.evaluate(() => (window as unknown as { __transitions: string[] }).__transitions);
          expect(started).toEqual([]);
        });
      }
    }

    test("has exactly one main landmark", async ({ page }) => {
      await page.goto(template.path);
      await expect(page.locator("main")).toHaveCount(1);
    });

    test("has exactly one h1 and no skipped heading levels", async ({ page }) => {
      await page.goto(template.path);
      await expect(page.locator("h1")).toHaveCount(1);
      const levels = await page.evaluate(() =>
        Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6")).map((el) => Number(el.tagName.slice(1))),
      );
      let previous = 0;
      for (const level of levels) {
        expect(level - previous).toBeLessThanOrEqual(1);
        previous = level;
      }
    });

    test("has a non-empty title", async ({ page }) => {
      await page.goto(template.path);
      expect((await page.title()).trim().length).toBeGreaterThan(0);
    });

    test('has lang="en" on the root element', async ({ page }) => {
      await page.goto(template.path);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
    });

    test("reflows without horizontal scroll at 200% zoom", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto(template.path);
      const client = await page.context().newCDPSession(page);
      await client.send("Emulation.setDeviceMetricsOverride", {
        width: 640,
        height: 360,
        deviceScaleFactor: 2,
        mobile: false,
      });
      await expectNoHorizontalScroll(page);
    });

    test("is readable with JavaScript disabled", async ({ browser }) => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto(template.path);
      expect((await page.locator("main").innerText()).trim().length).toBeGreaterThan(0);
      await context.close();
    });

    test("makes the skip link the first Tab stop, with an accessible name and a visible focus style", async ({
      page,
    }) => {
      await page.goto(template.path);
      await page.keyboard.press("Tab");
      const skip = page.getByRole("link", { name: "Skip to main content" });
      await expect(skip).toBeFocused();
      await expect(skip).toBeVisible();
      const style = await skip.evaluate((el) => {
        const s = getComputedStyle(el);
        return { outlineStyle: s.outlineStyle, outlineWidth: parseFloat(s.outlineWidth) };
      });
      expect(style.outlineStyle).not.toBe("none");
      expect(style.outlineWidth).toBeGreaterThanOrEqual(2);
    });

    test("keeps focus outlines and controls visible in forced-colours mode", async ({ browser }) => {
      const context = await browser.newContext({
        forcedColors: "active",
        viewport: { width: 390, height: 844 },
      });
      const page = await context.newPage();
      await page.goto(template.path);

      const targets = [
        page.getByRole("link", { name: "Skip to main content" }),
        page.locator(MENU_BUTTON),
        page.locator(THEME_SWITCH),
        page.locator("footer a").first(),
      ];
      for (const target of targets) {
        await target.focus();
        await expect(target).toBeVisible();
        const style = await target.evaluate((el) => {
          const s = getComputedStyle(el);
          return { outlineStyle: s.outlineStyle, outlineWidth: parseFloat(s.outlineWidth) };
        });
        expect(style.outlineStyle).not.toBe("none");
        expect(style.outlineWidth).toBeGreaterThanOrEqual(2);
      }

      await page.locator(MENU_BUTTON).click();
      for (const link of await page.locator("#primary-nav-list a").all()) {
        await expect(link).toBeVisible();
      }
      await context.close();
    });

    test("turns off transitions, animations and smooth scrolling with reduced motion", async ({ browser }) => {
      const context = await browser.newContext({
        reducedMotion: "reduce",
        viewport: { width: 390, height: 844 },
      });
      const page = await context.newPage();
      await page.goto(template.path);

      const scrollBehavior = await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior);
      expect(scrollBehavior).toBe("auto");

      const selectors = ["html", "body", "#primary-nav-list", MENU_BUTTON, THEME_SWITCH, "header", "footer", "main"];
      for (const selector of selectors) {
        await expect(page.locator(selector).first()).toBeAttached();
        const durations = await page.locator(selector).first().evaluate((el) => {
          const s = getComputedStyle(el);
          return [s.transitionDuration, s.animationDuration].flatMap((v) => v.split(",").map((d) => parseFloat(d)));
        });
        for (const duration of durations) expect(duration, selector).toBe(0);
      }
      await context.close();
    });

    test("survives WCAG 1.4.12 text spacing at 320 px without horizontal scroll or clipped navigation", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(template.path);
      // The page's CSP (FR-024a) blocks the inline <style> that addStyleTag
      // injects, so the WCAG 1.4.12 overrides go in through a constructed
      // stylesheet instead, which applies the same rules without weakening CSP.
      await page.evaluate(() => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(`* {
          line-height: 1.5 !important;
          letter-spacing: 0.12em !important;
          word-spacing: 0.16em !important;
        }
        p { margin-bottom: 2em !important; }`);
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      });
      await expectNoHorizontalScroll(page);

      // Open the menu if it is collapsed at this width, then check each link fits its box.
      const button = page.locator(MENU_BUTTON);
      if (await button.isVisible()) await button.click();
      const links = page.locator('nav[aria-label="Main"] a');
      expect(await links.count()).toBeGreaterThan(0);
      for (const link of await links.all()) {
        await expect(link).toBeVisible();
        // Not clipped: the link's box has size, sits inside the viewport horizontally,
        // and no ancestor that hides overflow cuts it off.
        const clipped = await link.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return true;
          if (rect.left < -1 || rect.right > document.documentElement.clientWidth + 1) return true;
          for (let a = el.parentElement; a; a = a.parentElement) {
            const s = getComputedStyle(a);
            if (s.overflowX === "visible" && s.overflowY === "visible") continue;
            const box = a.getBoundingClientRect();
            if (rect.left < box.left - 1 || rect.right > box.right + 1) return true;
            if (rect.top < box.top - 1 || rect.bottom > box.bottom + 1) return true;
          }
          return false;
        });
        expect(clipped).toBe(false);
      }
    });
  });
}

// The contact form's interactive states (SC-009): field errors, a form-level
// error above Send, and the success panel, in both themes and at both widths.
// The contact page is a seeded page, so it lives on the fixture site (slice 9, T040); the API answers are stubbed.
const CONTACT = "http://localhost:4321/contact/";
test.describe("contact form states", () => {
  const fill = async (page: Page) => {
    await page.getByLabel("Name", { exact: true }).fill("Ada Lovelace");
    await page.getByLabel("Email", { exact: true }).fill("ada@example.com");
    await page.getByLabel("Message", { exact: true }).fill("Hello, I would like to talk about a project.");
    await page.getByLabel(/I agree that Don Coleman/).check();
  };

  for (const size of WIDTHS) {
    for (const theme of THEMES) {
      test(`has zero axe violations with field errors at ${size.name} width in the ${theme} theme`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await setTheme(page, theme);
        await page.goto(CONTACT);
        await page.getByLabel("Email", { exact: true }).fill("not-an-email");
        await page.getByRole("button", { name: "Send" }).click();
        await expect(page.locator("#contact-name-error")).toBeVisible();
        await expect(page.locator("#contact-email-error")).toBeVisible();
        await expect(page.locator("#contact-message-error")).toBeVisible();
        await expect(page.locator("#contact-consent-error")).toBeVisible();
        await expect(page.locator("#contact-status")).toHaveText("4 fields need attention.");
        await expectNoAxeViolations(page);
      });

      test(`has zero axe violations with a form-level error at ${size.name} width in the ${theme} theme`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await setTheme(page, theme);
        await page.route("**/api/contact", (route) =>
          route.fulfill({
            status: 503,
            contentType: "application/json",
            body: JSON.stringify({ ok: false, error: "unavailable" }),
          }),
        );
        await page.goto(CONTACT);
        await fill(page);
        await page.getByRole("button", { name: "Send" }).click();
        await expect(page.locator("#contact-status")).toContainText("the service is unavailable");
        await expectNoAxeViolations(page);
      });

      test(`has zero axe violations with the success panel at ${size.name} width in the ${theme} theme`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await setTheme(page, theme);
        await page.route("**/api/contact", (route) =>
          route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }),
        );
        await page.goto(CONTACT);
        await fill(page);
        await page.getByRole("button", { name: "Send" }).click();
        await expect(page.locator("#contact-success")).toBeVisible({ timeout: 5000 });
        await expectNoAxeViolations(page);
      });
    }
  }
});

// Portfolio states the TEMPLATES loop does not reach (FR-080, FR-081; T072).
// The every-part and every-setting stories and the filtered and empty index states live on the
// fixture site (port 4321, playwright.config.ts), which every run serves.
const FIXTURE = "http://localhost:4321";

// EmDash's built-in blocks (code with a file name, a table through BlockTable, a captioned image) on
// the fixture-only page /built-in-blocks/, seeded from seed/fixtures.json (slice 6, #219). Layer: a11y,
// as a second layer over tests/e2e/built-in-blocks.spec.ts, because that spec asserts the blocks are
// drawn and only axe judges the contrast and names EmDash's default block styles leave behind; the
// template rule (Principle IX; docs/testing.md, "Built-in blocks are tested as a reader sees them") makes
// every block renderer the site uses a tested template.
test.describe("built-in-blocks fixture page", () => {
  for (const size of WIDTHS) {
    for (const theme of THEMES) {
      test(`has zero axe violations at ${size.name} width in the ${theme} theme`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await setTheme(page, theme);
        await page.goto(`${FIXTURE}/built-in-blocks/`);
        await expectThemeClass(page, theme);
        await expectNoAxeViolations(page);
      });
    }
  }
});

// A seeded post page, drawn by the post template with EmDash's renderers (slice 8, T126; FR-011, B2, B4):
// `/writing/built-in-blocks/` holds the code block, the table and the captioned picture. Written first and
// failing: the post route does not read EmDash until T044, and the dark-theme caption fails contrast on
// `/built-in-blocks/` above until the block CSS (T042) replaces the page-local rule T125 removed. Zero CSP
// violations are part of the check (B4). "moved post templates on the seeded server" below extends the CSP
// check to every other moved template.
test.describe("seeded post page", () => {
  for (const size of WIDTHS) {
    for (const theme of THEMES) {
      test(`has zero axe violations and no CSP violations at ${size.name} width in the ${theme} theme`, async ({
        page,
      }) => {
        await recordCspViolations(page);
        await page.setViewportSize({ width: size.width, height: size.height });
        await setTheme(page, theme);
        const response = await page.goto(`${FIXTURE}/writing/built-in-blocks/`);
        expect(response!.status()).toBe(200);
        await expect(page.locator("[data-post-body]")).toHaveCount(1);
        await expectThemeClass(page, theme);
        await expectNoAxeViolations(page);
        expect(await cspViolations(page)).toEqual([]);
      });
    }
  }
});

// The moved post templates on the seeded server (slice 8, T084; FR-008, FR-028, SC-005): every address that
// shows a post or reads the content database, at phone and desktop width in both themes, with zero CSP
// violations. The TEMPLATES loop above holds the axe, structure and keyboard checks for the post page, the
// listings, the series and topic pages, home and About; this matrix adds the CSP check for each of them and
// the two pages the loop cannot reach: the signed draft preview (its notice and contrast) and the error
// page. The draft preview needs a signed address, which only the fixture-only page `/preview-link/` can make
// (a seeded draft's id is made at seed time). The error page is drawn here by its own address: the seeded
// server cannot make its database fail, so the failure path (status 500, no-store) is covered by
// tests/component/ServerError.test.ts, and this case covers the page's contrast and CSP.
test.describe("moved post templates on the seeded server", () => {
  const previewOf = (collection: string, slug: string) => async (page: Page): Promise<string> => {
    const response = await page.request.get(`${FIXTURE}/preview-link/?collection=${collection}&slug=${slug}`);
    expect(response.status(), "the fixture-only preview-link page answers").toBe(200);
    return `${FIXTURE}${((await response.json()) as { path: string }).path}`;
  };
  const draftPreview = previewOf("posts", "fixture-draft");
  const targets: { name: string; address: string | ((page: Page) => Promise<string>); axe: boolean; notice?: string; status?: number; h1?: number }[] = [
    { name: "post page", address: "/writing/every-part/", axe: false },
    { name: "post page without a feature image", address: "/writing/text-only/", axe: false },
    { name: "writing landing", address: "/writing/", axe: false },
    { name: "all posts", address: "/writing/all/", axe: false },
    { name: "topic page", address: "/writing/topics/technology-teams/", axe: false },
    { name: "series page", address: "/writing/drift/", axe: false },
    { name: "built-in blocks post", address: "/writing/built-in-blocks/", axe: false },
    // Slice 9 (T032, SC-004): the pages drawn from EmDash's `pages` collection are judged by axe as well, at both
    // widths and both themes, with the WCAG 2.0, 2.1 and 2.2 A and AA tags (target size included) and no CSP
    // violation: a default page, the nested page, the home page with and without body text, About with and without
    // its closing text, both contact pages, a page whose picture has no alt text, a page whose body starts with a
    // level-1 heading (a second `h1`, drawn as written, rule 32), a draft preview and the not-found page. The built-in
    // blocks page and the assessment page have their own rows in this file.
    { name: "home", address: "/", axe: true },
    { name: "home with body text", status: 200, address: "/fixture-home-text/", axe: true },
    { name: "About", address: "/about/", axe: true },
    { name: "About with an empty second part", status: 200, address: "/fixture-about-short/", axe: true },
    { name: "default page", status: 200, address: "/work-with-me/", axe: true },
    { name: "nested page", status: 200, address: "/privacy/fixture-app/", axe: true },
    { name: "contact page", status: 200, address: "/contact/", axe: true },
    { name: "second contact page", status: 200, address: "/contact-form/", axe: true },
    { name: "contact page without a note", status: 200, address: "/fixture-contact-plain/", axe: true },
    { name: "rich page (every body block)", status: 200, address: "/fixture-rich-page/", axe: true },
    { name: "page with a picture without alt text", status: 200, address: "/fixture-no-alt-page/", axe: true },
    { name: "page whose body starts with a level-1 heading", status: 200, address: "/fixture-h1-body/", axe: true, h1: 2 },
    { name: "page draft preview", status: 200, address: previewOf("pages", "fixture-draft-page"), axe: true, notice: "This page is a placeholder and will change." },
    { name: "not-found", status: 404, address: "/no-such-address/", axe: true },
    { name: "draft preview", address: draftPreview, axe: true, notice: "This post is a draft and is not on the live site." },
    // Slice 10 (T021; SC-005): every seeded published story (the retired variants included), the Projects page, a
    // draft preview of `draft` and the not-found page under /projects/.
    { name: "Projects page", status: 200, address: "/projects/", axe: true },
    { name: "project story every-part", status: 200, address: "/projects/every-part/", axe: true },
    { name: "project story every-setting", status: 200, address: "/projects/every-setting/", axe: true },
    { name: "project story minimal", status: 200, address: "/projects/minimal/", axe: true },
    { name: "project story retired", status: 200, address: "/projects/retired/", axe: true },
    { name: "project story retired-named", status: 200, address: "/projects/retired-named/", axe: true },
    { name: "project story retired-to-draft", status: 200, address: "/projects/retired-to-draft/", axe: true },
    { name: "project draft preview", status: 200, address: previewOf("projects", "draft"), axe: true, notice: "This project is not published yet and will change." },
    { name: "project not-found", status: 404, address: "/projects/no-such-project/", axe: true },
    { name: "error page", address: "/500/", axe: true },
    { name: "self-assessment page", address: "/interactive/wayfinder/", axe: true },
  ];
  for (const target of targets) {
    for (const size of WIDTHS) {
      for (const theme of THEMES) {
        test(`${target.name}: no CSP violations${target.axe ? " and zero axe violations" : ""} at ${size.name} width in the ${theme} theme`, async ({
          page,
        }) => {
          await recordCspViolations(page);
          await page.setViewportSize({ width: size.width, height: size.height });
          await setTheme(page, theme);
          const address = typeof target.address === "string" ? `${FIXTURE}${target.address}` : await target.address(page);
          const response = await page.goto(address);
          // A project target names its status: a story that is not drawn answers 404, and axe passes the 404 page.
          if (target.status) expect(response?.status(), address).toBe(target.status);
          await expectThemeClass(page, theme);
          await expect(page.locator("main h1")).toHaveCount(target.h1 ?? 1);
          if (target.notice) await expect(page.getByText(target.notice)).toBeVisible();
          if (target.axe) await expectNoAxeViolations(page);
          expect(await cspViolations(page)).toEqual([]);
        });
      }
    }
  }
});

// Slice 11 (T014, HA1): the home page as the new seed draws it, Now from the newest published entry with its open-to line and
// Start here with four reading paths, judged by axe with the WCAG 2.0, 2.1 and 2.2 A and AA tags, both widths and both themes.
// `/`, `/about/` and the assessment page are scanned in the matrix above and stay as they are (regression guards).
test.describe("home with Now and four reading paths on the seeded server", () => {
  for (const size of WIDTHS) {
    for (const theme of THEMES) {
      test(`has zero axe violations and no CSP violation at ${size.name} width in the ${theme} theme`, async ({ page }) => {
        await recordCspViolations(page);
        await page.setViewportSize({ width: size.width, height: size.height });
        await setTheme(page, theme);
        await page.goto(`${FIXTURE}/`);
        await expectThemeClass(page, theme);
        await expect(page.locator("[data-start-here] [data-reading-path]")).toHaveCount(4);
        await expect(page.locator("[data-now-open-to] a")).toHaveAttribute("href", "/contact/");
        await expectNoAxeViolations(page);
        expect(await cspViolations(page)).toEqual([]);
      });
    }
  }
});

test.describe("portfolio states", () => {
  const states = [
    { name: "the every-part fixture story", path: "/projects/every-part/" },
    // A live demo link cannot share a page with a stand-in link, so it has its own story (SC-006).
    { name: "the every-setting fixture story", path: "/projects/every-setting/" },
    { name: "the retired fixture story", path: "/projects/retired/" },
    { name: "the retired fixture story with a named replacement", path: "/projects/retired-named/" },
    { name: "the retired fixture story whose replacement is a draft", path: "/projects/retired-to-draft/" },
    { name: "the minimal fixture story", path: "/projects/minimal/" },
    { name: "the full fixture index", path: "/projects/" },
    { name: "the filtered index", path: "/projects/?theme=tooling" },
    { name: "the empty index (unknown theme)", path: "/projects/?theme=nonsense" },
  ];
  for (const state of states) {
    for (const size of WIDTHS) {
      for (const theme of THEMES) {
        test(`has zero axe violations on ${state.name} at ${size.name} width in the ${theme} theme`, async ({
          page,
        }) => {
          await page.setViewportSize({ width: size.width, height: size.height });
          await setTheme(page, theme);
          const response = await page.goto(`${FIXTURE}${state.path}`);
          expect(response?.status(), state.path).toBe(200);
          await expectThemeClass(page, theme);
          if (state.path.startsWith("/projects/?")) {
            await expect(page.locator("project-filter[data-ready]")).toHaveCount(1);
          }
          await expectNoAxeViolations(page);
        });
      }
    }
  }

  test("every-part story survives 400% zoom (320 px) with text spacing: no sideways scroll, headings and comparison visible", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`${FIXTURE}/projects/every-part/`);
    await page.evaluate(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`* {
        line-height: 1.5 !important;
        letter-spacing: 0.12em !important;
        word-spacing: 0.16em !important;
      }
      p { margin-bottom: 2em !important; }`);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    });
    await expectNoHorizontalScroll(page);
    const headings = page.locator("main h2");
    const count = await headings.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i += 1) {
      const heading = headings.nth(i);
      await heading.scrollIntoViewIfNeeded();
      await expect(heading).toBeVisible();
      const fits = await heading.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= document.documentElement.clientWidth + 1;
      });
      expect(fits, `heading ${i}`).toBe(true);
    }
    const comparison = page.getByRole("region", { name: "Table 1", exact: true });
    await comparison.scrollIntoViewIfNeeded();
    await expect(comparison).toBeVisible();
    expect(await comparison.evaluate((el) => el.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)).toBe(true);
    await expectNoHorizontalScroll(page);
  });

  test("the retired fixture story reflows at 320 CSS px and at 200% zoom (FR-013)", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`${FIXTURE}/projects/retired/`);
    await expect(page.locator("[data-retired-note]")).toBeVisible();
    await expectNoHorizontalScroll(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setDeviceMetricsOverride", { width: 640, height: 360, deviceScaleFactor: 2, mobile: false });
    await expectNoHorizontalScroll(page);
  });

  test("Tab reaches the comparison region on the every-part story", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(`${FIXTURE}/projects/every-part/`);
    const region = page.getByRole("region", { name: "Table 1", exact: true });
    for (let i = 0; i < 80; i += 1) {
      await page.keyboard.press("Tab");
      if (await region.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(region).toBeFocused();
    await expect(region).toBeInViewport();
  });

  for (const path of ["/projects/every-part/", "/projects/"]) {
    test(`focus is never hidden under sticky or fixed content on ${path}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(`${FIXTURE}${path}`);
      const seen = new Set<string>();
      for (let i = 0; i < 120; i += 1) {
        await page.keyboard.press("Tab");
        // Focus scrolling is smooth where motion is allowed: let it settle first.
        await page.evaluate(
          () =>
            new Promise<void>((resolve) => {
              let last = -1;
              let steady = 0;
              const tick = () => {
                steady = scrollY === last ? steady + 1 : 0;
                last = scrollY;
                if (steady >= 5) resolve();
                else requestAnimationFrame(tick);
              };
              tick();
            }),
        );
        const stop = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return null;
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return null;
          const x = Math.min(Math.max(rect.left + rect.width / 2, 0), innerWidth - 1);
          const y = Math.min(Math.max(rect.top + Math.min(rect.height / 2, 20), 0), innerHeight - 1);
          const top = document.elementFromPoint(x, y);
          const covered = !top || !(el.contains(top) || top.contains(el));
          const by = top ? `${top.tagName}.${String(top.className).slice(0, 60)}[${Object.keys((top as HTMLElement).dataset).join(",")}]` : "nothing";
          return { id: `${el.tagName}#${el.id}.${el.className}|${el.textContent?.slice(0, 20)}`, covered, by, y };
        });
        if (!stop) continue;
        if (seen.has(stop.id)) break;
        seen.add(stop.id);
        expect(stop.covered, `focused ${stop.id} is covered by ${stop.by} at y=${stop.y}`).toBe(false);
      }
      expect(seen.size).toBeGreaterThan(3);
    });
  }
});
