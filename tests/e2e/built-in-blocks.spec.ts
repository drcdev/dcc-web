// EmDash's built-in blocks as a reader sees them (slice 6, #219; "Built-in blocks are tested
// as a reader sees them" in docs/testing.md): the seeded page /built-in-blocks/ (`pages:built-in-blocks` in seed/fixtures.json, drawn by the site's own page route)
// draws its content with EmDash's <PortableText>, so a code block with a file name,
// a table (through BlockTable) and a captioned image reach the browser on the fixture Worker (port 4321,
// the `e2e` project) with its seeded D1. Layer: e2e, because only the running Worker with the seeded
// database shows EmDash's renderers on the wire; the table renderer alone is in
// tests/component/portable-text/BlockTable.test.ts. Accessibility is a second layer in
// the axe scan of the sitemap in a11y.spec.ts, which covers /built-in-blocks/ (the template rule, Principle IX).
import { test, expect } from "@playwright/test";
import { recordCspViolations, cspViolations } from "./csp-violations.ts";

const PATH = "/built-in-blocks/";

test("the code block shows its file name", async ({ page }) => {
  await page.goto(PATH);
  const code = page.locator("article .emdash-code");
  await expect(code).toHaveCount(1);
  await expect(code.getByText("src/example.ts")).toBeVisible();
  await expect(code.locator("pre code")).toContainText("export function greet");
});

test("the table is drawn through BlockTable", async ({ page }) => {
  await page.goto(PATH);
  const region = page.locator("article .table-wrapper");
  await expect(region).toHaveCount(1);
  await expect(region).toHaveAttribute("tabindex", "0");
  await expect(region.getByRole("table")).toBeVisible();
  await expect(region.getByRole("columnheader")).toHaveCount(3);
  await expect(region.getByRole("cell", { name: "Reuse it" })).toBeVisible();
});

test("the image shows with its caption", async ({ page }) => {
  await page.goto(PATH);
  const figure = page.locator("article figure");
  await expect(figure).toHaveCount(1);
  await expect(figure.locator("img")).toHaveAttribute("alt", /.+/);
  await expect(figure.locator("figcaption")).not.toBeEmpty();
  const loaded = await figure.locator("img").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
  expect(loaded).toBe(true);
});

test("the page reports no Content Security Policy violation and allows no inline code", async ({ page }) => {
  await recordCspViolations(page);
  const response = await page.goto(PATH);
  expect(response!.status()).toBe(200);
  const policies = (response!.headers()["content-security-policy"] ?? "").split(",");
  for (const policy of policies) expect(policy).not.toContain("'unsafe-inline'");
  expect(await page.locator("[style]").count()).toBe(0);
  await expect(page.locator("article figure img")).toBeVisible();
  expect(await cspViolations(page)).toEqual([]);
});

// Block styling from site CSS (slice 8, T125; FR-011, contracts/post-rendering.md B1 to B3). Written first
// and failing: the page-local caption rule is gone from the fixture page, so the real rule has to come from
// src/styles/built-in-blocks.css (T042). Layer: e2e, because layout width and computed fonts need a browser.
// `/built-in-blocks/` is the fixture-only page; `/writing/built-in-blocks/` is the same post drawn by the post
// template, which only exists once the routes read EmDash (T044). Each holds a code line wider than 320 px.
const LONG_CODE_PAGES = [PATH, "/writing/built-in-blocks/"];

for (const address of LONG_CODE_PAGES) {
  test(`${address} has no sideways scroll at 320 px outside a table's own region, and long code lines wrap (B3)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    const response = await page.goto(address);
    expect(response!.status()).toBe(200);
    await expect(page.locator(".emdash-code pre")).toHaveCount(1);
    const widths = await page.evaluate(() => ({
      page: [document.documentElement.scrollWidth, document.documentElement.clientWidth],
      code: [...document.querySelectorAll<HTMLElement>(".emdash-code pre")].map((el) => [el.scrollWidth, el.clientWidth]),
      // Everything outside a table region must fit; a table scrolls inside its own labelled region.
      overflowing: [...document.querySelectorAll<HTMLElement>("main *")]
        .filter((el) => !el.closest(".table-wrapper") && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
        .map((el) => el.tagName.toLowerCase() + "." + el.className),
    }));
    expect(widths.page[0]).toBeLessThanOrEqual(widths.page[1]!);
    for (const [scroll, client] of widths.code) expect(scroll).toBeLessThanOrEqual(client! + 1);
    expect(widths.overflowing).toEqual([]);
    expect(await page.locator(".emdash-code pre").evaluate((el) => getComputedStyle(el).whiteSpace)).toBe("pre-wrap");
  });
}

test("the code block shows its file name in the site's mono font, in the site's code colours (B3)", async ({ page }) => {
  await page.goto(PATH);
  const fonts = await page.evaluate(() => ({
    name: getComputedStyle(document.querySelector(".emdash-code-filename")!).fontFamily,
    code: getComputedStyle(document.querySelector(".emdash-code code")!).fontFamily,
  }));
  expect(fonts.name).toContain("JetBrains Mono");
  expect(fonts.code).toContain("JetBrains Mono");
  expect(fonts.name).not.toContain("Fira Code");
  expect(fonts.code).not.toContain("Fira Code");
});

test("a captioned picture is a figure whose figcaption holds the caption, in a colour that reads in the dark theme (B1, B2)", async ({
  page,
}) => {
  await page.goto(PATH);
  const figure = page.locator("article figure");
  await expect(figure).toHaveCount(1);
  await expect(figure.locator("figcaption")).toHaveCount(1);
  await expect(figure.locator("figcaption")).not.toBeEmpty();
  // The default caption colour (#666) is 2.97:1 on the dark page; the site's rule has to replace it.
  const colour = await figure.locator("figcaption").evaluate((el) => getComputedStyle(el).color);
  expect(colour).not.toBe("rgb(102, 102, 102)");
});
