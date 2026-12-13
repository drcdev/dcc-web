// The project stories and the Projects page drawn on request from the seeded fixture server (port 4321,
// project `e2e`; slice 10, task T015; contracts/public-routes.md PR1 to PR7, PC2 to PC5, PH1 to PH3;
// contracts/project-rendering.md PS, PB, PI; spec FR-002, FR-011, FR-012, FR-017, FR-025, SC-003). Every visitor request sends no cookies (research R2). Fixed values and fixture slugs are
// literals on purpose (test-owned seed content, docs/testing.md "Real content in tests").
//
// Seed data these cases name (seed/fixtures.json, data-model.md section 7). Published, newest first:
//   minimal (2026-01-01), every-part, every-setting, fixture-project-01 to 04 (2025-05 to 2025-02, no theme, so
//   the index passes the filter threshold of 10), retired (replaced by minimal), retired-named,
//   retired-to-draft (its picked replacement is the draft), fixture-empty (2020, every optional field empty). The draft is `draft` (2026-01-02).
//
// Not covered here, with the layer that covers it: PS9 (the sharing picture is a resized `/_image` address,
// which this server refuses because `localhost` is not an allowed image host; the layout is a component test and
// the address is a preview check), the `/_image` srcset of PB4 (same reason; the stored width, height and lazy
// loading are checked), PI3 (the empty state needs no published project, tests/component/project/
// EmptyProjects.test.ts) and PI4 (a row with no picture, tests/component/project/ProjectRow.test.ts). The seeded
// server's database cannot be made to fail, so a 5xx answer is a unit and component matter
// (tests/component/ServerError.test.ts).
import { test, expect, type APIResponse, type Page } from "@playwright/test";
import { REDIRECT_LINES } from "../fixtures/redirect-lines.ts";
import { headerRules } from "../helpers/headers";
import { PANEL_LEFT_OUT } from "./addresses.ts";
import { expectThemeClass, setTheme } from "./color-theme.ts";
import { cspViolations, recordCspViolations } from "./csp-violations.ts";
import { CACHE_LIFETIME } from "../../src/config/cache.ts";

const contract = headerRules().get("/*")!;
const ORIGIN = "https://www.doncoleman.ca";
const INDEX = "/projects/";
const story = (slug: string) => `/projects/${slug}/`;

// The eleven published projects, newest first, and the draft.
const PUBLISHED = ["minimal", "every-part", "every-setting", "fixture-project-01", "fixture-project-02", "fixture-project-03", "fixture-project-04", "retired", "retired-named", "retired-to-draft", "fixture-empty"];
const DRAFT = "draft";
const DRAFT_TITLE = "Draft project";
// The themes in use by a published project (the draft's own `tooling` tag is shared with `minimal`).
const THEMES = ["ai-integration", "automation", "macos", "parts", "tooling"];
// The title of fixture-project-04, the project retired-named is replaced by: over 60 characters, to wrap on a narrow screen.
const LONG_REPLACEMENT = "A much longer name for the project that took over from this retired one, to wrap on a narrow screen";
const RETIRED_LEAD = "Retired. I no longer use or maintain this project.";
const DEFAULT_INVITATION = "If you are working on a similar problem, I would like to hear about it.";

const tagsOf = (response: APIResponse) =>
  (response.headers()["cache-tag"] ?? "").split(",").map((tag) => tag.trim()).filter(Boolean);
/**
 * The tags that are neither the collection tag, the shell's (`pages` and both menus, on every page since slice 9, GC2,
 * and the site settings since spec 066) nor the adapter's own: the entry ids.
 */
const idTagsOf = (response: APIResponse) =>
  tagsOf(response).filter(
    (tag) =>
      !["projects", "posts", "pages", "emdash:settings"].includes(tag) && !tag.startsWith("emdash:menu:") && !tag.startsWith("emdash:widget-area:") && !/^astro-/.test(tag),
  );

const flat = (text: string) => text.replace(/\s+/g, " ").trim();

async function draftId(page: Page): Promise<string> {
  const response = await page.request.get(`/preview-link/?collection=projects&slug=${DRAFT}`);
  expect(response.status(), "the fixture-only preview-link page answers for projects").toBe(200);
  const { id } = (await response.json()) as { id: string };
  expect(id).toBeTruthy();
  return id;
}

test.describe("the Projects page (PR2, PI1, PI2)", () => {
  test("PR2 PI1 lists the eleven published projects newest first, no draft, with the list picture eager on the first row and lazy on the rest", async ({
    page,
  }) => {
    const response = await page.goto(INDEX);
    expect(response?.status()).toBe(200);
    const slugs = await page.locator("[data-project]").evaluateAll((els) => els.map((el) => el.getAttribute("data-project")));
    expect(slugs).toEqual(PUBLISHED);
    await expect(page.locator("main")).not.toContainText(DRAFT_TITLE);
    const loading = await page.locator("[data-project-visual] img").evaluateAll((els) => els.map((el) => el.getAttribute("loading")));
    expect(loading).toEqual(["eager", ...Array<string>(9).fill("lazy")]);
    // Each row has its title, problem line and status.
    const row = page.locator('[data-project="every-part"]');
    await expect(row.locator("[data-project-title] a")).toHaveText("Every part");
    await expect(row.locator("[data-project-problem]")).toHaveText("Does every part of a project story work together on one page?");
    await expect(row.locator("[data-status]")).toHaveAttribute("data-status", "in-progress");
  });

  test("PI2 the filter shows above the threshold of 10, with each theme in use once and none from the draft", async ({ page }) => {
    await page.goto(INDEX);
    await expect(page.locator("project-filter[data-ready]")).toHaveCount(1);
    const keys = await page.locator("button[data-theme]").evaluateAll((els) => els.map((el) => el.getAttribute("data-theme")));
    expect([...keys].sort()).toEqual(THEMES);
    await expect(page.locator('button[data-theme="macos"]')).toHaveText("macOS");
    await page.locator('button[data-theme="tooling"]').click();
    await expect(page.locator("[data-project]:not([hidden])")).toHaveCount(1);
    await expect(page.locator('[data-project="minimal"]')).toBeVisible();
  });

  test("PR2 the page keeps its introduction from the landing file and the menu entry", async ({ page }) => {
    await page.goto(INDEX);
    await expect(page.locator("main h1")).toHaveCount(1);
    await expect(page.locator('#primary-nav-list a[href="/projects/"]')).toHaveCount(1);
  });
});

