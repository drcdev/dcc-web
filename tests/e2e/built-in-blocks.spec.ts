// EmDash's built-in blocks as a reader sees them (slice 6, #219; roadmap "Built-in blocks are tested
// as a reader sees them"): the fixture-only page /built-in-blocks/ (tests/fixtures/server/built-in-blocks.astro)
// draws the seeded `built-in-blocks` post with EmDash's <PortableText>, so a code block with a file name,
// a table (through BlockTable) and a captioned image reach the browser on the fixture Worker (port 4322,
// the `sections` project) with its seeded D1. Layer: e2e, because only the running Worker with the seeded
// database shows EmDash's renderers on the wire; the table renderer alone is in
// tests/component/portable-text/BlockTable.test.ts. Accessibility and pixels are second layers in
// a11y.spec.ts and visual.spec.ts (the template rule, Principle X).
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
