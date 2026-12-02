// No public address reads from the content database (contracts/configuration.md N2, FR-015).
// EmDash adds a `Server-Timing` header with its query counts to a response that runs its pipeline,
// so a public response without one shows no CMS code ran for it. The sitemap and OAuth routes
// EmDash would add are not injected, so those addresses answer the site's static 404 page.
import { test, expect } from "@playwright/test";
import { sitemapPaths } from "../helpers/content.ts";

const STATIC_ADDRESSES = ["/robots.txt", "/sitemap-index.xml"];
const ABSENT_ADDRESSES = ["/sitemap.xml", "/sitemap-posts.xml", "/.well-known/oauth-protected-resource"];

test.describe("public addresses carry no CMS timing", () => {
  for (const path of [...sitemapPaths({ production: false }), ...STATIC_ADDRESSES, ...ABSENT_ADDRESSES, "/no-such-page/"]) {
    test(`${path} has no Server-Timing header`, async ({ request }) => {
      const response = await request.get(path);
      expect(response.headers()["server-timing"]).toBeUndefined();
    });
  }
});

test.describe("addresses EmDash would add answer the static 404 page", () => {
  for (const path of ABSENT_ADDRESSES) {
    test(`${path} is the site's not-found page`, async ({ request }) => {
      const response = await request.get(path);
      expect(response.status()).toBe(404);
      expect(await response.text()).toContain("Page not found");
    });
  }
});
