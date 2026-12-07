// The home page and About drawn on request from the seeded fixture server (port 4322, project `sections`;
// slice 8, task T036; contracts/public-routes.md R8, R9, L3, L4; spec FR-003, FR-003a, FR-003b). Written
// first and failing (FR-024a step 1): the home and About sections still read posts from files, not from
// EmDash. Fixed expectations and fixture slugs are literals on purpose (test-owned seed content,
// docs/testing.md "Real content in tests").
//
// Seed data these cases name (seed/fixtures.json):
//   - Recent writing is the newest three published posts: every-part (2099), fixture-no-alt, fixture-both-series.
//   - Start here, reading path "Fixture path one": the item named `fixture-old-address` is a post renamed to
//     `text-only` (a redirect row), so it shows under /writing/text-only/ with the current title. The same
//     reading paths hold a slug that names no post (`fixture-missing-post`) and an item whose redirect chain is longer than 3 hops
//     (`fixture-loop-a`, a four-hop chain, because EmDash refuses to store a true loop): both are left out and the page still draws.
//   - About's career step "Team Lead" names `fixture-old-address` and `fixture-draft` among its related posts:
//     the rename is followed and the draft dropped (R9).
// The fixture reading-path and career items arrive in Phase 8 (tasks T127), so until then the Start here and
// About cases also fail for that reason, which is the data path not yet built.
import { test, expect, type Page } from "@playwright/test";

const RENAMED_TITLE = "A post with no feature image";
const DRAFT = "/writing/fixture-draft/";

const hrefs = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((links) => links.map((a) => a.getAttribute("href")));

test.describe("home (R8)", () => {
  test("L3 Recent writing shows the newest three published posts, newest first, and no draft", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    const recent = page.locator("[data-recent-writing]");
    await expect(recent.locator("[data-post-card]")).toHaveCount(3);
    expect(await hrefs(page, "[data-recent-writing] [data-post-card] h3 a")).toEqual([
      "/writing/every-part/",
      "/writing/fixture-no-alt/",
      "/writing/fixture-both-series/",
    ]);
    expect(await page.content()).not.toContain("fixture-draft");
  });

  test("L4 FR-003b Start here follows a renamed post to its new address and current title", async ({ page }) => {
    await page.goto("/");
    const start = page.locator("[data-start-here]");
    const renamed = start.locator('li[data-kind="post"] a[href="/writing/text-only/"]');
    await expect(renamed.first()).toBeVisible();
    await expect(renamed.first()).toContainText(RENAMED_TITLE);
    // The old address is never linked.
    await expect(start.locator('a[href="/writing/fixture-old-address/"]')).toHaveCount(0);
  });

  test("L4 FR-003 Start here leaves out a missing slug and a loop, and the page still draws", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("[data-start-here]")).toBeVisible();
    await expect(page.locator("[data-start-here] a[href*='fixture-loop']")).toHaveCount(0);
    await expect(page.locator("[data-start-here] a[href*='fixture-missing-post']")).toHaveCount(0);
    // Every post link left in Start here names a seeded published post.
    const published = [
      "every-part", "fixture-no-alt", "fixture-both-series", "long-title", "text-only", "built-in-blocks",
      ...Array.from({ length: 13 }, (_, i) => `fixture-post-${String(i + 1).padStart(2, "0")}`),
    ].map((slug) => `/writing/${slug}/`);
    for (const href of await hrefs(page, '[data-start-here] li[data-kind="post"] a')) {
      expect(published, String(href)).toContain(href);
    }
    // The paths that held only good items still draw their good items.
    await expect(page.locator("[data-start-here] [data-reading-path]")).toHaveCount(4);
    await expect(page.locator('[data-start-here] a[href="/writing/fixture-post-02/"]')).toHaveCount(1);
  });
});

