// Pages drawn on request from the seeded fixture server (port 4322, project `sections`; slice 9, task T024;
// contracts/page-rendering.md T1 to T6, T8 to T15; contracts/public-routes.md G1 to G3, G5, GC2, GC4, GC6;
// spec FR-001 to FR-008, FR-007b). Written first and failing (Constitution I): no catch-all route or template
// reads the `pages` collection yet. Every visitor request sends no cookies (Playwright's `request` and `page`
// carry none unless a test sets them). Fixture slugs and texts are literals on purpose: the seed is test-owned
// content (docs/testing.md, "Real content in tests").
//
// Not covered here, with the layer that covers it:
//   - T14 (an unknown `template` value draws `default`): the seed's select field refuses a stored value
//     outside the four, so the case is the unit test of `toPageView` (tests/unit/cms/pages.test.ts).
//   - T3's 1200 px JPEG sharing image and T5's stored width and height: `localhost` is not an allowed image host
//     on this server and the seed's pictures are external with no stored size, so the resized `/_image` address
//     cannot show here (the same limit slice 10's PS9 and PB4 name); the sharing address is a preview check.
//   - A page read that throws (G7): the seeded database cannot be made to fail (tests/component/cms/
//     home-page-failure.test.ts).
import { test, expect, type APIResponse, type Page } from "@playwright/test";
import { headerRules } from "../helpers/headers";
import { cspViolations, recordCspViolations } from "./csp-violations.ts";

const contract = headerRules().get("/*")!;
const ORIGIN = "https://www.doncoleman.ca";

const tagsOf = (response: APIResponse) =>
  (response.headers()["cache-tag"] ?? "").split(",").map((tag) => tag.trim()).filter(Boolean);

async function entryId(page: Page, slug: string): Promise<string> {
  const response = await page.request.get(`/preview-link/?collection=pages&slug=${slug}`);
  expect(response.status(), "the fixture-only preview-link page answers for pages").toBe(200);
  const { id } = (await response.json()) as { id: string };
  expect(id).toBeTruthy();
  return id;
}

test.describe("every page (T1 to T4, T8)", () => {
  test("T1 T8 a default page has one h1, the page title, first in main, and the landmarks", async ({ page }) => {
    const response = await page.goto("/work-with-me/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("main h1")).toHaveCount(1);
    await expect(page.locator("main h1")).toHaveText("Work with me");
    const firstHeading = await page.locator("main").evaluate((main) => main.querySelector("h1, h2, h3, h4, h5, h6")?.tagName);
    expect(firstHeading, "the h1 comes before any other heading in main").toBe("H1");
    await expect(page.locator("main")).toContainText("Fixture text for the work with me page.");
    await expect(page.locator("header")).toHaveCount(1);
    await expect(page.locator('header nav[aria-label="Main"]')).toHaveCount(1);
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.locator("footer")).toHaveCount(1);
    // The skip link is the first focusable element and moves focus to main.
    await page.keyboard.press("Tab");
    await expect(page.locator("a:focus")).toHaveAttribute("href", "#main");
  });

  test("T8 the current page and the current section carry aria-current", async ({ page }) => {
    await page.goto("/about/");
    await expect(page.locator('header nav a[href="/about/"]')).toHaveAttribute("aria-current", "page");
    await expect(page.locator('header nav a[aria-current]')).toHaveCount(1);
    await page.goto("/work-with-me/");
    await expect(page.locator('header nav a[href="/work-with-me/"]')).toHaveAttribute("aria-current", "page");
    await page.goto("/privacy-policy/");
    await expect(page.locator("header nav a[aria-current]")).toHaveCount(0);
  });

  test("T1 a body that starts with a level-1 heading is drawn as written, after the page's own h1", async ({ page }) => {
    await page.goto("/fixture-h1-body/");
    const headings = await page.locator("main h1").evaluateAll((els) => els.map((el) => el.textContent?.trim()));
    expect(headings).toEqual(["A page whose body starts with a heading", "A level-1 heading in the body"]);
    const first = await page.locator("main").evaluate((main) => main.querySelector("h1")?.textContent?.trim());
    expect(first).toBe("A page whose body starts with a heading");
  });

  test("T2 the canonical link is the page's public address, with no query string", async ({ page }) => {
    await page.goto("/about/");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${ORIGIN}/about/`);
    await page.goto("/about/?x=1");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${ORIGIN}/about/`);
    await page.goto("/privacy/fixture-app/");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${ORIGIN}/privacy/fixture-app/`);
    await page.goto("/");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${ORIGIN}/`);
  });

  test("T3 the title and description come from the page, and the sharing tags are present", async ({ page }) => {
    await page.goto("/work-with-me/");
    await expect(page).toHaveTitle(/^Work with me\b/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", "The work with me page of the fixture site.");
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /Work with me/);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", "The work with me page of the fixture site.");
    // No sharing image set: the site default.
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /og-default\.png$/);
    // A page with its own sharing image does not fall back to the default.
    await page.goto("/sections/");
    expect(await page.locator('meta[property="og:image"]').getAttribute("content")).not.toMatch(/og-default\.png$/);
  });

  test("T4 GC4 GC6 a page carries the header contract and a hash-based policy, no cookie and no Vary on a request header", async ({ request }) => {
    const response = await request.get("/work-with-me/");
    expect(response.status()).toBe(200);
    for (const [name, value] of contract) {
      if (name === "content-security-policy") continue;
      expect(response.headers()[name], name).toBe(value);
    }
    // A page drawn on request carries its hash-built policy in a response header beside the contract's (the
    // built-page meta tag is for prerendered pages; tests/e2e/projects-seeded.spec.ts PH2 reads it the same
    // way): no policy allows inline code.
    const policies = (response.headers()["content-security-policy"] ?? "").split(/[,\n]/).map((part) => part.trim());
    expect(policies).toContain(contract.get("content-security-policy"));
    expect(policies.find((part) => /script-src[^;]*'sha(256|384|512)-/.test(part))).toBeDefined();
    for (const part of policies) expect(part).not.toContain("'unsafe-inline'");
    expect(response.headers()["set-cookie"]).toBeUndefined();
    const vary = (response.headers()["vary"] ?? "").toLowerCase();
    expect(vary).not.toMatch(/cookie|authorization|x-/);
  });
});

