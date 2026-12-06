// The projects pages without script, on the seeded fixture server (port 4322, project `sections`; slice 10,
// task T020; US5; contracts/project-rendering.md PS8, PB). The story needs no script of its own, and the index
// lists every project with the filter controls, status and empty message all hidden, never dead. Written first
// (Constitution I): until Phase 4 the pages are drawn from the old project files, so the new body shape is not
// there. Only a browser shows these, which is why they are not seeded request tests.
import { expect, test } from "@playwright/test";

const STORY = "/projects/every-part/";
const TITLE = "Every part";
const INDEX = "/projects/";
const PUBLISHED = 6;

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
    await expect(rows).toHaveCount(PUBLISHED);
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
    await expect(page.locator("[data-project]")).toHaveCount(PUBLISHED);
    await expect(page.locator("project-filter[data-ready]")).toHaveCount(0);
    await expect(page.locator("[data-filter-controls] button:visible")).toHaveCount(0);
    await expect(page.locator("[data-filter-status]")).toBeHidden();
    await expect(page.locator("[data-filter-empty]")).toBeHidden();
  });
});
