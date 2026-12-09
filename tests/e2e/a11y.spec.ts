// Accessibility gate (successor of placeholder.a11y.spec.ts). Runs axe with every WCAG 2.0/2.1/2.2 A and AA tag
// plus axe's best-practice rules (the list is in axe.ts)
// (FR-020, FR-020a, FR-020b, FR-021, FR-021a, FR-022a, FR-027, SC-002; contracts/verify-gate.md). What this file holds:
//   - the sitemap-driven scan: every address in the sitemap at phone and desktop width in both themes, each also
//     checked for CSP violations, status, one h1 (none outside main, and the first heading an h1) and no CSS
//     transition while loading; and the list of addresses outside
//     the sitemap, scanned the same way;
//   - four per-template tests, run once for every page template: structure (one main, one h1, no skipped heading
//     levels, a non-empty title, lang="en"), readable with JavaScript off with an axe scan, no sideways scroll at 200%
//     zoom, and no clipped navigation or sideways scroll with WCAG 1.4.12 text spacing;
//   - the shell checks (menu open, skip link, forced colours, reduced motion), run on the three shell templates only
//     (SHELL_TEMPLATES);
//   - the contact, portfolio and blog templates, and the blog states the default views do not show.
import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { AXE_TAGS } from "./axe.ts";
import { FIXTURE_SITE, SHELL_TEMPLATES, TEMPLATES } from "./templates.ts";
import { expectThemeClass, setTheme, type Theme } from "./color-theme.ts";
import { recordCspViolations, cspViolations } from "./csp-violations.ts";
import { stubQuestionsApi, type StubResponse } from "./questions-stub.ts";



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
  const results = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
  expect(results.violations).toEqual([]);
}

async function expectNoHorizontalScroll(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

// One scan per address, width and theme, driven from the fixture site's own /sitemap.xml, so a new page is
// covered without editing a list (issue #261). Playwright can parameterise only from data available when the
// file loads (https://playwright.dev/docs/test-parameterize) and `--list` collects tests with no server
// running, so the titles are fixed (a slice number, a width and a theme) and each slice test fetches the
// sitemap at run time and loops over its share, one `test.step` per address. Soft assertions let one slice
// report every failing address; the step title and each message carry the address. The same helper records
// the three things every page load must show: no Content Security Policy violation, no CSS transition while
// loading (a half-faded colour once read 4.23:1 on the home call to action, so axe would sample it), and zero
// axe violations.
const SLICES = 8;
const MAX_SLICE = 12;

type Size = (typeof WIDTHS)[number];

type ScanExpectation = {
  /** The status the address must answer; undefined checks nothing. */
  status?: number;
  /** The number of `main h1` elements (1 unless an address says otherwise). */
  h1?: number;
  /** A notice that must be visible. */
  notice?: string;
  /** A selector that must match once before axe runs. */
  ready?: string;
  /** The number of `[data-post-body]` elements, when the address is a post. */
  postBody?: number;
  /** Axe findings this address is allowed. A node is dropped only when its rule id and target selector both match. */
  axeExceptions?: { rule: string; selector: string; why: string }[];
};

// The two addresses that differ from the default, as fixed literals (never computed from the seed):
// a page whose body starts with a level-1 heading draws a second h1 as written (rule 32), and the seeded
// built-in-blocks post holds exactly one post body.
const EXPECTED: Record<string, ScanExpectation> = {
  "/fixture-h1-body/": { h1: 2 },
  "/writing/built-in-blocks/": { postBody: 1 },
  // The one recorded axe exception. The About template draws the Career heading as an h3 whatever the body holds, so
  // when the body has no h2 the h3 follows the page h1 directly and axe's heading-order fails on it. Tracked in
  // issue #273 (https://github.com/drcdev/dcc-web/issues/273); the fix for #273 removes this exception.
  "/fixture-about-short/": {
    axeExceptions: [
      {
        rule: "heading-order",
        selector: "#career-heading",
        why: "the template draws Career as an h3 after the page h1 when the body has no h2 (#273)",
      },
    ],
  },
};

async function scanAddress(page: Page, address: string, size: Size, theme: Theme, expected: ScanExpectation = {}) {
  const shown = address.replace(FIXTURE_SITE, "");
  test.info().annotations.push({ type: "axe-scan", description: `${shown} ${size.width} ${theme}` });
  await recordCspViolations(page);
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
  const response = await page.goto(address.startsWith("http") ? address : `${FIXTURE_SITE}${address}`);
  if (expected.status !== undefined) expect.soft(response?.status(), `${shown}: status`).toBe(expected.status);
  await expectThemeClass(page, theme);
  await expect.soft(page.locator("main h1"), `${shown}: main h1 count`).toHaveCount(expected.h1 ?? 1);
  // Generic heading structure, at every address: no h1 outside main, and the first heading is an h1.
  await expect.soft(page.locator("h1:not(main h1)"), `${shown}: no h1 outside main`).toHaveCount(0);
  expect
    .soft(
      await page.locator("h1, h2, h3, h4, h5, h6").first().evaluate((el) => el.tagName).catch(() => "none"),
      `${shown}: the first heading is an h1`,
    )
    .toBe("H1");
  if (expected.postBody !== undefined) {
    await expect.soft(page.locator("[data-post-body]"), `${shown}: post body count`).toHaveCount(expected.postBody);
  }
  if (expected.notice) await expect.soft(page.getByText(expected.notice), `${shown}: notice`).toBeVisible();
  if (expected.ready) await expect.soft(page.locator(expected.ready), `${shown}: ready`).toHaveCount(1);
  // Longer than any transition on the site (300 ms), so a late one is caught.
  await page.waitForTimeout(500);
  const started = await page.evaluate(() => (window as unknown as { __transitions: string[] }).__transitions);
  expect.soft(started, `${shown}: CSS transitions while loading`).toEqual([]);
  const results = await new AxeBuilder({ page }).withTags([...AXE_TAGS]).analyze();
  // Drop only the nodes an exception names; any other node of the same rule still fails.
  const violations = results.violations
    .map((v) => ({
      ...v,
      nodes: v.nodes.filter(
        (n) => !(expected.axeExceptions ?? []).some((e) => e.rule === v.id && e.selector === n.target.join(" ")),
      ),
    }))
    .filter((v) => v.nodes.length > 0);
  expect
    .soft(
      violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
      `${shown}: axe violations`,
    )
    .toEqual([]);
  expect.soft(await cspViolations(page), `${shown}: CSP violations`).toEqual([]);
}

async function sitemapPaths(request: APIRequestContext): Promise<string[]> {
  const response = await request.get(`${FIXTURE_SITE}/sitemap.xml`);
  expect(response.status(), "/sitemap.xml answers").toBe(200);
  const xml = await response.text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1].replace(/&amp;/g, "&")).pathname);
  return [...new Set(paths)].sort();
}

