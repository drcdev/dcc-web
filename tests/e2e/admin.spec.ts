// The CMS admin as the built Worker serves it with no Access token (contracts/configuration.md
// L1 to L3, FR-009). Locally there is no Access in front, so this shows what EmDash itself does
// when a request carries no `Cf-Access-Jwt-Assertion`: it gives no admin page and no data. Only the
// running Worker shows the real route table and the real response headers.
import { test, expect } from "@playwright/test";

// What EmDash 1.7.0 does with an empty content database and no Access token. Its data routes answer
// 401. The admin page itself is sent to the first-time setup page, because EmDash's setup check runs
// before its sign-in check, and that page is served to anyone: EmDash does not authenticate
// first-time setup. That is why Cloudflare Access must be in front of `/_emdash/*` before a content
// database is first served (constitution Principle VIII; spec FR-012). Locally there is no Access.
const DATA_ADDRESSES = ["/_emdash/api/manifest", "/_emdash/api/content/posts"] as const;

test.describe("the admin with no Access token (L1)", () => {
  for (const path of DATA_ADDRESSES) {
    test(`${path} gives no data`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status()).toBeGreaterThanOrEqual(400);
      expect(response.status()).toBeLessThan(500);
      expect(await response.text()).not.toMatch(/"collections"|"items"/);
    });
  }

  test("/_emdash/admin gives no admin page: it is refused or sent to first-time setup", async ({ request }) => {
    const response = await request.get("/_emdash/admin", { maxRedirects: 0 });
    if (response.status() >= 400) {
      expect(response.status()).toBeLessThan(500);
    } else {
      expect(response.status()).toBe(302);
      expect(response.headers()["location"]).toBe("/_emdash/admin/setup");
    }
    expect(await response.text()).not.toMatch(/astro-island|<div id="root"/);
  });
});

test("the MCP endpoint is not there (L2)", async ({ request }) => {
  const response = await request.get("/_emdash/api/mcp", { maxRedirects: 0 });
  expect(response.status()).toBe(404);
});

test.describe("response policies (L3)", () => {
  for (const path of ["/_emdash/api/manifest", "/_emdash/admin/setup"]) {
    test(`${path} carries EmDash's own policy, not the public one`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      const csp = response.headers()["content-security-policy"] ?? "";
      expect(csp, "EmDash sends its admin policy under /_emdash/").toContain("default-src 'self'");
      // The admin's policy allows inline scripts and styles; only /_emdash/ may send that.
      expect(csp).toContain("'unsafe-inline'");
    });
  }

  test("no public response allows 'unsafe-inline'", async ({ request }) => {
    for (const path of ["/", "/about/", "/robots.txt", "/no-such-page/"]) {
      const response = await request.get(path);
      expect(response.headers()["content-security-policy"] ?? "", path).not.toContain("'unsafe-inline'");
    }
  });
});
