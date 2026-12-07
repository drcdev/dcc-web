// Visual baselines for the design system and the templates, never for real
// content. Phone (390) and desktop (1280) widths, dark and light themes - 66
// images per platform:
//   - the header, the footer and the open mobile menu from `/` (the menu at
//     phone width only), and the full not-found page;
//   - the sections fixture page on the fixture site (port 4322), full page;
//   - eleven fixture-site subjects, each an element shot: the post template, the
//     project-story template, the lead story, the listing cards, a series
//     banner, four project index rows (minimal, every-setting, in
//     progress and retired), the retired story header, the contact form and the built-in blocks
//     article (EmDash's code, table and image renderers).
// Slice 8 (T086) put every post subject on the seeded server (post page, listing cards, series banner, built-in
// blocks post, home, About) and added the built-in-blocks post and the self-assessment page; their baselines are
// refreshed in Phase 15, so those two fail on a missing baseline until then.
// Every fixture subject is an element shot, to keep the shell out of it: a
// full-page shot would pin the header and footer a second time. The fixture site
// holds fixture content only, so a content edit
// cannot fail this project (issue #40, V1, V2 and V3). Comparison settings
// (maxDiffPixelRatio 0.001, animations disabled, caret hidden) and
// updateSnapshots "none" (a missing baseline fails) come from
// playwright.config.ts.
//
// Every shot waits for the self-hosted Inter faces first (settleFonts): document.fonts.ready,
// no FontFace still loading, and Regular and Bold loaded, so a face is never mid-swap
// when the screenshot is taken (issue #62, FR-011). For every code, pre, kbd and samp on the
// page it also waits for the element's own JetBrains Mono face to load (feature 019, FR-015).
//
// The footer year is frozen to 2026 before every shot (freezeFooterYear), so a
// new calendar year cannot fail the shell, not-found or sections shots (issue #45).
import { test, expect, type Locator, type Page } from "@playwright/test";
import { expectThemeClass, setTheme, type Theme } from "./color-theme.ts";
import { freezeFooterYear } from "./footer-year";

// Slice 9 (T034): the shell shots (header, footer, open menu, not-found) are taken on the seeded fixture home and a
// seeded not-found address (4322), whose menus come from EmDash's `header` and `footer` menus. Every baseline stays
// byte-identical (research R14): the seed's menus are today's six header links and three footer links.
const SEEDED = "http://localhost:4322";

const WIDTHS = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 800 },
] as const;

const THEMES = ["dark", "light"] as const;

async function open(
  page: Page,
  path: string,
  width: number,
  height: number,
  theme: Theme,
  { footer = true }: { footer?: boolean } = {},
) {
  await page.setViewportSize({ width, height });
  await setTheme(page, theme);
  await page.goto(path);
  // Every page freezes the footer year, and fails here if its footer is missing or the copyright line is
  // reworded. Only the built-in blocks probe page, which has no shell, sets `footer: false`.
  if (footer) await freezeFooterYear(page);
  await expectThemeClass(page, theme);
  await settleImages(page);
  await settleFonts(page);
}

async function settleFonts(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  // Astro registers the family as `Inter-<hash>`, so `document.fonts.check('400 16px "Inter"')`
  // names a family with no faces and passes whatever happens. The faces are found by that hashed
  // family instead, and Regular and Bold (normal style) must both have loaded.
  await page.waitForFunction(
    () => {
      const faces = Array.from(document.fonts);
      const loaded = (weight: string) => {
        const inter = faces.filter(
          (face) => /^"?Inter-[0-9a-f]+"?$/.test(face.family) && face.weight === weight && face.style === "normal",
        );
        return inter.length > 0 && inter.every((face) => face.status === "loaded");
      };
      return faces.every((face) => face.status !== "loading") && loaded("400") && loaded("700");
    },
    undefined,
    { timeout: 10_000 },
  );
  // Astro registers the code family as `JetBrains Mono-<hash>`, so a check on the bare family
  // name passes whatever happens. Each code-bearing element's computed font is loaded by its
  // text, then the hashed faces are asserted loaded.
  await page.waitForFunction(
    async () => {
      const elements = Array.from(document.querySelectorAll("code, pre, kbd, samp"));
      if (elements.length === 0) return true;
      await Promise.all(
        elements.map((el) => {
          const style = getComputedStyle(el);
          const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          return document.fonts.load(font, el.textContent ?? "").catch(() => []);
        }),
      );
      const mono = Array.from(document.fonts).filter((face) => /^"?JetBrains Mono-[0-9a-f]+"?$/.test(face.family));
      return mono.some((face) => face.status === "loaded") && mono.every((face) => face.status !== "loading");
    },
    undefined,
    { timeout: 10_000 },
  );
}