// Addresses the sitemap never lists, each a fixed literal: error and not-found pages, signed draft previews and
// the two states of the filtered Projects index that need a query string. A signed preview needs the fixture-only
// page `/preview-link/` (a seeded draft's id is made at seed time). The error page is drawn by its own address:
// the seeded server cannot make its database fail, so the failure path (500, no-store) is covered by
// tests/component/ServerError.test.ts, and this case covers the page's contrast and CSP.
const previewOf = (collection: string, slug: string) => async (page: Page): Promise<string> => {
  const response = await page.request.get(`${FIXTURE_SITE}/preview-link/?collection=${collection}&slug=${slug}`);
  expect(response.status(), "the fixture-only preview-link page answers").toBe(200);
  return `${FIXTURE_SITE}${((await response.json()) as { path: string }).path}`;
};
const OUTSIDE_SITEMAP: { name: string; address: string | ((page: Page) => Promise<string>); expected: ScanExpectation }[] = [
  { name: "not-found", address: "/nope/", expected: { status: 404 } },
  { name: "project not-found", address: "/projects/no-such-project/", expected: { status: 404 } },
  { name: "error page", address: "/500/", expected: {} },
  {
    name: "page draft preview",
    address: previewOf("pages", "fixture-draft-page"),
    expected: { status: 200, notice: "This page is a placeholder and will change." },
  },
  {
    name: "draft preview",
    address: previewOf("posts", "fixture-draft"),
    expected: { notice: "This post is a draft and is not on the live site." },
  },
  {
    name: "project draft preview",
    address: previewOf("projects", "draft"),
    expected: { status: 200, notice: "This project is not published yet and will change." },
  },
  { name: "the filtered index", address: "/projects/?theme=tooling", expected: { status: 200, ready: "project-filter[data-ready]" } },
  {
    name: "the empty index (unknown theme)",
    address: "/projects/?theme=nonsense",
    expected: { status: 200, ready: "project-filter[data-ready]" },
  },
];

test.describe("axe scan of every sitemap address", () => {
  test("the sitemap lists every template but the not-found page, and no outside-sitemap address", async ({ request }) => {
    const paths = await sitemapPaths(request);
    expect(paths.length, "the sitemap lists addresses").toBeGreaterThan(0);
    for (const template of TEMPLATES) {
      if (template.name === "not-found") continue;
      expect(paths, `the sitemap lists the ${template.name} template`).toContain(new URL(template.path).pathname);
    }
    for (const outside of OUTSIDE_SITEMAP) {
      if (typeof outside.address !== "string") continue;
      // The whole address, query string included: `/projects/?theme=tooling` is a state of a sitemap
      // address, not the same address.
      expect(paths, `${outside.name} is outside the sitemap, so it must not be scanned twice`).not.toContain(
        outside.address,
      );
    }
    expect(Math.ceil(paths.length / SLICES), "addresses per slice").toBeLessThanOrEqual(MAX_SLICE);
  });

  for (const size of WIDTHS) {
    for (const theme of THEMES) {
      for (let slice = 0; slice < SLICES; slice += 1) {
        test(`slice ${slice + 1} of ${SLICES} at ${size.name} width in the ${theme} theme`, async ({ page, request }) => {
          test.setTimeout(180_000);
          const paths = (await sitemapPaths(request)).filter((_, index) => index % SLICES === slice);
          for (const path of paths) {
            await test.step(path, async () => {
              await scanAddress(page, path, size, theme, { status: 200, ...EXPECTED[path] });
            });
          }
        });
      }
    }
  }
});

