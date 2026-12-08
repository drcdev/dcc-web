// The projects pages in forced-colours mode, on the seeded fixture server (port 4321, project `sections`;
// slice 10, task T020; US5; FR-024; contracts/project-rendering.md PB3). Author colours are replaced by the
// system palette, so what must survive is structure: borders, the chosen option (bold, which forced colours
// leave alone, and no longer a word or a row edge: PB3 and FR-011), the status, the progress bar and focus.
// Only a browser shows this.
import { expect, test, type Page } from "@playwright/test";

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
