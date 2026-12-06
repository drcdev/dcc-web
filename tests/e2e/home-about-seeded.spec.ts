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
    await expect(page.locator("[data-start-here] [data-reading-path]")).toHaveCount(2);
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
    await expect(page.locator("[data-start-here] [data-reading-path]")).toHaveCount(2);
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
