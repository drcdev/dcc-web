// The CMS admin as the built Worker serves it with no Access token (contracts/configuration.md
// L1 to L3, FR-009). Locally there is no Access in front, so this shows what EmDash itself does
// when a request carries no `Cf-Access-Jwt-Assertion`: it gives no admin page and no data. Only the
// running Worker shows the real route table and the real response headers.
import { test, expect } from "@playwright/test";

// What EmDash 1.7.0 does on the seeded server with no Access token. Its data routes answer 401. Slice 11 (FR-027, PW3)
// moved this spec from a server with an empty content database to the seeded one, where first-time setup has run, so
// the old "sent to first-time setup" case is dropped: it cannot be reached once the site is set up. The reason it
// mattered stays a setup-check item, not a site behaviour: EmDash does not authenticate first-time setup, so
// Cloudflare Access must be in front of `/_emdash/*` before a content database is first served (constitution
// Principle VIII; spec FR-012). Locally there is no Access.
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

  // Slice 11 (T089; FR-027): on the set-up seeded database the answer is exactly 401 with no Location (observed on the
  // seeded server, 2026-12-06). It is never a redirect to /_emdash/admin/setup or to an admin page.
  test("/_emdash/admin gives no admin page: it is refused with 401 and sends nowhere", async ({ request }) => {
    const response = await request.get("/_emdash/admin", { maxRedirects: 0 });
    expect(response.status()).toBe(401);
    expect(response.headers()["location"]).toBeUndefined();
    expect(await response.text()).not.toMatch(/astro-island|<div id="root"/);
  });
});

test("the MCP endpoint is not there (L2)", async ({ request }) => {
  const response = await request.get("/_emdash/api/mcp", { maxRedirects: 0 });
  expect(response.status()).toBe(404);
});

// Slice 9 (spec 055 research R6, "Addresses under /_emdash/ that no EmDash route serves"): the page catch-all
// `/[...slug]` matches every address no other route serves, those under /_emdash/ included, and EmDash's sign-in
// check goes by the address, so it answered an unserved /_emdash/api/ address 401 before the page could answer. Such an
// address answers the site's not-found page with the public headers, as the static 404 did before this slice, and a
// route EmDash serves is still refused as it was.
test.describe("addresses under /_emdash/ that no EmDash route serves (L2, R6)", () => {
  for (const path of ["/_emdash/api/no-such-route", "/_emdash/no-such-page/"]) {
    test(`${path} answers the site's not-found page with the public headers`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status()).toBe(404);
      expect(await response.text()).toContain("<h1>Page not found</h1>");
      const csp = response.headers()["content-security-policy"] ?? "";
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).not.toContain("'unsafe-inline'");
      expect(response.headers()["x-frame-options"]).toBe("DENY");
      // The same answer an unknown public address gets.
      const unknown = await request.get("/no-such-page/", { maxRedirects: 0 });
      for (const name of ["content-security-policy", "x-frame-options", "cache-control", "cloudflare-cdn-cache-control"]) {
        expect(response.headers()[name], name).toBe(unknown.headers()[name]);
      }
    });
  }

  test("a route EmDash serves under /_emdash/api/ still answers 401 with no Access token", async ({ request }) => {
    const response = await request.get("/_emdash/api/manifest", { maxRedirects: 0 });
    expect(response.status()).toBe(401);
    expect(await response.text()).not.toMatch(/"collections"|Page not found/);
  });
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