// Astro renders images with loading="lazy", so an image below the first
// viewport only starts loading when a full-page screenshot enlarges the
// viewport, and whether it has painted by the time the screenshot is taken
// depends on timing (under 4 Playwright workers in CI it often has not). Make
// every image eager, wait for each one to load and decode, then wait for two
// animation frames so the paint has happened, and finally assert that every
// image has pixels. A screenshot is then never taken before its images paint.
async function settleImages(page: Page) {
  await page.evaluate(async () => {
    const images = Array.from(document.images);
    for (const img of images) img.loading = "eager";
    await Promise.all(
      images.map(async (img) => {
        if (!img.complete) {
          await new Promise<void>((done) => {
            img.addEventListener("load", () => done(), { once: true });
            img.addEventListener("error", () => done(), { once: true });
          });
        }
        await img.decode().catch(() => undefined);
      }),
    );
    await new Promise<void>((frame) => requestAnimationFrame(() => requestAnimationFrame(() => frame())));
  });
  await page.waitForFunction(() => Array.from(document.images).every((img) => img.complete && img.naturalWidth > 0));
}

for (const size of WIDTHS) {
  for (const theme of THEMES) {
    test(`header — ${size.name} — ${theme}`, async ({ page }) => {
      await open(page, `${SEEDED}/`, size.width, size.height, theme);
      await expect(page.locator("header").first()).toHaveScreenshot(`header-${size.name}-${theme}.png`);
    });

    test(`footer — ${size.name} — ${theme}`, async ({ page }) => {
      // The footer is a whole 189 px (phone) and 117 px (desktop) tall on every seeded page, but an element shot clips to
      // whole pixel rows, so its height depends on whether the page above leaves the footer at a fractional offset.
      // The baselines (taken on the old home, 190 and 117 rows) match the seeded home on a phone (offset .75) and a
      // short seeded page on desktop (offset 0); the seeded home is at .98 on desktop (118 rows) and a short page at 0
      // on a phone (189 rows). So each width reads the page that gives the baseline's rows; nothing differs in the footer.
      await open(page, `${SEEDED}${size.name === "phone" ? "/" : "/privacy-policy/"}`, size.width, size.height, theme);
      await expect(page.locator("footer").first()).toHaveScreenshot(`footer-${size.name}-${theme}.png`);
    });

    test(`not-found page — ${size.name} — ${theme}`, async ({ page }) => {
      await open(page, `${SEEDED}/nope/`, size.width, size.height, theme);
      await expect(page).toHaveScreenshot(`not-found-${size.name}-${theme}.png`, { fullPage: true });
    });
  }
}

for (const theme of THEMES) {
  test(`mobile menu open — phone — ${theme}`, async ({ page }) => {
    await open(page, `${SEEDED}/`, 390, 844, theme);
    const button = page.locator('button[aria-controls="primary-nav-list"]');
    await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("header").first()).toHaveScreenshot(`menu-open-phone-${theme}.png`);
  });
}

// The sections fixture page (built into the fixture site on port 4322 by the
// Playwright config's second web server), full page, both sizes and themes.
for (const size of WIDTHS) {
  for (const theme of THEMES) {
    test(`sections fixture — ${size.name} — ${theme}`, async ({ page }) => {
      await open(page, "http://localhost:4322/sections/", size.width, size.height, theme);
      await expect(page).toHaveScreenshot(`sections-${size.name}-${theme}.png`, { fullPage: true });
    });
  }
}

