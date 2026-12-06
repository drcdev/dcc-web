// Reflow of the project stories at 320 CSS px, on the seeded fixture server (port 4322, project `sections`;
// slice 10, task T020; FR-012; WCAG 1.4.10). No sideways scroll on `every-part` (two tables, a photo and a
// diagram) and on `retired-named`, whose retired note carries a name over 60 characters; a table's own region
// may scroll, and with the keyboard. Only a browser shows this. Written first (Constitution I): until Phase 4 the
// stories are drawn from the old project files, which have no `retired-named`.
import { expect, test, type Page } from "@playwright/test";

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
  await expect(note).toContainText("A much longer name for the project that took over");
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