test.describe("the story header (PS1 to PS4)", () => {
  test("PS1 PS2 the title is the one h1, then the problem line, build links, status and themes, in that order", async ({ page }) => {
    const response = await page.goto(story("every-setting"));
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    const order = await page.locator("[data-story-header]").evaluate((header) => {
      const position = (selector: string) => {
        const el = header.querySelector(selector);
        return el ? [...header.querySelectorAll("*")].indexOf(el) : -1;
      };
      return [position("h1"), position("[data-story-problem]"), position("[data-build-links]"), position("[data-status]"), position('ul[aria-label="Themes"]')];
    });
    expect(order.every((index) => index >= 0), JSON.stringify(order)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    await expect(page.locator("h1")).toHaveText("Every setting");
    await expect(page.locator("[data-story-problem]")).toHaveText("Does every setting a project file allows pass validation?");
    await expect(page.locator('ul[aria-label="Themes"] li')).toHaveText(["AI integration", "Automation", "macOS"]);
  });

  test("PS2 PS3 the build links sit directly under the problem line, not inside the body", async ({ page }) => {
    await page.goto(story("every-setting"));
    const links = page.locator("[data-story-header] ul[data-build-links]");
    await expect(links).toHaveCount(1);
    const follows = await page.locator("[data-story-problem]").evaluate((el) => el.nextElementSibling?.matches("ul[data-build-links]") ?? false);
    expect(follows).toBe(true);
    await expect(page.locator("main article ul[data-build-links]")).toHaveCount(1);
  });

  test("PS3 a demo wins over the stand-in: one demo link, no stand-in link, no note, and a source link", async ({ page }) => {
    await page.goto(story("every-setting"));
    const links = page.locator("[data-build-links] a");
    await expect(links).toHaveText(["Open the Every setting demo", "Source code for Every setting"]);
    await expect(page.getByRole("link", { name: "Open the Every setting demo" })).toHaveAttribute("href", "https://demo.drc.dev/every-setting");
    await expect(page.getByRole("link", { name: "Every setting stand-in" })).toHaveCount(0);
    await expect(page.getByText("This is not a live demo.")).toHaveCount(0);
    await expect(page.locator("iframe")).toHaveCount(0);
  });

  test("PS3 a stand-in is named and followed by its not-a-live-demo note, with the source link", async ({ page }) => {
    await page.goto(story("every-part"));
    await expect(page.locator("[data-build-links] a")).toHaveText(["Every part stand-in", "Source code for Every part"]);
    await expect(page.locator("[data-build-links] li").first()).toContainText("This is not a live demo.");
    await expect(page.getByRole("link", { name: "Every part stand-in" })).toHaveAttribute("href", "https://example.com/every-part");
  });

  test("PS3 a project with no link set draws no list of build links", async ({ page }) => {
    await page.goto(story("minimal"));
    await expect(page.locator("[data-build-links]")).toHaveCount(0);
    await expect(page.locator("h1")).toHaveText("Minimal project");
  });

  test("PS2 PS4 a retired project's note follows the pills and links the picked replacement in the same tab", async ({ page }) => {
    await page.goto(story("retired"));
    const note = page.locator("[data-retired-note]");
    await expect(note).toHaveCount(1);
    expect(flat(await note.innerText())).toBe(`${RETIRED_LEAD} It was replaced by Minimal project.`);
    const link = note.locator("a");
    await expect(link).toHaveAttribute("href", "/projects/minimal/");
    await expect(link).not.toHaveAttribute("target", /.+/);
    const after = await page.locator("[data-story-header]").evaluate((header) => {
      const note = header.querySelector("[data-retired-note]")!;
      const pills = header.querySelector('ul[aria-label="Themes"]')!;
      return !!(pills.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(after).toBe(true);
  });

  test("PS4 a retired project's note names a replacement with a long title and links it", async ({ page }) => {
    await page.goto(story("retired-named"));
    const note = page.locator("[data-retired-note]");
    expect(flat(await note.innerText())).toBe(`${RETIRED_LEAD} It was replaced by ${LONG_REPLACEMENT}.`);
    await expect(note.locator("a")).toHaveAttribute("href", "/projects/fixture-project-04/");
    // No tags: no theme pills are drawn with a name in them.
    await expect(page.locator('ul[aria-label="Themes"] li')).toHaveCount(0);
  });

  test("PS4 PV1 a retired project whose picked replacement is a draft says it is retired and names no replacement", async ({ page }) => {
    await page.goto(story("retired-to-draft"));
    const note = page.locator("[data-retired-note]");
    await expect(note).toHaveCount(1);
    expect(flat(await note.innerText())).toBe(RETIRED_LEAD);
    await expect(note.locator("a")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(DRAFT_TITLE);
    await expect(page.locator(`main a[href="${story(DRAFT)}"]`)).toHaveCount(0);
  });

  test("PS4 a project that is not retired draws no note", async ({ page }) => {
    await page.goto(story("minimal"));
    await expect(page.locator("[data-retired-note]")).toHaveCount(0);
  });

  test("the problem line is drawn once on the page and not repeated in the body or the header meta", async ({ page }) => {
    await page.goto(story("every-part"));
    const problem = "Does every part of a project story work together on one page?";
    await expect(page.locator("[data-story-problem]")).toHaveCount(1);
    const text = flat(await page.locator("main").innerText());
    expect(text.split(problem).length - 1).toBe(1);
  });
});

test.describe("the invitation and story navigation (PS6, PS7)", () => {
  test("PS6 the project's own invitation sentence and the contact link carrying only its slug", async ({ page }) => {
    await page.goto(story("every-part"));
    await expect(page.locator("[data-invitation-text]")).toHaveText("If you have a problem shaped like this one, tell me about it.");
    const link = page.getByRole("link", { name: "Tell me about a problem like Every part" });
    await expect(link).toHaveAttribute("href", "/contact/?project=every-part");
  });

  test("PS6 a project with no sentence of its own gets the standard one", async ({ page }) => {
    await page.goto(story("minimal"));
    await expect(page.locator("[data-invitation-text]")).toHaveText(DEFAULT_INVITATION);
    await expect(page.getByRole("link", { name: "Tell me about a problem like Minimal project" })).toHaveAttribute("href", "/contact/?project=minimal");
  });

  test("PS7 previous and next are the published neighbours in index order, none at an end, never the draft", async ({ page }) => {
    await page.goto(story("minimal"));
    const nav = page.locator("[data-story-nav]");
    await expect(nav.locator('a[rel="prev"]')).toHaveCount(0);
    await expect(nav.locator('a[rel="next"]')).toHaveAttribute("href", "/projects/every-part/");
    await page.goto(story("retired-named"));
    await expect(nav.locator('a[rel="prev"]')).toHaveAttribute("href", "/projects/retired/");
    await expect(nav.locator('a[rel="next"]')).toHaveAttribute("href", "/projects/retired-to-draft/");
    await page.goto(story("retired-to-draft"));
    await expect(nav.locator('a[rel="next"]')).toHaveAttribute("href", "/projects/fixture-empty/");
    await expect(nav.locator('a[rel="prev"]')).toHaveAttribute("href", "/projects/retired-named/");
    await expect(nav).not.toContainText(DRAFT_TITLE);
    await page.goto(story("fixture-empty"));
    await expect(nav.locator('a[rel="next"]')).toHaveCount(0);
    await expect(nav.locator('a[rel="prev"]')).toHaveAttribute("href", "/projects/retired-to-draft/");
    await expect(nav).not.toContainText(DRAFT_TITLE);
  });
});

test.describe("story navigation in a browser (T078; FR-001, FR-007)", () => {
  const nav = (page: Page) => page.locator("[data-story-nav]");
  const noSidewaysScroll = async (page: Page) => {
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  };

  test("the navigation sits after the invitation, outside the story article", async ({ page }) => {
    await page.goto(story("every-part"));
    const placed = await page.evaluate(() => {
      const invitation = document.querySelector("[data-invitation-block]")!;
      const navigation = document.querySelector("[data-story-nav]")!;
      return { after: !!(invitation.compareDocumentPosition(navigation) & Node.DOCUMENT_POSITION_FOLLOWING), inArticle: !!navigation.closest("article") };
    });
    expect(placed).toEqual({ after: true, inArticle: false });
  });

  test("All projects goes to the index", async ({ page }) => {
    await page.goto(story("every-part"));
    await nav(page).getByRole("link", { name: "All projects" }).click();
    await expect(page).toHaveURL(/\/projects\/$/);
  });

  test("Tab order is previous, all projects, next, each with a visible focus outline", async ({ page }) => {
    await page.goto(story("every-part"));
    const links = nav(page).locator("a");
    await expect(links).toHaveCount(3);
    await expect(links.nth(0)).toHaveAttribute("rel", "prev");
    await expect(links.nth(2)).toHaveAttribute("rel", "next");
    await links.first().focus();
    for (let i = 0; i < 3; i++) {
      await expect(links.nth(i)).toBeFocused();
      const outline = await links.nth(i).evaluate((el) => getComputedStyle(el).outlineStyle);
      expect(outline).not.toBe("none");
      if (i < 2) await page.keyboard.press("Tab");
    }
  });

  test("at 390 px the links stack, each at least 44 by 44, with no sideways scroll", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(story("every-part"));
    const boxes = [];
    for (const link of await nav(page).locator("a").all()) {
      await link.scrollIntoViewIfNeeded();
      const box = (await link.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      boxes.push(box);
    }
    expect(boxes).toHaveLength(3);
    for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.y).toBeGreaterThanOrEqual(boxes[i - 1]!.y + boxes[i - 1]!.height - 1);
    await noSidewaysScroll(page);
  });
});

test.describe("page-level markup rules (T078; FR-010)", () => {
  test("no element on the Projects page carries a style attribute", async ({ page }) => {
    await page.goto(INDEX);
    await expect(page.locator("project-filter[data-ready]")).toHaveCount(1);
    await page.locator('button[data-theme="tooling"]').click();
    await expect(page.locator("[style]")).toHaveCount(0);
  });

  test("no story page has an iframe or a video", async ({ page }) => {
    for (const slug of PUBLISHED) {
      await page.goto(story(slug));
      await expect(page.locator("iframe"), slug).toHaveCount(0);
      await expect(page.locator("video"), slug).toHaveCount(0);
    }
  });
});

test.describe("the body (PB1 to PB8)", () => {
  test("PB1 the four parts are level-2 headings in order, and the sub-heading is level 3", async ({ page }) => {
    await page.goto(story("every-part"));
    await expect(page.locator("main h2")).toHaveText(["Problem", "Options", "Build", "Lessons"]);
    await expect(page.getByRole("heading", { name: "A sub-heading", level: 3 })).toBeVisible();
  });

  test("PB2 the tables are keyboard-reachable regions named Table 1 and Table 2 in body order, with header cells marked", async ({ page }) => {
    await page.goto(story("every-part"));
    const regions = await page.locator("main .table-wrapper").evaluateAll((els) =>
      els.map((el) => ({ role: el.getAttribute("role"), label: el.getAttribute("aria-label"), tabindex: el.getAttribute("tabindex") })),
    );
    expect(regions).toEqual([
      { role: "region", label: "Table 1", tabindex: "0" },
      { role: "region", label: "Table 2", tabindex: "0" },
    ]);
    await expect(page.getByRole("region", { name: "Table 1", exact: true }).getByRole("columnheader")).toHaveCount(3);
    await expect(page.locator("main table [style]")).toHaveCount(0);
  });

  for (const theme of ["light", "dark"] as const) {
    test(`PB3 the chosen option in a table is bold and heavier than its neighbours in the ${theme} theme`, async ({ page }) => {
      await setTheme(page, theme);
      await page.goto(story("every-part"));
      await expectThemeClass(page, theme);
      const cell = page.getByRole("region", { name: "Table 1", exact: true }).getByRole("cell", { name: "A service" });
      const plain = page.getByRole("region", { name: "Table 1", exact: true }).getByRole("cell", { name: "A script" });
      const weight = (locator: typeof cell) => locator.evaluate((el) => Number(getComputedStyle(el.querySelector("strong") ?? el).fontWeight));
      expect(await weight(cell), theme).toBeGreaterThanOrEqual(600);
      expect(await weight(plain), theme).toBeLessThan(600);
      await expect(cell.locator("strong")).toHaveText("A service");
    });
  }

  test("PB4 a photo is an image with its alt text, its stored size and lazy loading, and no caption", async ({ page }) => {
    await page.goto(story("every-part"));
    const photo = page.getByRole("img", { name: "A plain blue-grey rectangle standing in for a photo of the problem" });
    await expect(photo).toHaveCount(1);
    await expect(photo).toHaveAttribute("width", "1200");
    await expect(photo).toHaveAttribute("height", "675");
    await expect(photo).toHaveAttribute("loading", "lazy");
    const caption = await photo.evaluate((img) => img.closest("figure")?.querySelector("figcaption")?.textContent ?? "");
    expect(caption.trim()).toBe("");
  });

  test("PB5 a picture with no alt text is drawn with an empty alt attribute", async ({ page }) => {
    await page.goto(story("every-setting"));
    const picture = page.locator('main article img[src*="every-setting/sample"]');
    await expect(picture.first()).toHaveAttribute("alt", "");
  });

  test("PB6 a diagram is a figure with its alt text, stored size and a visible caption, served from its own file and never resized", async ({
    page,
  }) => {
    await page.goto(story("every-part"));
    const diagram = page.getByRole("img", { name: "Two boxes labelled Problem and Build, joined by an arrow" });
    await expect(diagram).toHaveCount(1);
    await expect(diagram).toHaveAttribute("width", "480");
    await expect(diagram).toHaveAttribute("height", "240");
    const figure = page.locator("figure", { has: diagram });
    await expect(figure.locator("figcaption")).toBeVisible();
    await expect(figure.locator("figcaption")).toHaveText("From the problem to the build.");
    const sources = await diagram.evaluate((img) => [img.getAttribute("src") ?? "", img.getAttribute("srcset") ?? ""]);
    for (const source of sources) {
      // Any resized address asks for the SVG as an SVG; none turns it into a bitmap.
      if (source.includes("/_image")) expect(source).toMatch(/f=svg/);
    }
    expect(sources[0]).toMatch(/diagram\.svg|f=svg/);
    const response = await page.request.get("/fixture-media/projects/every-part/diagram.svg");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("image/svg");
  });

  test("PB7 PB1 no drawn body has a style attribute, an inline script or an on* attribute", async ({ page }) => {
    for (const slug of PUBLISHED) {
      const response = await page.goto(story(slug));
      expect(response?.status(), slug).toBe(200);
      const found = await page.evaluate(() => {
        const body = document.querySelector("main article");
        if (!body) return { body: false, style: 0, script: 0, handlers: [] as string[] };
        const all = [body, ...body.querySelectorAll("*")];
        return {
          body: true,
          style: all.filter((el) => el.hasAttribute("style")).length,
          script: body.querySelectorAll("script").length,
          handlers: all.flatMap((el) => [...el.attributes].map((a) => a.name).filter((name) => name.startsWith("on"))),
        };
      });
      expect(found.body, `${slug} has an article`).toBe(true);
      expect(found.style, `${slug} style attributes`).toBe(0);
      expect(found.script, `${slug} inline scripts`).toBe(0);
      expect(found.handlers, `${slug} event handler attributes`).toEqual([]);
    }
  });

  for (const theme of ["light", "dark"] as const) {
    test(`PB8 the diagram's caption reads at 4.5:1 or better in the ${theme} theme`, async ({ page }) => {
      await setTheme(page, theme);
      await page.goto(story("every-part"));
      await expectThemeClass(page, theme);
      const caption = page.locator("figure", { has: page.getByRole("img", { name: "Two boxes labelled Problem and Build, joined by an arrow" }) }).locator("figcaption");
      await expect(caption).toBeVisible();
      const ratio = await caption.evaluate((el) => {
        const toRgb = (color: string): [number, number, number] => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 1;
          const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
          return [r!, g!, b!];
        };
        const luminance = ([r, g, b]: [number, number, number]) => {
          const lin = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
          return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        };
        let background = "rgb(255, 255, 255)";
        for (let node: Element | null = el; node; node = node.parentElement) {
          const bg = getComputedStyle(node).backgroundColor;
          if (bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
            background = bg;
            break;
          }
        }
        const a = luminance(toRgb(getComputedStyle(el).color));
        const b = luminance(toRgb(background));
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
      expect(ratio, theme).toBeGreaterThanOrEqual(4.5);
    });
  }
});

test.describe("redirects and the sitemaps (PR4 to PR7)", () => {
  test("PR6 the old address of a renamed project answers 301 to the new address, with no query string", async ({ request }) => {
    for (const address of ["/projects/fixture-old-project/", "/projects/fixture-old-project/?x=1"]) {
      const response = await request.get(address, { maxRedirects: 0 });
      expect(response.status(), address).toBe(301);
      const target = new URL(response.headers()["location"]!, "http://localhost:4321");
      expect(target.pathname, address).toBe("/projects/minimal/");
      expect(target.search, address).toBe("");
    }
  });

  test("PR7 every project privacy rule in public/_redirects still answers 301 to its destination", async ({ request }) => {
    // The rules are read from tests/fixtures/redirect-lines.ts (a copy of the old public/_redirects, which slice 9
    // removes), so the test names no real project (tests/unit/content/no-real-content-in-tests.test.ts).
    const rules = REDIRECT_LINES
      .filter(({ source, status }) => /^\/projects\/[^/]+\/privacy\/?$/.test(source) && status === 301)
      .map(({ source, destination }) => [source, destination]);
    expect(rules.length, "the fixture holds at least one project privacy rule").toBeGreaterThan(0);
    for (const [source, destination] of rules) {
      const response = await request.get(source!, { maxRedirects: 0 });
      expect(response.status(), source).toBe(301);
      expect(new URL(response.headers()["location"]!, "http://localhost:4321").pathname, source).toBe(destination);
    }
  });

  // FR-016 (slice 9) changes PR4 and PR5: one `/sitemap.xml` replaces the index, the built sitemap and
  // sitemap-writing.xml.
  test("PR4 (FR-016) /sitemap.xml lists /projects/ and the eleven published projects, and not the draft", async ({ request }) => {
    const response = await request.get("/sitemap.xml");
    expect(response.status()).toBe(200);
    const xml = await response.text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]!);
    expect(locs.map((loc) => new URL(loc).pathname).filter((path) => path.startsWith("/projects/")).sort()).toEqual(
      [INDEX, ...PUBLISHED.map(story)].filter((address) => !PANEL_LEFT_OUT.includes(address)).sort(),
    );
    expect(xml).not.toContain(`/projects/${DRAFT}/`);
    expect(xml).not.toContain(DRAFT_TITLE);
  });

  test("PR5 (FR-016) the old sitemap index and built sitemap forward to /sitemap.xml, which lists every project address once", async ({ request }) => {
    for (const address of ["/sitemap-index.xml", "/sitemap-0.xml"]) {
      const response = await request.get(address, { maxRedirects: 0 });
      expect(response.status(), address).toBe(301);
      expect(new URL(response.headers()["location"]!, "http://localhost:4321").pathname, address).toBe("/sitemap.xml");
    }
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml.match(new RegExp(`/projects/minimal/<`, "g"))).toHaveLength(1);
  });
});

test.describe("visibility of the draft (PV1, FR-017)", () => {
  test("FR-017 a draft and an unknown slug answer the same 404: status, body and headers", async ({ request }) => {
    const draft = await request.get(story(DRAFT));
    const unknown = await request.get(story("no-such-project"));
    expect(draft.status()).toBe(404);
    expect(unknown.status()).toBe(404);
    expect(await draft.text()).toBe(await unknown.text());
    const names = new Set([...Object.keys(draft.headers()), ...Object.keys(unknown.headers())]);
    for (const name of ["date", "cf-ray", "content-length"]) names.delete(name);
    for (const name of names) expect(draft.headers()[name], name).toBe(unknown.headers()[name]);
  });

  test("PV1 the draft is in no visitor listing, navigation, note or sitemap, and its id is in no cache tag", async ({ page, request }) => {
    const id = await draftId(page);
    const addresses = [INDEX, "/", "/sitemap.xml", ...PUBLISHED.map(story)];
    for (const address of addresses) {
      const response = await request.get(address);
      expect(response.status(), address).toBe(200);
      const text = await response.text();
      expect(text, address).not.toContain(`/projects/${DRAFT}/`);
      expect(text, address).not.toContain(DRAFT_TITLE);
      expect(response.headers()["cache-tag"] ?? "", address).not.toContain(id);
    }
  });
});

test.describe("caching and headers for a visitor (PC2 to PC5, PH1 to PH3)", () => {
  const ROUTES = [
    { id: "PR1", address: story("every-part"), tags: ["projects"], entryTag: true },
    { id: "PR2", address: INDEX, tags: ["projects"] },
    { id: "PR3", address: "/", tags: ["posts", "projects"] },
    { id: "PR4", address: "/sitemap.xml", tags: ["posts", "projects"] },
  ];

  for (const route of ROUTES) {
    test(`${route.id} PC2 PC5 ${route.address} is cacheable for five minutes, tagged ${route.tags.join(" and ")}, with no cookie and no Vary on a request header`, async ({
      request,
    }) => {
      const response = await request.get(route.address, { headers: { cookie: "" } });
      expect(response.status()).toBe(200);
      const headers = response.headers();
      const cdn = headers["cloudflare-cdn-cache-control"] ?? "";
      expect(cdn, "cloudflare-cdn-cache-control").toContain(`max-age=${CACHE_LIFETIME.maxAge}`);
      expect(cdn, "cloudflare-cdn-cache-control").toContain(`stale-while-revalidate=${CACHE_LIFETIME.swr}`);
      for (const tag of route.tags) expect(tagsOf(response), "cache-tag").toContain(tag);
      if (route.entryTag) expect(idTagsOf(response), "the entry id tag").toHaveLength(1);
      expect(headers["set-cookie"], "set-cookie").toBeUndefined();
      const vary = (headers["vary"] ?? "").split(",").map((name) => name.trim().toLowerCase()).filter(Boolean);
      expect(vary.filter((name) => name !== "accept-encoding"), "vary").toEqual([]);
    });
  }

  test("PC3 a retired story also carries its replacement's id tag, and a story with no replacement carries only its own", async ({ request }) => {
    const minimal = await request.get(story("minimal"));
    const [minimalId] = idTagsOf(minimal);
    expect(minimalId).toBeTruthy();
    const retired = await request.get(story("retired"));
    expect(idTagsOf(retired)).toHaveLength(2);
    expect(idTagsOf(retired)).toContain(minimalId);
    expect(idTagsOf(minimal)).toHaveLength(1);
  });

  test("PC4 a 404 for a draft, an unknown slug and an unknown path under /projects/ is no-store with no cache tag and no cookie", async ({
    request,
  }) => {
    for (const address of [story(DRAFT), story("no-such-project"), "/projects/no-such/deeper/"]) {
      const response = await request.get(address);
      expect(response.status(), address).toBe(404);
      expect(response.headers()["cloudflare-cdn-cache-control"], address).toContain("no-store");
      expect(response.headers()["cache-tag"], address).toBeUndefined();
      expect(response.headers()["set-cookie"], address).toBeUndefined();
    }
  });

  test("PH1 the story, the index and the 404 carry the header contract", async ({ request }) => {
    for (const address of [story("every-part"), INDEX, story(DRAFT)]) {
      const response = await request.get(address);
      for (const [name, value] of contract) {
        if (name === "content-security-policy") continue;
        expect(response.headers()[name], `${address} ${name}`).toBe(value);
      }
    }
  });

  test("PH2 the story and the index carry a hash-based policy with no unsafe-inline and load with no violation", async ({ page }) => {
    await recordCspViolations(page);
    for (const address of [story("every-part"), story("retired-named"), INDEX]) {
      const response = await page.goto(address);
      expect(response?.status(), address).toBe(200);
      // A browser response joins two header lines with a newline (an API response joins them with a comma).
      const policies = (response!.headers()["content-security-policy"] ?? "").split(/[,\n]/).map((policy) => policy.trim());
      // The page's own hash-built policy sits beside the contract's (tests/e2e/header-contract.spec.ts).
      expect(policies, address).toContain(contract.get("content-security-policy"));
      const own = policies.find((policy) => /script-src[^;]*'sha(256|384|512)-/.test(policy));
      expect(own, `${address} has a hash-based script policy`).toBeDefined();
      expect(own, address).toMatch(/style-src[^;]*'sha(256|384|512)-/);
      for (const policy of policies) expect(policy, address).not.toContain("'unsafe-inline'");
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      expect(await cspViolations(page), address).toEqual([]);
    }
  });

  test("PH3 the canonical link is the public address on www.doncoleman.ca, with no query string", async ({ page }) => {
    await page.goto(`${story("every-part")}?utm_source=test`);
    expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toBe(`${ORIGIN}${story("every-part")}`);
    await page.goto(`${INDEX}?theme=tooling`);
    expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toBe(`${ORIGIN}${INDEX}`);
  });
});

// Behaviour the old production-build spec (`projects.spec.ts`, removed in slice 10, T035) covered and the switch keeps:
// it now runs on the seeded server, against the eleven published projects.
test.describe("kept from the old project spec (T035)", () => {
  test("the Projects page opens a story from its row, and the header Projects link is current on both", async ({ page }) => {
    for (const [path, value] of [
      [INDEX, "page"],
      [story("every-part"), "true"],
    ] as const) {
      await page.goto(path);
      const current = page.locator("#primary-nav-list a[aria-current]");
      await expect(current).toHaveCount(1);
      await expect(current).toHaveText("Projects");
      await expect(current).toHaveAttribute("aria-current", value);
      await expect(current).toHaveClass(/underline/);
    }
    await page.goto(INDEX);
    await page.locator('[data-project="every-part"] h2 a').click();
    await expect(page).toHaveURL(new RegExp(`${story("every-part")}$`));
    await expect(page.locator("h1")).toHaveText("Every part");
  });

  test("a row's visual opens the story and dims on hover without moving anything", async ({ page }) => {
    await page.goto(INDEX);
    const row = page.locator("[data-project]").first();
    const href = await row.locator("h2 a").getAttribute("href");
    const visual = row.locator("[data-project-visual]");
    const image = visual.locator("img");
    const boxes = async () => ({ text: await row.locator("[data-project-text]").boundingBox(), visual: await visual.boundingBox() });
    const before = await boxes();
    await image.hover();
    await expect.poll(() => image.evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(1);
    expect(await boxes()).toEqual(before);
    await image.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
  });

  test("a row is two columns at 1280px and one column at 390px", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(INDEX);
    const text = await page.locator("[data-project-text]").first().boundingBox();
    const visual = await page.locator("[data-project-visual]").first().boundingBox();
    expect(visual!.x).toBeGreaterThan(text!.x + text!.width - 1);
    await page.setViewportSize({ width: 390, height: 844 });
    const textNarrow = await page.locator("[data-project-text]").first().boundingBox();
    const visualNarrow = await page.locator("[data-project-visual]").first().boundingBox();
    expect(visualNarrow!.y).toBeGreaterThanOrEqual(textNarrow!.y + textNarrow!.height - 1);
  });

  for (const size of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    test(`a part heading is the same size as a post heading at ${size.width}px (FR-003)`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto("/writing/every-part/");
      const postSize = await page.locator("main .prose h2").first().evaluate((el) => getComputedStyle(el).fontSize);
      await page.goto(story("every-part"));
      for (const name of ["Problem", "Options", "Build", "Lessons"]) {
        await expect(page.getByRole("heading", { level: 2, name, exact: true })).toHaveCSS("font-size", postSize);
      }
    });

    test(`keyboard focus on a Build link, a table region and the invitation link is outlined, visible and uncovered at ${size.width}px (FR-027)`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await page.goto(story("every-part"));
      const targets = [
        ["a Build link", page.locator("[data-build-links] a").first()],
        ["the table region", page.getByRole("region", { name: "Table 1", exact: true })],
        ["the invitation link", page.locator("[data-invitation]")],
      ] as const;
      for (const [name, target] of targets) {
        await target.focus();
        await expect(target, name).toBeFocused();
        // The page scrolls smoothly when motion is allowed, so wait for the scroll to settle before measuring.
        await page.evaluate(
          () =>
            new Promise<void>((resolve) => {
              let last = -1;
              let still = 0;
              const tick = () => {
                still = window.scrollY === last ? still + 1 : 0;
                last = window.scrollY;
                if (still >= 10) resolve();
                else requestAnimationFrame(tick);
              };
              requestAnimationFrame(tick);
            }),
        );
        const result = await target.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const bar = document.querySelector("[data-progress]");
          const barBottom = bar && getComputedStyle(bar).display !== "none" ? bar.getBoundingClientRect().bottom : 0;
          const hit = document.elementFromPoint(rect.left + Math.min(rect.width / 2, 40), rect.top + Math.min(rect.height / 2, 10));
          const covered = !hit || !(hit === el || el.contains(hit) || hit.contains(el));
          return { top: rect.top, bottom: rect.bottom, barBottom, innerHeight: window.innerHeight, covered, outline: getComputedStyle(el).outlineStyle };
        });
        expect(result.top >= result.barBottom && result.bottom <= result.innerHeight && !result.covered, `${name}: ${JSON.stringify(result)}`).toBe(true);
        expect(result.outline, `${name} shows a focus outline`).not.toBe("none");
      }
    });
  }

  test("the invitation opens the contact form about the project, with no cookie and no new origin", async ({ page, context }) => {
    const origins = new Set<string>();
    page.on("request", (request) => origins.add(new URL(request.url()).origin));
    await page.goto(story("every-part"));
    const beforeCookies = await context.cookies();
    await page.locator("[data-invitation]").click();
    await expect(page).toHaveURL(/\/contact\/\?project=every-part$/);
    await expect(page.locator("#contact-project")).toHaveText("About: every-part");
    expect(await context.cookies()).toEqual(beforeCookies);
    expect([...origins]).toEqual(["http://localhost:4321"]);
  });
});