// Slice 10 (T017; contracts/project-rendering.md PH-S1, PH-S2; spec FR-016): a project item in Start here is read from
// EmDash. "Fixture path two" names `fixture-old-project` (renamed to `minimal` by a redirect) and `draft` (not
// published). A project missing altogether is covered by the unit tests of the resolver, because the seed test
// requires every seeded reading-path item to exist.
test.describe("Start here project items (PH-S1, PH-S2)", () => {
  test("PH-S1 a project named by its old slug shows under its current title, address and reading time", async ({ page }) => {
    await page.goto("/");
    const item = page.locator('[data-start-here] li[data-kind="project"] a[href="/projects/minimal/"]');
    await expect(item).toHaveCount(1);
    await expect(item).toContainText("Minimal project");
    await expect(page.locator('[data-start-here] li[data-kind="project"]').filter({ hasText: "Minimal project" })).toContainText(/\d+ min/);
    await expect(page.locator('[data-start-here] a[href="/projects/fixture-old-project/"]')).toHaveCount(0);
  });

  test("PH-S2 an unpublished project is left out and the rest of the page draws", async ({ page, request }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("[data-start-here] [data-reading-path]")).toHaveCount(4);
    await expect(page.locator('[data-start-here] a[href="/projects/draft/"]')).toHaveCount(0);
    await expect(page.locator('[data-start-here] li[data-kind="project"]')).toHaveCount(1);
    // The path still shows its posts around the project.
    await expect(page.locator('[data-start-here] a[href="/writing/fixture-post-03/"]')).toHaveCount(1);
    const text = await (await request.get("/")).text();
    expect(text).not.toContain("Draft project");
  });
});

test.describe("About (R9)", () => {
  test("FR-003a the career step follows a rename and drops a draft", async ({ page }) => {
    const response = await page.goto("/about/");
    expect(response?.status()).toBe(200);
    const step = page.locator("[data-career] [data-step]").filter({ hasText: "Team Lead" });
    await expect(step).toHaveCount(1);
    const links = await hrefs(page, "[data-career] [data-step]:has([data-step-role]) [data-list=posts] a");
    expect(links).toContain("/writing/every-part/");
    expect(links).toContain("/writing/text-only/");
    expect(links).not.toContain(DRAFT);
    expect(links).not.toContain("/writing/fixture-old-address/");
    // The renamed post shows its current title.
    await expect(step.locator('[data-list=posts] a[href="/writing/text-only/"]').first()).toContainText(RENAMED_TITLE);
  });

  test("V1 an unpublished post is gone from About and from the home page", async ({ request }) => {
    for (const address of ["/", "/about/"]) {
      const text = await (await request.get(address)).text();
      expect(text, address).not.toContain("fixture-draft");
      expect(text, address).not.toContain("A draft post");
    }
  });
});

// Slice 11 (T009; spec 057; data-model.md sections 3, 5 and 6; contracts HN1, HN2, HS1 to HS4, SC1, SC2, SC4). Now, the reading paths
// and the career steps are read from EmDash on the seeded server. Every request below sends no cookies (the `request` fixture
// and a fresh `page` share none), and every expectation is a fixed value written from the seed, never derived from content.
//
// Seed texts these cases name (seed/fixtures.json, written by T026; the fixture-seed unit test pins the structure):
//   - Now: `now` (updated 2026-01-15, published) shows; `now-older` ("Older fixture work that is not shown.", 2025-06-01,
//     published) and `now-draft` ("Draft fixture work that is never shown.", 2026-03-01, draft) never show. `now` holds
//     open_to "Fixture note: open to a short chat about the tests, so please" and open_to_link_label "get in touch".
//   - Reading paths, in position then title order: "Fixture path one" (pos 1), "Fixture path two" (pos 2) and "Fixture path two,
//     continued" (pos 2, so title order, not slug order, puts it second), "Fixture path four" (pos 3). "Fixture path five" (pos 4)
//     is the fifth non-empty path and is cut. "Fixture path empty" (pos 1, only missing items, so it takes no slot) and "Fixture path
//     draft" (pos 1, draft) never show. Path one names fixture-post-02, the renamed fixture-old-address, a missing post, every-part
//     and fixture-post-02 again. Path three holds fixture-post-04 and fixture-post-05, path four fixture-post-06, path five
//     fixture-post-07.
//   - Career steps: the draft "05-draft-step" has the role "Draft Role" and is never shown.
const READ_TAGS = ["now", "reading_paths", "posts", "projects", "pages"];

