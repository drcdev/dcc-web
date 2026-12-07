// The Projects page's theme filter island in a real browser, on the seeded fixture server (port 4321, project
// `sections`; slice 10, task T077; contracts/filter-island.md, FR-008, PI2 "works as today's island"). These cases
// lost their only test when the file-based projects-fixtures spec was deleted; the island code did not change and
// still ships, so each assertion is the one the old spec made. Visitor requests send no cookies (research R2).
// The seeded site holds six published projects; exactly one (`minimal`) carries the `tooling` theme and `macos`
// is in use by one other, so the counts below are fixed. Fixture slugs and titles are literals on purpose
// (test-owned seed content, docs/testing.md "Real content in tests").
import { expect, test, type Page } from "@playwright/test";

const INDEX = "/projects/";
const ALL = 6;
const TOOLING = 1;
const rows = (page: Page) => page.locator("[data-project]:not([hidden])");
const status = (page: Page) => page.locator("[data-filter-status]");
const toolingStatus = `Showing ${TOOLING} project about Tooling.`;

test("the status is a polite live region that announces the count after a press and after clearing", async ({ page }) => {
  await page.goto(INDEX);
  await expect(page.locator("project-filter[data-ready]")).toHaveCount(1);
  await expect(status(page)).toHaveAttribute("aria-live", "polite");
  await expect(status(page)).toHaveAttribute("role", "status");
  await expect(status(page)).toHaveText(`Showing all ${ALL} projects.`);
  await page.locator('button[data-theme="tooling"]').click();
  await expect(rows(page)).toHaveCount(TOOLING);
  await expect(status(page)).toHaveText(toolingStatus);
  await expect(page).toHaveURL(/\/projects\/\?theme=tooling$/);
  await expect(page.locator('button[data-theme="tooling"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator("[data-filter-all]").click();
  await expect(rows(page)).toHaveCount(ALL);
  await expect(page).toHaveURL(/\/projects\/$/);
  await expect(status(page)).toHaveText(`Showing all ${ALL} projects.`);
});

test("focus stays on the pressed button", async ({ page }) => {
  await page.goto(INDEX);
  await expect(page.locator("project-filter[data-ready]")).toHaveCount(1);
  const button = page.locator('button[data-theme="macos"]');
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('button[data-theme="macos"]')).toHaveAttribute("aria-pressed", "true");
  await expect(button).toBeFocused();
});

test("reloading or sharing ?theme= applies the filter", async ({ page }) => {
  await page.goto(`${INDEX}?theme=tooling`);
  await expect(rows(page)).toHaveCount(TOOLING);
  await expect(page.locator('button[data-theme="tooling"]')).toHaveAttribute("aria-pressed", "true");
  await expect(status(page)).toHaveText(toolingStatus);
  await page.reload();
  await expect(rows(page)).toHaveCount(TOOLING);
});

test("an unknown theme lists nothing, says so and keeps the address until cleared", async ({ page }) => {
  await page.goto(`${INDEX}?theme=nonsense`);
  await expect(rows(page)).toHaveCount(0);
  await expect(page.locator("[data-filter-empty]")).toBeVisible();
  await expect(status(page)).toHaveText("No projects match this theme.");
  await expect(page).toHaveURL(/\?theme=nonsense$/);
  await page.getByRole("button", { name: "Show all projects" }).click();
  await expect(rows(page)).toHaveCount(ALL);
  await expect(page).toHaveURL(/\/projects\/$/);
  await expect(page.locator("[data-filter-empty]")).toBeHidden();
  await expect(page.locator("[data-filter-all]")).toBeFocused();
});

test("an unknown ?theme= with markup renders nothing from it and is not repeated", async ({ page }) => {
  await page.goto(`${INDEX}?theme=${encodeURIComponent("<img src=x onerror=window.__x=1>")}`);
  await expect(page.locator("[data-filter-empty]")).toBeVisible();
  await expect(page.locator("main img[src='x']")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __x?: number }).__x)).toBeUndefined();
  await expect(status(page)).not.toContainText("img");
  await expect(page.locator("main")).not.toContainText("onerror");
});

test("changing the filter twice then pressing Back leaves the index (no history entries)", async ({ page }) => {
  await page.goto("/");
  await page.goto(INDEX);
  await expect(page.locator("project-filter[data-ready]")).toHaveCount(1);
  await page.locator('button[data-theme="tooling"]').click();
  await page.locator('button[data-theme="macos"]').click();
  await expect(page).toHaveURL(/\?theme=macos$/);
  await page.goBack();
  await expect(page).not.toHaveURL(/projects/);
});

test("going back from a story restores the index with its ?theme=", async ({ page }) => {
  await page.goto(`${INDEX}?theme=tooling`);
  await expect(rows(page)).toHaveCount(TOOLING);
  await rows(page).first().locator("[data-project-title] a").click();
  await expect(page).toHaveURL(/\/projects\/[a-z-]+\/$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/projects\/\?theme=tooling$/);
  await expect(rows(page)).toHaveCount(TOOLING);
  await expect(page.locator('button[data-theme="tooling"]')).toHaveAttribute("aria-pressed", "true");
});

test("the header Projects link always opens the unfiltered index", async ({ page }) => {
  await page.goto(`${INDEX}?theme=tooling`);
  await expect(rows(page)).toHaveCount(TOOLING);
  await page.locator('#primary-nav-list a[href="/projects/"]').click();
  await expect(page).toHaveURL(/\/projects\/$/);
  await expect(rows(page)).toHaveCount(ALL);
  await expect(page.locator("[data-filter-all]")).toHaveAttribute("aria-pressed", "true");
});

test("filter buttons and row title links are at least 24 by 24 CSS px", async ({ page }) => {
  await page.goto(INDEX);
  await expect(page.locator("project-filter[data-ready]")).toHaveCount(1);
  const buttons = await page.locator("project-filter button:visible").all();
  expect(buttons.length).toBeGreaterThan(1);
  for (const button of buttons) {
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(24);
    expect(box.height).toBeGreaterThanOrEqual(24);
  }
  const links = await page.locator("[data-project] [data-project-title] a:visible").all();
  expect(links.length).toBe(ALL);
  for (const link of links) {
    const box = (await link.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(24);
    expect(box.height).toBeGreaterThanOrEqual(24);
  }
});

test("the buttons wrap and the page does not scroll sideways at 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(INDEX);
  await expect(page.locator("project-filter[data-ready]")).toHaveCount(1);
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  const tops = new Set<number>();
  for (const button of await page.locator("project-filter button:visible").all()) tops.add(Math.round((await button.boundingBox())!.y));
  expect(tops.size).toBeGreaterThan(1);
});