// The fixture home page: intro, Now, Start here and Recent writing (spec 040), full page.
for (const size of WIDTHS) {
  for (const theme of THEMES) {
    test(`home now and start here — ${size.name} — ${theme}`, async ({ page }) => {
      await open(page, "http://localhost:4322/", size.width, size.height, theme);
      await expect(page.locator("[data-now]")).toBeVisible();
      await expect(page.locator("[data-start-here]")).toBeVisible();
      await expect(page).toHaveScreenshot(`home-now-start-here-${size.name}-${theme}.png`, { fullPage: true });
    });
  }
}

// The fixture career timeline with Leadership chosen, so an open step with highlighted items and a
// muted step are in frame (specs/041-career-timeline FR-021). Layer: visual, because the muted pattern and the
// highlight are pixels only a snapshot shows; what they do is asserted in career-timeline.spec.ts.
for (const size of WIDTHS) {
  for (const theme of THEMES) {
    test(`career timeline — ${size.name} — ${theme}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await open(page, "http://localhost:4322/about/", size.width, size.height, theme);
      await expect(page.locator("career-timeline")).toHaveAttribute("data-ready", "");
      await page.locator('[data-career-filter] button[data-category="leadership"]').click();
      await expect(page.locator("[data-career] [data-muted]").first()).toBeVisible();
      await expect(page.locator("[data-career] [data-match]").first()).toBeVisible();
      await expect(page.locator("[data-career]")).toHaveScreenshot(`career-timeline-${size.name}-${theme}.png`);
    });
  }
}

// The fixture-site template subjects (V3). Layer: visual, because pixel identity
// of a template on frozen content is what only a snapshot shows. What these
// pages do is asserted elsewhere (blog-cards-seeded, projects-seeded, contact,
// projects and theme-tokens specs); this block adds only the pixels. Each shot
// is the element, not the page, so the shell stays out of it. Reduced motion puts the story in its
// resting state (chapters final, no reading-progress bar).
const FIXTURE = "http://localhost:4322";

// The project pages are drawn on request from the seeded fixture server (slice 10). The index lists the six
// published seeded projects and nothing else (the draft is never listed to a visitor), so each row's position
// is set by the seed alone. Wait for the filter island, then the rows.
async function projectRowsReady(page: Page) {
  await expect(page.locator("project-filter[data-ready]")).toHaveCount(1);
  await expect(page.locator("li[data-project]")).toHaveCount(6);
}

const FIXTURE_SUBJECTS = [
  {
    prefix: "post-template",
    title: "fixture post template",
    path: "/writing/every-part/",
    locator: (page: Page) => page.locator("#main > article"),
    wait: async (page: Page) => {
      // The post's code block and table are EmDash's renderers (slice 8, FR-011).
      await expect(page.locator("article .emdash-code").first()).toBeVisible();
    },
  },
  {
    prefix: "story-template",
    title: "fixture project story template",
    path: "/projects/every-part/",
    locator: (page: Page) => page.locator("article[data-story]"),
  },
  {
    prefix: "lead-story",
    title: "fixture lead story",
    path: "/writing/",
    locator: (page: Page) => page.locator("[data-lead-story]"),
    wait: async (page: Page) => {
      // Pins the lead story.
      await expect(page.locator("[data-lead-story] h2 a")).toHaveAttribute("href", "/writing/every-part/");
    },
  },
  {
    prefix: "listing-cards",
    title: "fixture listing cards",
    path: "/writing/topics/fixture-cards/",
    locator: (page: Page) => page.locator("ul[data-topic-grid]"),
    wait: async (page: Page) => {
      await expect(page.locator("ul[data-topic-grid] [data-post-card]")).toHaveCount(4);
    },
  },
  {
    prefix: "series-banner",
    title: "fixture series banner",
    path: "/writing/drift/",
    locator: (page: Page) => page.locator("header[data-series-banner]"),
  },
  {
    prefix: "series-intro",
    title: "fixture series intro",
    path: "/writing/",
    locator: (page: Page) => page.locator("[data-series-intro] > div"),
    wait: async (page: Page) => {
      await expect(page.locator("[data-series-intro] [data-series-intro-item]")).toHaveCount(2);
    },
  },
  {
    prefix: "project-row-minimal",
    title: "fixture project row, minimal",
    path: "/projects/",
    locator: (page: Page) => page.locator('li[data-project="minimal"]'),
    wait: projectRowsReady,
  },
  {
    prefix: "project-row-every-setting",
    title: "fixture project row, every setting",
    path: "/projects/",
    locator: (page: Page) => page.locator('li[data-project="every-setting"]'),
    wait: projectRowsReady,
  },
  {
    prefix: "project-row-in-progress",
    title: "fixture project row, in progress",
    path: "/projects/",
    locator: (page: Page) => page.locator('li[data-project="every-part"]'),
    wait: projectRowsReady,
  },
  {
    prefix: "project-row-retired",
    title: "fixture project row, retired",
    path: "/projects/",
    locator: (page: Page) => page.locator('li[data-project="retired"]'),
    wait: projectRowsReady,
  },
  {
    prefix: "retired-story-header",
    title: "fixture retired story header",
    path: "/projects/retired/",
    locator: (page: Page) => page.locator("header[data-story-header]"),
  },
  {
    prefix: "contact-form",
    title: "fixture contact form",
    path: "/contact-form/",
    locator: (page: Page) => page.locator("[data-contact]"),
    wait: async (page: Page) => {
      // The island ran (same check as contact.spec.ts).
      await expect(page.locator("#contact-js-required")).toBeHidden();
    },
  },
  {
    // Layer: visual, as a second layer over tests/e2e/built-in-blocks.spec.ts, which asserts the
    // blocks are drawn: pixel identity of EmDash's code, table and image renderers is what an EmDash
    // upgrade that changes their markup or default styles would break, and only a snapshot shows it
    // (template rule, Principle X; roadmap, "Built-in blocks are tested as a reader sees them").
    // Slice 8 writes the real block CSS and refreshes these four.
    // Slice 9 (T034): the page is the seeded `built-in-blocks` page, drawn by the default page template with the
    // site's shell, so its footer year is frozen like any other page's.
    prefix: "built-in-blocks",
    title: "fixture built-in-blocks article",
    path: "/built-in-blocks/",
    locator: (page: Page) => page.locator("main > article"),
    wait: async (page: Page) => {
      await expect(page.locator("article .emdash-code")).toHaveCount(1);
      await expect(page.locator("article .table-wrapper")).toHaveCount(1);
      await expect(page.locator("article figure img")).toBeVisible();
    },
  },
  {
    // The built-in blocks as a post page draws them, from the seeded post (slice 8, FR-011, FR-028).
    prefix: "built-in-blocks-post",
    title: "seeded built-in-blocks post",
    path: "/writing/built-in-blocks/",
    locator: (page: Page) => page.locator("#main > article"),
    wait: async (page: Page) => {
      await expect(page.locator("article .emdash-code")).toHaveCount(1);
      await expect(page.locator("article .table-wrapper")).toHaveCount(1);
      await expect(page.locator("article figure img")).toBeVisible();
    },
  },
  {
    // The self-assessment page, built from the assessment file (slice 8, FR-019).
    prefix: "self-assessment-page",
    title: "self-assessment page",
    path: "/interactive/wayfinder/",
    locator: (page: Page) => page.locator("#main"),
    wait: async (page: Page) => {
      await expect(page.locator("[data-assessment]")).toHaveAttribute("data-assessment-ready", "true");
    },
  },
] as const satisfies ReadonlyArray<{
  prefix: string;
  title: string;
  path: string;
  footer?: false;
  locator: (page: Page) => Locator;
  wait?: (page: Page) => Promise<void>;
}>;

for (const subject of FIXTURE_SUBJECTS) {
  for (const size of WIDTHS) {
    for (const theme of THEMES) {
      test(`${subject.title} — ${size.name} — ${theme}`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await open(page, `${FIXTURE}${subject.path}`, size.width, size.height, theme, {
          footer: !("footer" in subject && subject.footer === false),
        });
        if ("wait" in subject && subject.wait) await subject.wait(page);
        const target = subject.locator(page);
        await expect(target).toHaveCount(1);
        await expect(target).toHaveScreenshot(`${subject.prefix}-${size.name}-${theme}.png`);
      });
    }
  }
}