test.describe("addresses (G1 to G3, G5)", () => {
  test("G1 G2 G3 a published page answers at its path, the home page at / and About at /about/", async ({ request }) => {
    for (const address of ["/", "/about/", "/contact/", "/work-with-me/", "/privacy-policy/", "/terms-of-use/", "/technology/"]) {
      expect((await request.get(address)).status(), address).toBe(200);
    }
  });

  test("G5 an address under a page answers 404, the no-slash form answers the page, a query string changes nothing", async ({ request }) => {
    expect((await request.get("/about/nothing/")).status()).toBe(404);
    expect((await request.get("/contact")).status()).toBe(200);
    expect((await request.get("/about/?x=1")).status()).toBe(200);
  });

  test("G1 a nested page answers at its stored path", async ({ page }) => {
    const response = await page.goto("/privacy/fixture-app/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("main h1")).toHaveText("Fixture app privacy");
    await expect(page.locator("main")).toContainText("Fixture nested page text.");
  });
});

test.describe("pictures (T5, T6)", () => {
  test("T5 the feature picture is eager and keeps its alt text and caption", async ({ page }) => {
    await page.goto("/sections/");
    const picture = page.locator("main article figure img").first();
    await expect(picture).toHaveAttribute("alt", "A plain blue-grey rectangle used as a feature image");
    await expect(picture).toHaveAttribute("loading", "eager");
    await expect(page.locator("main article figure figcaption").first()).toHaveText("A caption under the feature image");
  });

  test("T5 a picture with no alt text draws as alt=\"\"", async ({ page }) => {
    await page.goto("/fixture-no-alt-page/");
    const picture = page.locator("main article figure img").first();
    await expect(picture).toHaveCount(1);
    await expect(picture).toHaveAttribute("alt", "");
  });

  test("T6 a missing media record leaves the picture out and draws the rest", async ({ page }) => {
    const response = await page.goto("/fixture-missing-picture/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("main h1")).toHaveText("A page whose picture is missing");
    await expect(page.locator("main")).toContainText("Fixture text.");
    await expect(page.locator("main article figure")).toHaveCount(0);
    await expect(page.locator("main img")).toHaveCount(0);
  });
});

test.describe("body blocks (T9, FR-007b)", () => {
  test("T9 the built-in blocks page draws a code block, a table and a captioned image with no style attribute, inline script or inline handler", async ({
    page,
  }) => {
    await recordCspViolations(page);
    const response = await page.goto("/built-in-blocks/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("main h1")).toHaveText("Built-in blocks");
    // Drawn by the site's own page route and shell, not by a fixture-only route.
    await expect(page.locator('header nav[aria-label="Main"]')).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /\S/);
    await expect(page.locator("main .emdash-code")).toHaveCount(1);
    await expect(page.locator("main .table-wrapper")).toHaveCount(1);
    await expect(page.locator("main figure figcaption")).not.toHaveCount(0);
    const main = await page.locator("main").evaluate((el) => el.outerHTML);
    expect(main, "no style attribute").not.toMatch(/\sstyle=/i);
    expect(main, "no inline event handler").not.toMatch(/\son[a-z]+=/i);
    expect(main, "no inline script").not.toMatch(/<script\b(?![^>]*\ssrc=)/i);
    expect(await cspViolations(page)).toEqual([]);
  });

  test("T9 the sections page draws headings, a link and three captioned pictures in its body", async ({ page }) => {
    await page.goto("/sections/");
    await expect(page.locator("main h2").filter({ hasText: "A second-level heading" })).toHaveCount(1);
    await expect(page.locator('main a[href="/contact/"]', { hasText: "Architecture reviews" })).toHaveCount(1);
    await expect(page.locator("main figure")).toHaveCount(4);
  });
});

test.describe("the home template (T11)", () => {
  test("T11 draws the intro card with the stored name, tagline, bio, photo and two buttons, and no body", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("main h1")).toHaveCount(1);
    await expect(page.locator("main h1")).toHaveText("Fixture Name");
    await expect(page.locator("main")).toContainText("A fixture tagline for the home page");
    await expect(page.locator("main")).toContainText("A short fixture biography that exists only in the test site.");
    await expect(page.locator('main img[alt="A plain fixture photograph"]')).toHaveAttribute("loading", "eager");
    await expect(page.locator('main a:has-text("Read the writing")')).toHaveAttribute("href", "/writing/");
    await expect(page.locator('main a:has-text("Get in touch")')).toHaveAttribute("href", "/contact/");
    // Then Now, Start here and Recent writing, in that order.
    const order = await page.evaluate(() => {
      const parts = ["[data-now]", "[data-start-here]", "[data-recent-writing]"].map((s) => document.querySelector(s));
      return parts.every(Boolean) && parts.slice(1).every((el, i) => !!(parts[i]!.compareDocumentPosition(el!) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    expect(order, "Now, Start here, Recent writing").toBe(true);
  });

  test("T11 a button with a label and no address is left out, and the body shows only when it has text", async ({ page }) => {
    await page.goto("/fixture-home-text/");
    await expect(page.locator("main h1")).toHaveText("Fixture Name");
    await expect(page.locator("main")).toContainText("A fixture biography.");
    await expect(page.locator('main a:has-text("A button with no address")')).toHaveCount(0);
    await expect(page.locator("main")).toContainText("A fixture body shown under the intro card.");
    // The body sits between the card and Now.
    const between = await page.evaluate(() => {
      const body = [...document.querySelectorAll("main *")].find((el) => el.textContent === "A fixture body shown under the intro card.");
      const now = document.querySelector("[data-now]");
      const bio = [...document.querySelectorAll("main *")].find((el) => el.textContent === "A fixture biography.");
      if (!body || !now || !bio) return false;
      return !!(bio.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(body.compareDocumentPosition(now) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(between, "card, body, then Now").toBe(true);
    // The page with no body text draws none.
    await page.goto("/");
    await expect(page.locator("main")).not.toContainText("A fixture body shown under the intro card.");
  });
});

test.describe("the About template (T12)", () => {
  test("T12 draws the title, feature picture, text before the timeline, the timeline, then the text after", async ({ page }) => {
    await page.goto("/about/");
    await expect(page.locator("main h1")).toHaveText("About");
    await expect(page.locator('main img[alt="A plain blue-grey rectangle used as a feature image"]')).toHaveCount(1);
    const order = await page.evaluate(() => {
      const find = (text: string) => [...document.querySelectorAll("main p")].find((el) => el.textContent?.includes(text));
      const parts = [find("Fixture text before the timeline"), document.querySelector("[data-career]"), find("Fixture text after the timeline")];
      return parts.every(Boolean) && parts.slice(1).every((el, i) => !!(parts[i]!.compareDocumentPosition(el!) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    expect(order, "text, timeline, text after").toBe(true);
  });

  test("T12 draws nothing after the timeline when the second text is empty", async ({ page }) => {
    await page.goto("/fixture-about-short/");
    await expect(page.locator("main h1")).toHaveText("About without a closing text");
    await expect(page.locator("main")).toContainText("Fixture text before the timeline.");
    const lastIsTimeline = await page.evaluate(() => {
      const timeline = document.querySelector("[data-career]");
      if (!timeline) return false;
      const rest = [...document.querySelectorAll("main p")].filter((el) => !timeline.contains(el) && timeline.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
      return rest.length === 0;
    });
    expect(lastIsTimeline, "no paragraph after the timeline").toBe(true);
  });
});

test.describe("the contact template (T13, T15)", () => {
  test("T13 draws each note paragraph as one <p>, then the form and the privacy sentence linking /privacy-policy/", async ({ page }) => {
    await page.goto("/contact/");
    await expect(page.locator("main h1")).toHaveText("Contact");
    const note = page.locator("[data-contact-note-body] p");
    await expect(note).toHaveText(["Fixture note on the contact page.", "A second fixture paragraph."]);
    await expect(page.locator("main form")).toHaveCount(1);
    await expect(page.locator('[data-contact-privacy] a[href="/privacy-policy/"]').first()).toBeVisible();
  });

  test("T13 a page with no note draws no note paragraphs and still draws the form", async ({ page }) => {
    await page.goto("/fixture-contact-plain/");
    await expect(page.locator("main h1")).toHaveText("Contact without a note");
    await expect(page.locator("[data-contact-note-body] p")).toHaveCount(0);
    await expect(page.locator("main form")).toHaveCount(1);
  });

  test("T15 two contact pages each draw one form", async ({ page }) => {
    for (const address of ["/contact/", "/contact-form/"]) {
      await page.goto(address);
      await expect(page.locator("main form"), address).toHaveCount(1);
      await expect(page.locator("main form button[type=submit], main form [data-send-label]").first(), address).toBeVisible();
    }
  });
});

test.describe("cache tags (GC2)", () => {
  test("GC2 a page carries pages, both menu tags and its entry id and nothing it does not show", async ({ page }) => {
    const id = await entryId(page, "work-with-me");
    const tags = tagsOf(await page.request.get("/work-with-me/"));
    for (const tag of ["pages", "emdash:menu:header", "emdash:menu:footer", id]) expect(tags, tag).toContain(tag);
    expect(tags).not.toContain("posts");
    expect(tags).not.toContain("projects");
  });

  test("GC2 the home page also carries posts and projects, About carries posts", async ({ page }) => {
    const home = tagsOf(await page.request.get("/"));
    for (const tag of ["pages", "posts", "projects", "emdash:menu:header", "emdash:menu:footer", await entryId(page, "home")]) {
      expect(home, `home ${tag}`).toContain(tag);
    }
    const about = tagsOf(await page.request.get("/about/"));
    for (const tag of ["pages", "posts", "emdash:menu:header", "emdash:menu:footer", await entryId(page, "about")]) {
      expect(about, `about ${tag}`).toContain(tag);
    }
  });

  test("GC4 GC6 a cached page carries no cookie, tags hold fixed names and ids only, and the answer is not no-store", async ({ request }) => {
    const response = await request.get("/about/");
    expect(response.headers()["set-cookie"]).toBeUndefined();
    expect(response.headers()["cloudflare-cdn-cache-control"] ?? "").not.toContain("no-store");
    for (const tag of tagsOf(response)) expect(tag, tag).toMatch(/^[A-Za-z0-9:_\/.-]+$/);
  });
});