// The projects pages without script, on the seeded fixture server (port 4321, project `e2e`; slice 10,
// task T020; US5; contracts/project-rendering.md PS8, PB). The story needs no script of its own, and the index
// lists every project with the filter controls, status and empty message all hidden, never dead. Only a browser shows these, which is why they are not seeded request tests.
test.describe("projects without JavaScript (PS8, PB)", () => {
  const STORY = "/projects/every-part/";
  const TITLE = "Every part";

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("the story reads fully: four parts, alt text, both comparisons, all links and the invitation", async ({ page }) => {
      await page.goto(STORY);
      await expect(page.locator("main h2")).toHaveText(["Problem", "Options", "Build", "Lessons"]);
      for (const heading of await page.locator("main h2").all()) await expect(heading).toBeVisible();
      const images = page.locator("main article img");
      const count = await images.count();
      expect(count).toBe(2);
      for (let i = 0; i < count; i += 1) await expect(images.nth(i)).toHaveAttribute("alt", /.+/);
      await expect(page.getByRole("region", { name: "Table 1", exact: true }).getByRole("table")).toBeVisible();
      await expect(page.getByRole("region", { name: "Table 2", exact: true }).getByRole("table")).toBeVisible();
      await expect(page.getByRole("navigation", { name: "In this story" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Every part stand-in" })).toBeVisible();
      await expect(page.getByRole("link", { name: `Source code for ${TITLE}` })).toBeVisible();
      await expect(page.locator("[data-invitation-text]")).toBeVisible();
      await expect(page.getByRole("link", { name: `Tell me about a problem like ${TITLE}` })).toBeVisible();
    });

    test("the story has no script beyond the shell's", async ({ page }) => {
      const scripts = async (path: string) => {
        const html = await (await page.request.get(path)).text();
        return Array.from(html.matchAll(/<script\b[^>]*>/g), (m) => m[0]).sort();
      };
      expect(await scripts(STORY)).toEqual(await scripts("/terms-of-use/"));
    });

    test("the index lists every project and shows no controls, status or empty message", async ({ page }) => {
      await page.goto(INDEX);
      const rows = page.locator("[data-project]");
      await expect(rows).toHaveCount(PUBLISHED.length);
      for (const row of await rows.all()) {
        await expect(row).toBeVisible();
        await expect(row.getByRole("link")).toHaveCount(1);
      }
      await expect(page.locator("[data-filter-controls]")).toBeHidden();
      await expect(page.locator("[data-filter-status]")).toBeHidden();
      await expect(page.locator("[data-filter-empty]")).toBeHidden();
      await expect(page.locator("[data-filter-controls] button:visible")).toHaveCount(0);
      await expect(page.locator("project-filter[data-ready]")).toHaveCount(0);
    });

    test("a project row opens its story", async ({ page }) => {
      await page.goto(INDEX);
      await page.getByRole("link", { name: TITLE, exact: true }).first().click();
      await expect(page).toHaveURL(new RegExp(`${STORY}$`));
      await expect(page.locator("h1")).toHaveText(TITLE);
    });
  });

  test.describe("with the island script blocked", () => {
    test("the controls stay hidden and every project stays listed", async ({ page }) => {
      // The island script is part of the page, so blocking it means removing every script tag.
      await page.route("**/projects/", async (route) => {
        const response = await route.fetch();
        const html = (await response.text()).replace(/<script\b[\s\S]*?<\/script>/g, "");
        await route.fulfill({ response, body: html });
      });
      await page.goto(INDEX);
      await expect(page.locator("[data-project]")).toHaveCount(PUBLISHED.length);
      await expect(page.locator("project-filter[data-ready]")).toHaveCount(0);
      await expect(page.locator("[data-filter-controls] button:visible")).toHaveCount(0);
      await expect(page.locator("[data-filter-status]")).toBeHidden();
      await expect(page.locator("[data-filter-empty]")).toBeHidden();
    });
  });
});

// Reflow of the project stories at 320 CSS px, on the seeded fixture server (port 4321, project `e2e`;
// slice 10, task T020; FR-012; WCAG 1.4.10). No sideways scroll on `every-part` (two tables, a photo and a
// diagram) and on `retired-named`, whose retired note carries a name over 60 characters; a table's own region
// may scroll, and with the keyboard. Only a browser shows this.
test.describe("projects reflow at 320 px (FR-012, WCAG 1.4.10)", () => {
  test.use({ viewport: { width: 320, height: 800 } });

  const noSidewaysScroll = async (page: Page) => {
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  };

  test("every-part does not scroll sideways, and each table scrolls inside its own region with the keyboard", async ({ page }) => {
    const response = await page.goto("/projects/every-part/");
    expect(response?.status()).toBe(200);
    await noSidewaysScroll(page);
    const region = page.getByRole("region", { name: "Table 1", exact: true });
    await region.scrollIntoViewIfNeeded();
    await region.focus();
    await expect(region).toBeFocused();
    expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
    await noSidewaysScroll(page);
  });

  test("every-part's pictures and diagram fit the column", async ({ page }) => {
    await page.goto("/projects/every-part/");
    for (const img of await page.locator("main article img").all()) {
      await img.scrollIntoViewIfNeeded();
      const box = (await img.boundingBox())!;
      expect(box.x + box.width, (await img.getAttribute("alt")) ?? "").toBeLessThanOrEqual(320);
    }
  });

  test("retired-named's long retired note wraps inside the viewport", async ({ page }) => {
    const response = await page.goto("/projects/retired-named/");
    expect(response?.status()).toBe(200);
    const note = page.locator("[data-retired-note]");
    await expect(note).toContainText(LONG_REPLACEMENT);
    await noSidewaysScroll(page);
    const box = (await note.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    const link = (await note.locator("a").boundingBox())!;
    expect(link.x + link.width).toBeLessThanOrEqual(320);
  });

  test("the Projects page does not scroll sideways", async ({ page }) => {
    await page.goto("/projects/");
    await noSidewaysScroll(page);
  });
});

// The projects pages in forced-colours mode, on the seeded fixture server (port 4321, project `e2e`;
// slice 10, task T020; US5; FR-024; contracts/project-rendering.md PB3). Author colours are replaced by the
// system palette, so what must survive is structure: borders, the chosen option (bold, which forced colours
// leave alone, and no longer a word or a row edge: PB3 and FR-011), the status, the progress bar and focus.
// Only a browser shows this.
test.describe("projects in forced colours (FR-024, PB3)", () => {
  const STORY = "/projects/every-part/";

  test.use({ forcedColors: "active", reducedMotion: "no-preference", viewport: { width: 1280, height: 800 } });

  /** What a system colour keyword resolves to, as the browser reports it. */
  const systemColor = (page: Page, keyword: string) =>
    page.evaluate((value) => {
      const probe = document.createElement("span");
      probe.style.color = value;
      document.body.append(probe);
      const resolved = getComputedStyle(probe).color;
      probe.remove();
      return resolved;
    }, keyword);

  test("the comparison table keeps visible borders", async ({ page }) => {
    await page.goto(STORY);
    const canvasText = await systemColor(page, "CanvasText");
    const region = page.getByRole("region", { name: "Table 1", exact: true });
    const cell = region.locator("td").first();
    await expect(cell).toHaveCSS("border-top-color", canvasText);
    expect(parseFloat(await cell.evaluate((el) => getComputedStyle(el).borderTopWidth))).toBeGreaterThan(0);
    await expect(region.locator("th").first()).toHaveCSS("border-top-color", canvasText);
  });

  test("every answer is in words, so no answer depends on its tint", async ({ page }) => {
    await page.goto(STORY);
    const answers = page.getByRole("region", { name: "Table 1", exact: true }).locator("tbody tr td:not(:first-child)");
    expect(await answers.count()).toBeGreaterThan(0);
    for (const cell of await answers.all()) await expect(cell).toHaveText(/yes|partly|no/i);
  });

  test("PB3 the chosen option stays bold, heavier than its neighbours, without any colour", async ({ page }) => {
    await page.goto(STORY);
    const region = page.getByRole("region", { name: "Table 1", exact: true });
    const weight = (name: string) =>
      region.getByRole("cell", { name }).evaluate((el) => Number(getComputedStyle(el.querySelector("strong") ?? el).fontWeight));
    expect(await weight("A service")).toBeGreaterThanOrEqual(600);
    expect(await weight("A script")).toBeLessThan(600);
  });

  test("the status pill keeps a border", async ({ page }) => {
    await page.goto(STORY);
    const status = page.locator("[data-status]").first();
    await expect(status).toBeVisible();
    expect(parseFloat(await status.evaluate((el) => getComputedStyle(el).borderTopWidth))).toBeGreaterThan(0);
    await expect(status).toHaveCSS("border-top-color", await systemColor(page, "CanvasText"));
  });

  test("the progress bar is drawn in a system colour as the page scrolls", async ({ page }) => {
    await page.goto(STORY);
    const bar = page.locator("[data-progress]");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
    await expect.poll(() => bar.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(100);
    await expect(bar).toHaveCSS("background-color", await systemColor(page, "Highlight"));
  });

  test("keyboard focus is outlined", async ({ page }) => {
    await page.goto(STORY);
    const link = page.locator("[data-invitation]");
    await link.focus();
    await expect(link).toBeFocused();
    const outline = await link.evaluate((el) => {
      const style = getComputedStyle(el);
      return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
    });
    expect(outline.style).not.toBe("none");
    expect(outline.width).toBeGreaterThan(0);
  });

  test("the index keeps row borders", async ({ page }) => {
    await page.goto("/projects/");
    await expect(page.locator("[data-project]").first()).toHaveCSS("border-top-color", await systemColor(page, "CanvasText"));
  });
});

// Motion on the projects pages, on the seeded fixture server (port 4321, project `e2e`; slice 10, task
// T020; US5; FR-010; contracts/project-rendering.md PS8). All of it is CSS: a reading-progress bar and a
// cross-document view transition. Both are off under reduced motion, and none of it hides content.
test.describe("projects motion (FR-010, PS8)", () => {
  const STORY = "/projects/every-part/";
  const SLUG = "every-part";

  /** The @view-transition rules that apply to this page right now, nested rules included. */
  const activeViewTransitionRules = (page: Page) =>
    page.evaluate(() => {
      const found: string[] = [];
      const walk = (rules: CSSRuleList) => {
        for (const rule of Array.from(rules)) {
          const text = rule.cssText;
          if (text.startsWith("@view-transition")) found.push(text);
          else if (rule instanceof CSSMediaRule) {
            if (window.matchMedia(rule.conditionText).matches) walk(rule.cssRules);
          } else if (rule instanceof CSSSupportsRule) {
            if (CSS.supports(rule.conditionText)) walk(rule.cssRules);
          } else if ("cssRules" in rule) walk((rule as CSSGroupingRule).cssRules);
        }
      };
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          walk(sheet.cssRules);
        } catch {
          // A cross-origin sheet cannot be read; the site serves its own.
        }
      }
      return found;
    });

  test.describe("with motion allowed", () => {
    test.use({ reducedMotion: "no-preference", viewport: { width: 1440, height: 900 } });

    test("the title-pairing style and the progress bar raise no Content Security Policy violation", async ({ page }) => {
      await recordCspViolations(page);
      for (const path of [STORY, "/projects/"]) {
        await page.goto(path);
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        expect(await cspViolations(page), path).toEqual([]);
      }
    });

    test("shows a progress bar that fills as the page scrolls", async ({ page }) => {
      await page.goto(STORY);
      const bar = page.locator("[data-progress]");
      await expect(bar).toHaveCSS("display", "block");
      await expect(bar).toHaveAttribute("aria-hidden", "true");
      const width = () => bar.evaluate((el) => el.getBoundingClientRect().width);
      expect(await width()).toBeLessThan(2);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
      await expect.poll(width).toBeGreaterThan(300);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect.poll(width).toBeGreaterThan(1400);
    });

    test("opts in to cross-document view transitions and names the title", async ({ page }) => {
      await page.goto(STORY);
      const rules = await activeViewTransitionRules(page);
      expect(rules).toHaveLength(1);
      expect(rules[0]).toMatch(/navigation:\s*auto/);
      await expect(page.locator("h1")).toHaveCSS("view-transition-name", `project-${SLUG}`);
      await page.goto("/projects/");
      expect(await activeViewTransitionRules(page)).toHaveLength(1);
      await expect(page.locator(`[data-project="${SLUG}"] [data-project-title]`)).toHaveCSS(
        "view-transition-name",
        `project-${SLUG}`,
      );
    });

  });

  /** Resolve any CSS colour to sRGB channels by painting it on a canvas. */
  const contrastRatio = (page: Page) =>
    page.evaluate(() => {
      const toRgb = (color: string): [number, number, number] => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        ctx.fillStyle = "#000";
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        return [r!, g!, b!];
      };
      const luminance = ([r, g, b]: [number, number, number]) => {
        const lin = (v: number) => {
          const c = v / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      };
      const bar = getComputedStyle(document.querySelector("[data-progress]")!).backgroundColor;
      let background = "rgb(255, 255, 255)";
      for (const el of [document.body, document.documentElement]) {
        const bg = getComputedStyle(el).backgroundColor;
        if (bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
          background = bg;
          break;
        }
      }
      const a = luminance(toRgb(bar));
      const b = luminance(toRgb(background));
      return { bar, background, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
    });

  test.describe("progress bar contrast (FR-083, WCAG 1.4.11)", () => {
    test.use({ reducedMotion: "no-preference", viewport: { width: 1440, height: 900 } });
    for (const theme of ["light", "dark"] as const) {
      test(`is at least 3:1 against the page background in the ${theme} theme`, async ({ page }) => {
        await setTheme(page, theme);
        await page.goto(STORY);
        await expectThemeClass(page, theme);
        await expect(page.locator("[data-progress]")).toHaveCSS("display", "block");
        const { bar, background, ratio } = await contrastRatio(page);
        expect(ratio, `${bar} on ${background}`).toBeGreaterThanOrEqual(3);
      });
    }
  });

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });

    test("has no progress bar and no animation on a part heading", async ({ page }) => {
      await page.goto(STORY);
      await expect(page.locator("[data-progress]")).toHaveCSS("display", "none");
      const animated = await page.evaluate(() =>
        Array.from(document.querySelectorAll("main h2")).filter((el) => el.getAnimations().length > 0).length,
      );
      expect(animated).toBe(0);
    });

    test("has no transition on the project row visuals", async ({ page }) => {
      await page.goto("/projects/");
      await expect(page.locator("[data-project-visual] img").first()).toHaveCSS("transition-duration", "0s");
    });

    test("has no view transition on either page", async ({ page }) => {
      await page.goto(STORY);
      expect(await activeViewTransitionRules(page)).toEqual([]);
      await expect(page.locator("h1")).toHaveCSS("view-transition-name", "none");
      await page.goto("/projects/");
      expect(await activeViewTransitionRules(page)).toEqual([]);
    });

    test("still shows every part heading and the whole comparison", async ({ page }) => {
      await page.goto(STORY);
      await expect(page.locator("main h2")).toHaveCount(4);
      for (const heading of await page.locator("main h2").all()) await expect(heading).toBeVisible();
      await expect(page.getByRole("table")).toHaveCount(2);
      for (const table of await page.getByRole("table").all()) await expect(table).toBeVisible();
    });
  });

  // FR-060, FR-024 and the "Printing a story" edge case.
  test.describe("switching modes on an open story", () => {
    test.use({ reducedMotion: "no-preference", viewport: { width: 1440, height: 900 } });

    test("switching to reduced motion without a reload removes the bar and leaves every heading visible", async ({
      page,
    }) => {
      await page.goto(STORY);
      await expect(page.locator("[data-progress]")).toHaveCSS("display", "block");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(page.locator("[data-progress]")).toHaveCSS("display", "none");
      for (const heading of await page.locator("main h2").all()) await expect(heading).toBeVisible();
    });

    test("printing shows every part and the full comparison, and no progress bar", async ({ page }) => {
      await page.goto(STORY);
      await page.emulateMedia({ media: "print" });
      await expect(page.locator("[data-progress]")).toHaveCSS("display", "none");
      await expect(page.locator("main h2")).toHaveCount(4);
      for (const heading of await page.locator("main h2").all()) await expect(heading).toBeVisible();
      const comparison = page.getByRole("table").first();
      await expect(comparison).toBeVisible();
      const cut = await comparison.evaluate((el) => {
        const region = el.closest("[role=region]") ?? el;
        return { client: region.clientWidth, scroll: region.scrollWidth, overflow: getComputedStyle(region).overflowX };
      });
      expect(cut.scroll <= cut.client || cut.overflow === "visible", "the comparison is not cut off").toBe(true);
    });
  });
});
