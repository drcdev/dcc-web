// Accessibility of the blog templates the default seeded views do not show (specs/008-blog/tasks.md T093;
// FR-039, FR-014; slice 8 FR-028). Runs in the `a11y` project (the file name matches its testMatch) with the same
// axe WCAG 2.2 AA conditions as a11y.spec.ts and the structure checks of blog.a11y.spec.ts:
//   (a) the seeded fixture site on port 4322: all posts page 2 and the page-2 topic (16 posts, every
//       generated post on `agentic-ai`), and a free-form topic page;
//   (b) the empty landing, all posts, series and topic pages, on the 4321 server, whose local content
//       database holds no posts. That emptiness is what these targets need (the empty states); the
//       first slice that puts posts in that database must move them (docs/testing.md, "Servers").
//       Since slice 9 the header and footer menus are EmDash menus, and that database holds no menu item
//       either (spec 055 FR-024), so these pages are met with an empty header menu: no list and no menu
//       button (FR-007a, "An empty header menu draws no list"). Their rows hold that shell explicitly; the
//       listing templates with the mobile menu open, in both themes and without scripts, are scanned on
//       the seeded 4322 server by a11y.spec.ts (writing-landing, writing-all, writing-topic and the two
//       series templates) and by the fixture-site targets below.
import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { expectThemeClass, setTheme } from "./color-theme.ts";
import { stubQuestionsApi, type StubResponse } from "./questions-stub.ts";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"];
const THEMES = ["dark", "light"] as const;
const SIZES = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 800 },
] as const;
const MENU_BUTTON = 'button[aria-controls="primary-nav-list"]';
const SUFFIX = " · Don Coleman";
const stripScripts = (html: string) => html.replace(/<script\b[\s\S]*?<\/script>/gi, "");

interface Target {
  name: string;
  /** Address the browser opens. */
  url: string;
  /** The exact document title. */
  title: string;
  /**
   * Whether the server holds a header menu. The 4321 server's database holds no menu item (spec 055 FR-024), so
   * its pages draw no menu list and no menu button (FR-007a); the seeded 4322 server holds the fixture menus.
   */
  menu: boolean;
}

const EMPTY = "http://127.0.0.1:4321";

const TARGETS: Target[] = [
  {
    name: "all posts page 2 (fixture site)",
    url: "http://localhost:4322/writing/all/2/",
    title: `All posts, page 2${SUFFIX}`,
    menu: true,
  },
  {
    name: "page 2 of a topic (fixture site)",
    url: "http://localhost:4322/writing/topics/agentic-ai/2/",
    title: `Agentic AI in legacy environments, page 2${SUFFIX}`,
    menu: true,
  },
  {
    name: "free-form topic page (fixture site)",
    url: "http://localhost:4322/writing/topics/cloud-cost/",
    title: `Cloud cost${SUFFIX}`,
    menu: true,
  },
  { name: "empty series page", url: `${EMPTY}/writing/drift/`, title: `Drift${SUFFIX}`, menu: false },
  { name: "empty landing", url: `${EMPTY}/writing/`, title: `Writing${SUFFIX}`, menu: false },
  { name: "empty all posts", url: `${EMPTY}/writing/all/`, title: `All posts${SUFFIX}`, menu: false },
  {
    name: "empty topic page",
    url: `${EMPTY}/writing/topics/agentic-ai/`,
    title: `Agentic AI in legacy environments${SUFFIX}`,
    menu: false,
  },
];

async function open(page: Page, target: Target, options: { stripped?: boolean } = {}) {
  if (options.stripped) {
    await page.route(`${target.url}`, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: stripScripts(await response.text()) });
    });
  }
  await page.goto(target.url);
}

const expectNoAxeViolations = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(results.violations).toEqual([]);
};

for (const target of TARGETS) {
  test.describe(target.name, () => {
    for (const size of SIZES) {
      for (const theme of THEMES) {
        test(`has zero axe violations at ${size.name} width in the ${theme} theme`, async ({ page }) => {
          await page.setViewportSize({ width: size.width, height: size.height });
          await setTheme(page, theme);
          await open(page, target);
          await expectThemeClass(page, theme);
          await expectNoAxeViolations(page);
        });
      }
    }

    if (target.menu) {
      for (const theme of THEMES) {
        test(`has zero axe violations with the mobile menu open in the ${theme} theme`, async ({ page }) => {
          await page.setViewportSize({ width: 390, height: 844 });
          await setTheme(page, theme);
          await open(page, target);
          const button = page.locator(MENU_BUTTON);
          await button.click();
          await expect(button).toHaveAttribute("aria-expanded", "true");
          await expectNoAxeViolations(page);
        });
      }
    } else {
      // An empty header menu (FR-007a): the `nav` landmark keeps the site name linked home and draws no list and no
      // menu button, so there is no open menu to scan. The page itself is scanned at both widths in both themes above.
      for (const theme of THEMES) {
        test(`draws no menu button and no menu list at phone width in the ${theme} theme (empty header menu)`, async ({ page }) => {
          await page.setViewportSize({ width: 390, height: 844 });
          await setTheme(page, theme);
          await open(page, target);
          await expectThemeClass(page, theme);
          const nav = page.getByRole("navigation", { name: "Main" });
          await expect(nav).toHaveCount(1);
          await expect(nav.getByRole("link")).toHaveCount(1);
          await expect(nav.getByRole("link")).toHaveAttribute("href", "/");
          await expect(page.locator(MENU_BUTTON)).toHaveCount(0);
          await expect(page.locator("#primary-nav-list")).toHaveCount(0);
          await expectNoAxeViolations(page);
        });
      }
    }

    test("has zero axe violations without scripts at phone width", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      // axe needs script execution, so the response is served with its scripts removed (as a11y.spec.ts does).
      await open(page, target, { stripped: true });
      if (target.menu) {
        await expect(page.locator(MENU_BUTTON)).toBeHidden();
        await expect(page.locator("#primary-nav-list")).toBeVisible();
      } else {
        // Empty header menu (FR-007a): nothing to hide or show; the site name is the nav's one link.
        await expect(page.locator(MENU_BUTTON)).toHaveCount(0);
        await expect(page.locator("#primary-nav-list")).toHaveCount(0);
        await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link")).toHaveAttribute("href", "/");
      }
      await expectNoAxeViolations(page);
    });

    test("has one h1, no skipped heading levels, the landmarks and the title of FR-048", async ({ page }) => {
      await open(page, target);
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
      await open(page, target);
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
const QUESTIONS_POST = "http://localhost:4322/writing/text-only/";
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