test.describe("home: Now and Start here from EmDash (HN1, HN2, HS1 to HS4)", () => {
  test("HN1 Now shows the newest published entry's topics and date, and never an older or draft entry", async ({ page }) => {
    await page.goto("/");
    const now = page.locator("[data-now]");
    await expect(now).toHaveCount(1);
    await expect(now.locator("time")).toHaveAttribute("datetime", "2026-01-15");
    await expect(now.locator("[data-now-updated]")).toContainText("January 15, 2026");
    const topics = await now.locator("dd").allTextContents();
    expect(topics[0]).toBe("Fixture work in progress on the test site.");
    expect(topics[2]).toBe("Fixture research notes.");
    expect(topics[3]).toBe("Fixture experiments with small models.");
    const html = await page.content();
    expect(html).not.toContain("Older fixture work that is not shown.");
    expect(html).not.toContain("Draft fixture work that is never shown.");
  });

  test("HN2 the open-to line is the sentence, a space, a link to /contact/ with the label and a full stop", async ({ page }) => {
    await page.goto("/");
    const line = page.locator("[data-now-open-to] p");
    await expect(line).toHaveText("Fixture note: open to a short chat about the tests, so please get in touch.");
    await expect(line.locator("a")).toHaveAttribute("href", "/contact/");
    await expect(line.locator("a")).toHaveText("get in touch");
  });

  test("HS1 Start here shows four paths ordered by position then title, and cuts the fifth", async ({ page }) => {
    await page.goto("/");
    const titles = await page.locator("[data-start-here] [data-reading-path] h3").allTextContents();
    expect(titles.map((t) => t.trim())).toEqual(["Fixture path one", "Fixture path two", "Fixture path two, continued", "Fixture path four"]);
    for (const left of ["Fixture path five", "Fixture path empty", "Fixture path draft"]) expect(await page.content(), left).not.toContain(left);
    await expect(page.locator('[data-start-here] a[href="/writing/fixture-post-07/"]')).toHaveCount(0);
  });

  test("HS2 HS3 HS4 each path lists its resolved items: a rename followed, a missing item left out, a repeat shown once", async ({ page }) => {
    await page.goto("/");
    const items = async (title: string) =>
      hrefs(page, `[data-start-here] [data-reading-path]:has(h3:text-is("${title}")) li a`);
    expect(await items("Fixture path one")).toEqual(["/writing/fixture-post-02/", "/writing/text-only/", "/writing/every-part/"]);
    expect(await items("Fixture path two")).toEqual(["/writing/fixture-post-03/", "/projects/minimal/", "/writing/long-title/"]);
    expect(await items("Fixture path two, continued")).toEqual(["/writing/fixture-post-04/", "/writing/fixture-post-05/"]);
    expect(await items("Fixture path four")).toEqual(["/writing/fixture-post-06/"]);
  });

  test("HS4 a path whose every item is left out takes no slot and no heading", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-start-here] [data-reading-path]")).toHaveCount(4);
    await expect(page.locator("[data-start-here] h3", { hasText: "Fixture path empty" })).toHaveCount(0);
  });
});

test.describe("SC1 SC2 SC4 caching and drafts on the new content", () => {
  const lifetime = (headers: Record<string, string>) => {
    const cdn = headers["cloudflare-cdn-cache-control"] ?? "";
    expect(cdn, "cloudflare-cdn-cache-control").toContain("max-age=300");
    expect(cdn, "cloudflare-cdn-cache-control").toContain("stale-while-revalidate=60");
    expect(headers["set-cookie"], "set-cookie").toBeUndefined();
  };
  const tagsOf = (headers: Record<string, string>) => (headers["cache-tag"] ?? "").split(",").map((tag) => tag.trim()).filter(Boolean);

  test("SC1 SC2 the home page is tagged with now and reading_paths beside posts, projects and pages, cacheable for 300 s with 60 s stale and no cookie", async ({ request }) => {
    const response = await request.get("/");
    expect(response.status()).toBe(200);
    const tags = tagsOf(response.headers());
    for (const tag of READ_TAGS) expect(tags, "cache-tag").toContain(tag);
    expect(tags).not.toContain("career_steps");
    lifetime(response.headers());
  });

  test("SC1 SC2 About is tagged with career_steps beside posts and pages, cacheable for 300 s with 60 s stale and no cookie", async ({ request }) => {
    const response = await request.get("/about/");
    expect(response.status()).toBe(200);
    const tags = tagsOf(response.headers());
    for (const tag of ["career_steps", "posts", "pages"]) expect(tags, "cache-tag").toContain(tag);
    expect(tags).not.toContain("now");
    expect(tags).not.toContain("reading_paths");
    lifetime(response.headers());
  });

  test("SC4 no draft Now entry, path, path item, career step or related post appears on the home page or About", async ({ request }) => {
    const home = await (await request.get("/")).text();
    const about = await (await request.get("/about/")).text();
    for (const text of ["Draft fixture work that is never shown.", "Fixture path draft", "A draft post", "fixture-draft"]) expect(home, text).not.toContain(text);
    for (const text of ["Draft Role", "A draft post", "fixture-draft"]) expect(about, text).not.toContain(text);
    expect(home).not.toContain("/projects/draft/");
  });
});
