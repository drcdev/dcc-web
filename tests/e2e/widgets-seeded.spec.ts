// The widget areas on the seeded fixture server (spec 067; port 4321, project `e2e`). Expected values are the
// literals in FIXTURE_WIDGETS, never read from the seed. Layer: e2e, seeded, because only the running site shows a
// seeded widget read and the cache tag on its response.
import { test, expect } from "@playwright/test";
import { FIXTURE_WIDGETS } from "../helpers/fixture-settings.ts";

const tagsOf = (headers: Record<string, string>) => (headers["cache-tag"] ?? "").split(",").map((tag) => tag.trim()).filter(Boolean);

test.describe("the footer note (FR-003, FR-004, FR-007)", () => {
  test("a shell page draws the note in the footer, with its bold part, and tags the area", async ({ page }) => {
    const response = await page.goto("/about/");
    expect(response?.status()).toBe(200);
    const note = page.locator("footer [data-footer-note]");
    await expect(note).toHaveCount(1);
    await expect(note).toHaveText(FIXTURE_WIDGETS.footerNote.text);
    await expect(note.locator("strong")).toHaveText(FIXTURE_WIDGETS.footerNote.emphasis);
    expect(tagsOf(response!.headers())).toContain("emdash:widget-area:footer-note");
  });

  test("the 404 page draws the note too", async ({ page }) => {
    const response = await page.goto("/no-such-page/");
    expect(response?.status()).toBe(404);
    await expect(page.locator("footer [data-footer-note]")).toHaveText(FIXTURE_WIDGETS.footerNote.text);
  });
});

test.describe("the views note (FR-005, FR-007)", () => {
  test("a post draws the widget text in the note, not the left-out heading, and tags the area", async ({ page }) => {
    const response = await page.goto("/writing/every-part/");
    expect(response?.status()).toBe(200);
    const note = page.locator("[data-author-card] div[data-views-note]");
    await expect(note).toHaveCount(1);
    await expect(note).toHaveText(FIXTURE_WIDGETS.viewsNote.text);
    await expect(page.locator("[data-post-footer]")).not.toContainText(FIXTURE_WIDGETS.viewsNote.leftOutHeading);
    expect(tagsOf(response!.headers())).toContain("emdash:widget-area:views-note");
  });
});

test.describe("the Recent writing intro (FR-006, FR-007, FR-009)", () => {
  test("the home page draws the widget text with bold and the safe link, leaves out the unsafe link and list item, and tags the area", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    const intro = page.locator("[data-recent-writing] [data-recent-writing-intro]");
    await expect(intro).toHaveCount(1);
    await expect(intro).toHaveText(FIXTURE_WIDGETS.recentWritingIntro.text);
    await expect(intro.locator("strong")).toHaveText(FIXTURE_WIDGETS.recentWritingIntro.bold);
    await expect(intro.getByRole("link", { name: FIXTURE_WIDGETS.recentWritingIntro.link })).toHaveAttribute("href", "/writing/drift/");
    await expect(intro.locator("a")).toHaveCount(1);
    await expect(intro).toContainText(FIXTURE_WIDGETS.recentWritingIntro.unsafe);
    await expect(intro).not.toContainText(FIXTURE_WIDGETS.recentWritingIntro.leftOut);
    expect(tagsOf(response!.headers())).toContain("emdash:widget-area:recent-writing-intro");
  });

  test("About is not tagged with the intro area", async ({ page }) => {
    const response = await page.goto("/about/");
    expect(tagsOf(response!.headers())).not.toContain("emdash:widget-area:recent-writing-intro");
  });
});