test.describe("axe scan of the addresses outside the sitemap", () => {
  for (const outside of OUTSIDE_SITEMAP) {
    for (const size of WIDTHS) {
      for (const theme of THEMES) {
        test(`${outside.name}: no CSP violations, no transitions and zero axe violations at ${size.name} width in the ${theme} theme`, async ({
          page,
        }) => {
          const address = typeof outside.address === "string" ? outside.address : await outside.address(page);
          await scanAddress(page, address, size, theme, outside.expected);
        });
      }
    }
  }
});

for (const template of TEMPLATES) {
  test.describe(`${template.name} template`, () => {
    test('has one main landmark, one h1 with no skipped heading levels, a non-empty title and lang="en"', async ({ page }) => {
      await page.goto(template.path);
      await expect.soft(page.locator("main"), "exactly one main landmark").toHaveCount(1);
      await expect.soft(page.locator("h1"), "exactly one h1").toHaveCount(1);
      const levels = await page.evaluate(() =>
        Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6")).map((el) => Number(el.tagName.slice(1))),
      );
      let previous = 0;
      for (const level of levels) {
        expect.soft(level - previous, "no skipped heading level").toBeLessThanOrEqual(1);
        previous = level;
      }
      expect.soft((await page.title()).trim().length, "a non-empty title").toBeGreaterThan(0);
      await expect.soft(page.locator("html"), 'lang="en" on the root element').toHaveAttribute("lang", "en");
    });

    test("is readable with JavaScript off, and has zero axe violations without scripts, at phone width", async ({ browser }) => {
      const viewport = { width: 390, height: 844 };
      const stripScripts = (html: string) => html.replace(/<script\b[\s\S]*?<\/script>/gi, "");

      // 1. The genuine no-JavaScript render.
      const noJs = await browser.newContext({ javaScriptEnabled: false, viewport });
      const noJsPage = await noJs.newPage();
      await noJsPage.goto(template.path);
      await expect.soft(noJsPage.locator(MENU_BUTTON), "no menu button").toBeHidden();
      await expect.soft(noJsPage.locator("#primary-nav-list"), "the navigation list is shown").toBeVisible();
      expect.soft((await noJsPage.locator("main").innerText()).trim().length, "main has text").toBeGreaterThan(0);
      await expect.soft(noJsPage.locator("main h1"), "the h1 is shown").toBeVisible();
      await expect.soft(noJsPage.getByRole("banner"), "the banner is shown").toBeVisible();
      await expect.soft(noJsPage.getByRole("contentinfo"), "one footer").toHaveCount(1);
      await expect.soft(noJsPage.locator("html"), "dark").toHaveClass(/\bdark\b/);
      await expect.soft(noJsPage.locator("html"), "not js").not.toHaveClass(/\bjs\b/);
      await expect.soft(noJsPage.locator("button:visible:enabled"), "no usable button").toHaveCount(0);
      await expectNoHorizontalScroll(noJsPage);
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

// The shell is the same header, footer, menu and skip link on every template, so these run on three that draw
// the three page shells (SHELL_TEMPLATES in templates.ts), not on all of them.
test.describe("shell on three representative templates", () => {
  for (const template of SHELL_TEMPLATES) {
    for (const theme of THEMES) {
      test(`${template.name}: has zero axe violations with the mobile menu open at phone width in the ${theme} theme`, async ({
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

    test(`${template.name}: makes the skip link the first Tab stop, with an accessible name and a visible focus style`, async ({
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

    test(`${template.name}: keeps focus outlines and controls visible in forced-colours mode`, async ({ browser }) => {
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

    test(`${template.name}: turns off transitions, animations and smooth scrolling with reduced motion`, async ({ browser }) => {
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
  }
});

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

test.describe("portfolio states", () => {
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

// Blog checks axe does not make (specs/008-blog/tasks.md T092; FR-019, FR-047 to FR-051, FR-054, SC-006), over every
// `writing-*` row of tests/e2e/templates.ts, so rows added later are covered without editing this file. The per-template
// tests read structure, sizes, durations, borders and alt text, which no theme changes, so each runs once, in the default
// theme; colour and contrast per theme are axe's, in the sitemap scan (issue #261).
test.describe("blog templates (FR-019, FR-047 to FR-054)", () => {
  const SUFFIX = " · Don Coleman";

  const noSidewaysScroll = async (page: Page) => {
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  };

  /** Waits for the copy buttons, which a script shows, so the checks see the page as a reader does. */
  async function copyButtonsReady(page: Page) {
    if ((await page.locator("figure[data-code-block]").count()) > 0) {
      await page.locator("figure[data-code-block] button").first().waitFor({ state: "visible" });
    }
  }

  const blogTemplates = TEMPLATES.filter((t) => t.name.startsWith("writing-"));
  test("the blog templates are listed in tests/e2e/templates.ts", () => {
    expect(blogTemplates.length).toBeGreaterThan(0);
  });

  for (const template of blogTemplates) {
    test.describe(`${template.name} template (blog checks)`, () => {
        test("has one h1, no skipped heading levels, and the document title of FR-048", async ({ page }) => {
          await page.goto(template.path);
          await expect(page.locator("h1")).toHaveCount(1);
          const levels = await page.evaluate(() =>
            Array.from(document.querySelectorAll("main h1,main h2,main h3,main h4,main h5,main h6")).map((el) =>
              Number(el.tagName.slice(1)),
            ),
          );
          expect(levels[0]).toBe(1);
          let previous = 0;
          for (const level of levels) {
            expect(level - previous).toBeLessThanOrEqual(1);
            previous = level;
          }
          const title = await page.title();
          expect(title.endsWith(SUFFIX)).toBe(true);
          expect(title.length).toBeGreaterThan(SUFFIX.length);
          if (template.name.startsWith("writing-post")) {
            const h1 = (await page.locator("h1").innerText()).replace(/\s+/g, " ").trim();
            expect(title).toBe(`${h1}${SUFFIX}`);
          }
        });

        test("has the skip link, one banner, one main and one footer landmark", async ({ page }) => {
          await page.goto(template.path);
          await expect(page.getByRole("link", { name: "Skip to main content" })).toHaveCount(1);
          await expect(page.getByRole("banner")).toHaveCount(1);
          await expect(page.getByRole("main")).toHaveCount(1);
          await expect(page.getByRole("contentinfo")).toHaveCount(1);
        });

        test("tabs through every control in DOM and visual order, each with the site's focus indicator", async ({
          page,
        }) => {
          await page.goto(template.path);
          await copyButtonsReady(page);
          const stops: { index: number; top: number; inHeader: boolean; outline: string; width: number; label: string; sticky: boolean }[] = [];
          const count = await page.evaluate(
            () =>
              document.querySelectorAll(
                'a[href], button:not([hidden]), [tabindex="0"], input, select, textarea, summary',
              ).length,
          );
          for (let i = 0; i < count + 4; i += 1) {
            await page.keyboard.press("Tab");
            const stop = await page.evaluate(() => {
              const el = document.activeElement as HTMLElement | null;
              if (!el || el === document.body) return null;
              const all = Array.from(document.querySelectorAll("*"));
              // A post card draws its focus outline on the card, not on its title link (spec 049).
              const style = getComputedStyle(el.matches("[data-post-link]") ? (el.closest("[data-post-card], [data-lead-story]") ?? el) : el);
              return {
                index: all.indexOf(el),
                // Cards in one grid row are read one after the other, so a card's pills sit below
                // the next card's title. Order is judged by the card a control sits in (FR-049).
                top: (el.closest("[data-post-card], [data-lead-story]") ?? el).getBoundingClientRect().top + window.scrollY,
                inHeader: !!el.closest("header, a[href='#main']") || el.matches("a[href='#main'], .sr-only"),
                outline: style.outlineStyle,
                width: parseFloat(style.outlineWidth),
                // The questions panel is a sticky sidebar from 1280 px, so its top moves with the scroll position;
                // its place in the page is checked in questions.spec.ts (P03, P21).
                sticky: !!el.closest("[data-questions]"),
                label: `${el.tagName.toLowerCase()} ${(el.getAttribute("href") ?? el.textContent ?? "").trim().slice(0, 40)}`,
              };
            });
            if (!stop) break;
            if (stops.length && stops.at(-1)!.index === stop.index) break;
            stops.push(stop);
          }
          expect(stops.length).toBeGreaterThan(3);
          let previous = -1;
          let previousTop = 0;
          let previousLabel = "";
          for (const stop of stops) {
            expect(stop.index, "DOM order").toBeGreaterThan(previous);
            previous = stop.index;
            expect(stop.outline, "focus indicator style").not.toBe("none");
            expect(stop.width, "focus indicator width").toBeGreaterThanOrEqual(2);
            if (!stop.inHeader && !stop.sticky) {
              expect(stop.top + 6, `visual order at ${stop.label}, after ${previousLabel}`).toBeGreaterThanOrEqual(previousTop);
              previousTop = stop.top;
              previousLabel = stop.label;
            }
          }
        });

        test("gives pills, share and copy buttons, pagination and the feed link a 24 by 24 px target", async ({
          page,
        }) => {
          await page.goto(template.path);
          await copyButtonsReady(page);
          const small = await page.evaluate(() => {
            const selector = [
              "[data-topic-pill]",
              "[data-series-banner] a",
              "[data-series-intro] a",
              "[data-author-card] a",
              "[data-share] a",
              "[data-share] button",
              "figure[data-code-block] button",
              'nav[aria-label="Pagination"] a',
              'nav[aria-label="Pagination"] [aria-current]',
              'a[href$="rss.xml"]',
            ].join(",");
            return Array.from(document.querySelectorAll<HTMLElement>(selector))
              .map((el) => ({ name: el.textContent?.trim().slice(0, 30), rect: el.getBoundingClientRect() }))
              .filter(({ rect }) => rect.width > 0 && rect.height > 0 && (rect.width < 24 || rect.height < 24))
              .map(({ name, rect }) => `${name}: ${Math.round(rect.width)}x${Math.round(rect.height)}`);
          });
          expect(small).toEqual([]);
        });

        test("runs no transition or animation with reduced motion", async ({ browser }) => {
          const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
          const page = await context.newPage();
          await page.goto(template.path);
          const moving = await page.evaluate(() =>
            Array.from(document.querySelectorAll<HTMLElement>("body *"))
              .filter((el) => {
                const s = getComputedStyle(el);
                return [s.transitionDuration, s.animationDuration]
                  .flatMap((v) => v.split(",").map((d) => parseFloat(d)))
                  .some((d) => d > 0);
              })
              .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`),
          );
          expect(moving).toEqual([]);
          await context.close();
        });

        test("keeps a visible border or outline on pills, marks, notices and code and card edges in forced colours", async ({
          browser,
        }) => {
          const context = await browser.newContext({ forcedColors: "active", viewport: { width: 390, height: 844 } });
          const page = await context.newPage();
          await page.goto(template.path);
          const bare = await page.evaluate(() => {
            const selector = [
              "[data-topic-pill]",
              "[data-featured-mark]",
              "[data-draft-label]",
              "[data-draft-notice]",
              "[data-post-card]",
              "[data-code-block]",
              ".table-wrapper",
            ].join(",");
            const edge = (side: "top" | "right" | "bottom" | "left", s: CSSStyleDeclaration) => {
              const width = parseFloat(s.getPropertyValue(`border-${side}-width`));
              const style = s.getPropertyValue(`border-${side}-style`);
              return width > 0 && style !== "none" && style !== "hidden";
            };
            return Array.from(document.querySelectorAll<HTMLElement>(selector))
              .filter((el) => {
                const s = getComputedStyle(el);
                const outlined = s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0;
                const bordered = (["top", "right", "bottom", "left"] as const).some((side) => edge(side, s));
                return !outlined && !bordered;
              })
              .map((el) => `${el.tagName.toLowerCase()} ${el.getAttribute("class")?.slice(0, 50) ?? ""}`);
          });
          expect(bare).toEqual([]);
          // Focus indicators survive as well.
          await page.keyboard.press("Tab");
          const focus = await page.evaluate(() => {
            const s = getComputedStyle(document.activeElement as HTMLElement);
            return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
          });
          expect(focus.style).not.toBe("none");
          expect(focus.width).toBeGreaterThanOrEqual(2);
          await context.close();
        });

        test("reflows at 320 px with WCAG 1.4.12 text spacing, without clipping or truncating the title card", async ({
          page,
        }) => {
          await page.setViewportSize({ width: 320, height: 640 });
          await page.goto(template.path);
          await noSidewaysScroll(page);
          // The page's CSP blocks an injected <style>, so the overrides go in as a constructed stylesheet.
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
          await noSidewaysScroll(page);
          const clipped = await page.evaluate(() => {
            const headings = Array.from(document.querySelectorAll<HTMLElement>("main h1, [data-post-card] h2, [data-post-card] h3"));
            return headings
              .filter((el) => {
                const s = getComputedStyle(el);
                if (s.textOverflow === "ellipsis" || s.webkitLineClamp !== "none" && s.webkitLineClamp !== "") return true;
                if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) return true;
                const rect = el.getBoundingClientRect();
                for (let a = el.parentElement; a; a = a.parentElement) {
                  const p = getComputedStyle(a);
                  if (p.overflowX === "visible" && p.overflowY === "visible") continue;
                  const box = a.getBoundingClientRect();
                  if (rect.left < box.left - 1 || rect.right > box.right + 1 || rect.bottom > box.bottom + 1) return true;
                }
                return false;
              })
              .map((el) => el.textContent?.slice(0, 40));
          });
          expect(clipped).toEqual([]);
        });

        test("exposes alt text and keeps the layout intact when every image request fails", async ({ page }) => {
          await page.route("**/*", (route) =>
            route.request().resourceType() === "image" ? route.abort() : route.continue(),
          );
          await page.setViewportSize({ width: 390, height: 844 });
          await page.goto(template.path);
          await noSidewaysScroll(page);
          // Content images need a real text alternative. Series images are decorative (spec 025
          // FR-006): an empty alt that is present, nothing that would announce them, not
          // focusable and not a link of their own.
          const { missingAlt, announcedDecorative } = await page.evaluate(() => {
            const images = Array.from(document.querySelectorAll("main img"));
            return {
              missingAlt: images
                .filter((img) => !img.hasAttribute("data-series-image"))
                // The seeded post `fixture-no-alt` has a feature picture with no alt text, which its cards draw as
                // decorative (slice 8, FR-013). Only that card's picture is let through, and only when it carries
                // the alt ATTRIBUTE with an empty value: a picture with no attribute at all still fails.
                .filter(
                  (img) =>
                    !(
                      img.hasAttribute("alt") &&
                      img.getAttribute("alt") === "" &&
                      img.closest("[data-post-card], [data-lead-story]")?.querySelector('a[href="/writing/fixture-no-alt/"]')
                    ),
                )
                .filter((img) => !(img.getAttribute("alt") ?? "").trim())
                .map((img) => img.getAttribute("src")),
              announcedDecorative: images
                .filter((img) => img.hasAttribute("data-series-image"))
                .filter(
                  (img) =>
                    img.getAttribute("alt") !== "" ||
                    ["aria-label", "aria-labelledby", "title", "role", "tabindex"].some((a) => img.hasAttribute(a)) ||
                    img.closest("a, button") !== null,
                )
                .map((img) => img.getAttribute("src")),
            };
          });
          expect(missingAlt).toEqual([]);
          expect(announcedDecorative).toEqual([]);
          await expect(page.locator("h1")).toBeVisible();
          await page.setViewportSize({ width: 1280, height: 800 });
          await noSidewaysScroll(page);
        });

      if (template.name === "writing-post") {
        for (const theme of THEMES) {
          test(`F9: author and share links keep readable contrast on hover in the ${theme} theme`, async ({ page }) => {
            await setTheme(page, theme);
            await page.goto(template.path);
            const links = page.locator("[data-post-footer] a");
            const count = await links.count();
            for (let i = 0; i < count; i++) {
              await links.nth(i).hover();
              const results = await new AxeBuilder({ page })
                .include("[data-post-footer]")
                .withRules(["color-contrast"])
                .analyze();
              expect(results.violations, `link ${i}`).toEqual([]);
            }
          });
        }
      }

      test("loads only the site's own scripts, plus the copy module on a post page (FR-054)", async ({ page }) => {
        await page.goto(template.path);
        const scripts = await page.evaluate(() =>
          Array.from(document.querySelectorAll("script")).map((s) => ({
            src: s.getAttribute("src") ?? "",
            type: s.getAttribute("type") ?? "",
            inline: !s.getAttribute("src"),
          })),
        );
        for (const script of scripts) {
          if (script.src) {
            const url = new URL(script.src, page.url());
            const own = url.origin === new URL(page.url()).origin;
            const analytics = url.origin === "https://static.cloudflareinsights.com";
            expect(own || analytics, script.src).toBe(true);
          }
        }
        // One pre-paint theme script; the rest are bundled modules (copy, and later share).
        expect(scripts.filter((s) => s.inline && s.type !== "module")).toHaveLength(1);
        const modules = scripts.filter((s) => s.type === "module");
        // The site's existing modules (menu, theme switch) are counted on a page with no blog parts;
        // a post page may add the copy, share and questions-panel modules, nothing else.
        await page.goto(`${FIXTURE_SITE}/about/`);
        const existing = await page.locator("script[type=module]").count();
        await page.goto(template.path);
        expect(modules.length).toBeLessThanOrEqual(existing + (template.name.startsWith("writing-post") ? 3 : 0));
        // The copy module is present exactly where a code block is.
        const hasCode = (await page.locator("figure[data-code-block]").count()) > 0;
        if (hasCode) expect(modules.length).toBeGreaterThanOrEqual(1);
      });
    });
  }

  // Series markers and reflow (spec 013 US3; FR-010, FR-016d). axe over these pages runs in
  // the sitemap scan above; these checks cover the markers' text and size (contrast per theme is axe's), and reflow.
  // On the seeded server (slice 8, FR-028): `every-part` is a post in the Drift series.
  const SERIES_POST = `${FIXTURE_SITE}/writing/every-part/`;
  const MARKER_PAGES = [`${FIXTURE_SITE}/writing/`, `${FIXTURE_SITE}/writing/all/`, SERIES_POST] as const;
  for (const path of MARKER_PAGES) {
    test(`${path} shows a series marker with readable text`, async ({ page }) => {
      await page.goto(path);
      const marker = page.locator("[data-series-marker]").first();
      await expect(marker).toBeVisible();
      await expect(marker).toHaveText(/^Series: (Drift|Convergence)$/);
      expect(await marker.getAttribute("aria-label")).toBeNull();
      const box = await marker.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(24);
      expect(box!.height).toBeGreaterThanOrEqual(24);
    });
  }

  const REFLOW_PAGES = [`${FIXTURE_SITE}/writing/`, `${FIXTURE_SITE}/writing/drift/`, SERIES_POST, `${FIXTURE_SITE}/`] as const;
  for (const path of REFLOW_PAGES) {
    test(`${path} reflows with no horizontal scroll at 320px`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto(path);
      await noSidewaysScroll(page);
    });

    test(`${path} reflows with no horizontal scroll at 200% zoom`, async ({ page }) => {
      // 200% zoom of a 1280px window is a 640px layout; the 320px case above is the narrowest.
      await page.setViewportSize({ width: 640, height: 800 });
      await page.goto(path);
      await noSidewaysScroll(page);
    });
  }

  test("the writing landing lead keeps heading levels in order and has no axe violations", async ({ page }) => {
    await page.goto(`${FIXTURE_SITE}/writing/`);
    const levels = await page
      .locator("main h1, main h2, main h3")
      .evaluateAll((els) => els.map((el) => Number(el.tagName.slice(1))));
    expect(levels[0]).toBe(1);
    for (let i = 1; i < levels.length; i++) expect(levels[i]! - levels[i - 1]!).toBeLessThanOrEqual(1);
    const intro = page.locator("[data-series-intro]");
    await expect(intro.getByRole("heading", { level: 3 })).toHaveCount(2);
    const results = await new AxeBuilder({ page }).include("[data-series-intro]").analyze();
    expect(results.violations).toEqual([]);
  });

});

// Blog states the default views do not show (specs/008-blog/tasks.md T093; FR-039, FR-014; slice 8 FR-028), kept from
// the former blog-fixture.a11y.spec.ts. The axe scans of the three listing pages below (all posts page 2, the page-2 topic
// of 16 posts on `agentic-ai`, and a free-form topic page) are the sitemap scan's: all three addresses are in the sitemap,
// and their menu-open and JavaScript-off scans are the shell and per-template tests above (issue #261). What stays here is
// what no scan of the sitemap reaches:
//   (a) the structure and 320 px checks on those three addresses;
//   (b) the questions panel states and the open disclosure, whose markup exists only after a press;
//   (c) the empty listing states: a series and a topic with no posts, and the same topic with an empty header menu.
//       The seed holds posts for every configured topic and both series, so no seeded address is empty. They are drawn by
//       a fixture-only page, /empty-listing-probe/ (tests/fixtures/server/empty-listing-probe.astro, copied by
//       scripts/build-fixture-site.ts and absent from the production and preview builds), which renders the real
//       SeriesPage and TopicPage with no posts. tests/component/cms/empty-listings.test.ts ties the probe's markup to
//       the real routes. The probe's states are not in the sitemap and the empty-menu variant has no menu to open, so
//       its whole describe is kept.
test.describe("blog states the default views do not show", () => {
  const SUFFIX = " · Don Coleman";
  const stripScripts = (html: string) => html.replace(/<script\b[\s\S]*?<\/script>/gi, "");
  const SIZES = WIDTHS;

  interface Target {
    name: string;
    /** Address the browser opens. */
    url: string;
    /** The exact document title. */
    title: string;
  }

  const TARGETS: Target[] = [
    {
      name: "all posts page 2 (fixture site)",
      url: "http://localhost:4321/writing/all/2/",
      title: `All posts, page 2${SUFFIX}`,
    },
    {
      name: "page 2 of a topic (fixture site)",
      url: "http://localhost:4321/writing/topics/agentic-ai/2/",
      title: `Agentic AI in legacy environments, page 2${SUFFIX}`,
    },
    {
      name: "free-form topic page (fixture site)",
      url: "http://localhost:4321/writing/topics/cloud-cost/",
      title: `Cloud cost${SUFFIX}`,
    },
  ];

  for (const target of TARGETS) {
    test.describe(target.name, () => {
      test("has one h1, no skipped heading levels, the landmarks and the title of FR-048", async ({ page }) => {
        await page.goto(target.url);
        await expect(page.locator("h1")).toHaveCount(1);
        const levels = await page.evaluate(() =>
          Array.from(document.querySelectorAll("main h1,main h2,main h3,main h4,main h5,main h6")).map((el) =>
            Number(el.tagName.slice(1)),
          ),
        );
        expect(levels[0]).toBe(1);
        let previous = 0;
        for (const level of levels) {
          expect(level - previous).toBeLessThanOrEqual(1);
          previous = level;
        }
        expect(await page.title()).toBe(target.title);
        await expect(page.getByRole("link", { name: "Skip to main content" })).toHaveCount(1);
        await expect(page.getByRole("banner")).toHaveCount(1);
        await expect(page.getByRole("main")).toHaveCount(1);
        await expect(page.getByRole("contentinfo")).toHaveCount(1);
      });

      test("does not scroll sideways at 320 px", async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 640 });
        await page.goto(target.url);
        const { scrollWidth, clientWidth } = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      });
    });
  }

  // The questions panel states (specs/022 T045; P24, FR-012a). The idle panel is already scanned with
  // the post template in a11y.spec.ts; the markup of the ready, limited and error states exists only
  // after a press, so a second scan of the same template is needed to see it.
  const QUESTIONS_POST = "http://localhost:4321/writing/text-only/";
  const QUESTION_STATES: { name: string; responses: StubResponse[]; text: string }[] = [
    {
      name: "ready",
      responses: [{ body: { ok: true, source: "generated", questions: ["What evidence supports the claim?", "Who might disagree?", "What would change the conclusion?"] } }],
      text: "What evidence supports the claim?",
    },
    {
      name: "limited",
      responses: [{ status: 429, headers: { "Retry-After": "432" }, body: { ok: false, error: "limited", retryAfter: 432 } }],
      text: "limit has been reached",
    },
    {
      name: "error",
      responses: [{ status: 503, body: { ok: false, error: "unavailable" } }],
      text: "Questions could not be loaded",
    },
  ];

  test.describe("questions panel states", () => {
    for (const state of QUESTION_STATES) {
      for (const size of SIZES) {
        for (const theme of THEMES) {
          test(`has zero axe violations in the ${state.name} state at ${size.name} width in the ${theme} theme`, async ({ page }) => {
            await page.setViewportSize({ width: size.width, height: size.height });
            await setTheme(page, theme);
            await stubQuestionsApi(page, state.responses);
            await page.goto(QUESTIONS_POST);
            await expectThemeClass(page, theme);
            // Below 1280 px the content starts closed; open it like a reader would.
            if (size.width < 1280) await page.locator("[data-questions-toggle]").click();
            await page.locator("[data-questions-get]").click();
            await expect(page.locator("[data-questions]")).toContainText(state.text);
            await expectNoAxeViolations(page);
          });
        }
      }
    }
  });

  // D15: the open disclosure on a phone. The template scan covers the closed bar; the open markup
  // exists only after a press (specs/046 T010).
  test.describe("questions disclosure, open", () => {
    for (const theme of THEMES) {
      test(`has zero axe violations when open at 390 px in the ${theme} theme`, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await setTheme(page, theme);
        await stubQuestionsApi(page, QUESTION_STATES[0].responses);
        await page.goto(QUESTIONS_POST);
        await expectThemeClass(page, theme);
        await page.locator("[data-questions-toggle]").click();
        await expect(page.locator("[data-questions-toggle]")).toHaveAttribute("aria-expanded", "true");
        await expectNoAxeViolations(page);
        await page.locator("[data-questions-get]").click();
        await expect(page.locator("[data-questions]")).toContainText(QUESTION_STATES[0].text);
        await expectNoAxeViolations(page);
      });
    }

    test("grows the bar with text spacing applied without clipping the button", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(QUESTIONS_POST);
      const button = page.locator("[data-questions-toggle]");
      const before = (await button.boundingBox())!;
      await page.evaluate(() => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(`* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }`);
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      });
      const after = (await button.boundingBox())!;
      expect(after.height).toBeGreaterThanOrEqual(before.height);
      const clipped = await button.evaluate((el) => {
        const outer = el.getBoundingClientRect();
        return (
          el.scrollHeight > el.clientHeight ||
          el.scrollWidth > el.clientWidth ||
          [...el.querySelectorAll("*")].some((child) => {
            const r = child.getBoundingClientRect();
            return r.right > outer.right + 1 || r.bottom > outer.bottom + 1 || r.left < outer.left - 1;
          })
        );
      });
      expect(clipped).toBe(false);
    });
  });

  // The empty listing states, on the fixture-only probe page (FR-001a, FR-007a, FR-027).
  interface EmptyTarget {
    name: string;
    url: string;
    message: string;
    /** The header menu is empty: only the home link, no menu button, no list. */
    emptyMenu?: boolean;
  }
  const PROBE = "http://localhost:4321/empty-listing-probe/";
  const EMPTY_TARGETS: EmptyTarget[] = [
    { name: "an empty series", url: `${PROBE}?listing=series`, message: "There are no posts in this series yet." },
    { name: "an empty topic", url: `${PROBE}?listing=topic`, message: "There are no posts on this topic yet." },
    { name: "an empty topic with an empty header menu", url: `${PROBE}?listing=topic&menu=empty`, message: "There are no posts on this topic yet.", emptyMenu: true },
  ];

  async function expectEmptyListing(page: Page, target: EmptyTarget) {
    await expect(page.locator("main")).toContainText(target.message);
    await expect(page.locator("main").getByRole("link", { name: "All posts" })).toHaveAttribute("href", "/writing/all/");
    if (target.emptyMenu) {
      await expect(page.getByRole("banner").getByRole("navigation").getByRole("link")).toHaveCount(1);
      await expect(page.getByRole("banner").getByRole("navigation").getByRole("link")).toHaveAttribute("href", "/");
      await expect(page.locator(MENU_BUTTON)).toHaveCount(0);
      await expect(page.locator("#primary-nav-list")).toHaveCount(0);
    }
  }

  for (const target of EMPTY_TARGETS) {
    test.describe(`${target.name} (probe page)`, () => {
      for (const size of SIZES) {
        for (const theme of THEMES) {
          test(`has zero axe violations at ${size.name} width in the ${theme} theme`, async ({ page }) => {
            await page.setViewportSize({ width: size.width, height: size.height });
            await setTheme(page, theme);
            await page.goto(target.url);
            await expectThemeClass(page, theme);
            await expectEmptyListing(page, target);
            await expectNoAxeViolations(page);
          });
        }
      }

      if (!target.emptyMenu) {
        for (const theme of THEMES) {
          test(`has zero axe violations with the mobile menu open in the ${theme} theme`, async ({ page }) => {
            await page.setViewportSize({ width: 390, height: 844 });
            await setTheme(page, theme);
            await page.goto(target.url);
            const button = page.locator(MENU_BUTTON);
            await button.click();
            await expect(button).toHaveAttribute("aria-expanded", "true");
            await expectNoAxeViolations(page);
          });
        }
      }

      test("has zero axe violations without scripts at phone width", async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.route(target.url, async (route) => {
          const response = await route.fetch();
          await route.fulfill({ response, body: stripScripts(await response.text()) });
        });
        await page.goto(target.url);
        await expectEmptyListing(page, target);
        if (!target.emptyMenu) {
          await expect(page.locator(MENU_BUTTON)).toBeHidden();
          await expect(page.locator("#primary-nav-list")).toBeVisible();
        }
        await expectNoAxeViolations(page);
      });
    });
  }
});
