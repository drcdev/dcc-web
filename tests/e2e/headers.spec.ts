// What `wrangler dev` serves from the production build matches public/_headers, and the page
// CSP holds on a page drawn on request (the fixture site, port 4321, project `e2e`; slice 9, T057) (contracts/http-responses.md; research R8; FR-010d,
// FR-024, FR-024a, FR-024c). Expected values are read from `HEADER_RULES` in src/lib/header-contract.ts (a unit test holds it equal to public/_headers), so this spec
// restates none; the unit tests hold the rules themselves.
import { test, expect } from "@playwright/test";
import { cspViolations, recordCspViolations } from "./csp-violations.ts";
import { headerRules } from "../helpers/headers";

const rules = headerRules();
const allPaths = rules.get("/*")!;
const astroCache = rules.get("/_astro/*")!.get("cache-control")!;

test("a page is served with the /* rule and a page CSP that holds", async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /Content Security Policy/i.test(message.text())) {
      consoleErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await recordCspViolations(page);

  // Every page is drawn on request since slice 9 (FR-024): it carries its hash-built policy in a response header
  // beside the contract's, where a prerendered page carried it in a meta tag. pages-seeded.spec.ts (T4) and
  // posts-preview-seeded.spec.ts check the same contract on more addresses.
  const response = (await page.goto("/contact/"))!;
  expect(response.status()).toBe(200);
  const headers = response.headers();
  for (const [name, value] of allPaths) {
    if (name === "content-security-policy") continue;
    expect(headers[name], name).toBe(value);
  }
  // The noindex header is a host rule for the workers.dev preview host; this
  // host (wrangler dev on localhost) is not it (FR-010d).
  expect(headers["x-robots-tag"]).toBeUndefined();
  expect(headers["set-cookie"]).toBeUndefined();
  // The HTML is not fingerprinted, so an over-broad cache rule would cache pages for a year.
  expect(headers["cache-control"] ?? "").not.toContain("immutable");

  const policies = (headers["content-security-policy"] ?? "").split(/[,\n]/).map((part) => part.trim());
  expect(policies).toContain(allPaths.get("content-security-policy"));
  for (const policy of policies) expect(policy).not.toContain("unsafe-inline");
  const scriptSrc = policies
    .find((policy) => /script-src[^;]*'sha(256|384|512)-/.test(policy))!
    .split(";")
    .map((d) => d.trim().split(/\s+/))
    .find(([name]) => name === "script-src")!;

  // The pre-paint theme script (FR-013) is the one inline classic script in the head, and its hash is in the policy.
  const inline = await page.evaluate(() =>
    [...document.head.querySelectorAll("script:not([src]):not([type=module])")].map((el) => el.textContent ?? ""),
  );
  expect(inline).toHaveLength(1);
  const digest = await page.evaluate(async (text) => {
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
    return btoa(String.fromCharCode(...bytes));
  }, inline[0]!);
  expect(scriptSrc).toContain(`'sha256-${digest}'`);

  // Let the page's own scripts run, then check nothing was refused.
  await page.waitForLoadState("load");
  await page.locator("button[data-theme-toggle]").click();
  expect(await cspViolations(page)).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

// Only the served response shows that wrangler's `_headers` matching reaches a nested path under
// /_astro/ and replaces Cloudflare's default Cache-Control.
test("a served /_astro/ font file carries the /_astro/* cache rule and the /* headers", async ({ page, request }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="preload"][as="font"]').first().getAttribute("href");
  expect(href).toMatch(/^\/_astro\/fonts\/[^/]+\.woff2$/);
  const response = await request.get(href!);
  expect(response.status()).toBe(200);
  const headers = response.headers();
  expect(headers["cache-control"]).toBe(astroCache);
  for (const [name, value] of allPaths) expect(headers[name], name).toBe(value);
  expect(headers["set-cookie"]).toBeUndefined();
});
