// No public address leaks the CMS's own response timing (contracts/configuration.md N2, FR-015). EmDash adds a
// `Server-Timing` header with its query counts to a response that runs its pipeline; the outer middleware removes it
// from a public response (M2), so a public response without one shows nothing of the CMS leaked. This runs on the
// seeded fixture server (port 4322, project `sections`): since slice 9 every page runs on request there (FR-024).
// The addresses are the ones the served `/sitemap.xml` lists, in place of `sitemapPaths` from tests/helpers/content.ts.
//
// Changed rows, named for the spec rows that change them (slice 9, FR-016): `/sitemap.xml` is the site's own sitemap,
// so it moves from the absent list to the checked list and answers 200, and `/sitemap-index.xml` answers a 301 to it.
// EmDash's per-collection sitemap (`/sitemap-posts.xml`) still answers 404; the site's route answers it with a plain
// 404 (contracts/public-routes.md G10), where the old static not-found page also showed "Page not found", so that
// row checks the status and the missing timing only. The OAuth address must still answer the site's not-found page
// (053 FR-015, N2); since T060b the site's middleware answers it so (src/config/injected-routes.ts).
import { test, expect } from "@playwright/test";

const REDIRECTED_ADDRESSES = ["/sitemap-index.xml"];
const ABSENT_ADDRESSES = ["/sitemap-posts.xml", "/.well-known/oauth-protected-resource"];

test.describe("public addresses carry no CMS timing", () => {
  test("every address in /sitemap.xml, robots.txt, the old sitemap address and an unknown address has no Server-Timing header", async ({ request }) => {
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    const addresses = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]!).pathname);
    expect(addresses.length).toBeGreaterThan(20);
    for (const path of [...addresses, "/sitemap.xml", "/robots.txt", ...REDIRECTED_ADDRESSES, ...ABSENT_ADDRESSES, "/no-such-page/"]) {
      const response = await request.get(path);
      expect(response.headers()["server-timing"], path).toBeUndefined();
    }
  });
});

test.describe("addresses EmDash would add are not served", () => {
  test("EmDash's per-collection sitemap answers 404", async ({ request }) => {
    const response = await request.get("/sitemap-posts.xml");
    expect(response.status()).toBe(404);
  });

  test("the OAuth discovery address is the site's not-found page", async ({ request }) => {
    const response = await request.get("/.well-known/oauth-protected-resource");
    expect(response.status()).toBe(404);
    expect(await response.text()).toContain("Page not found");
  });
});

// Slice 9 (053 FR-015, 055 FR-006a, research R6 route table): every route EmDash or Astro adds outside /_emdash/ that
// no spec makes public answers the site's not-found page, with the same status and headers as an unknown address.
// Requests carry no cookies (the request fixture). The list is src/config/injected-routes.ts's `not-found` entries.
test.describe("injected routes no spec makes public answer the not-found page", () => {
  const VARYING = new Set(["date", "content-length", "content-encoding", "transfer-encoding", "connection", "keep-alive", "vary"]);
  const headersOf = (response: { headers(): Record<string, string> }) =>
    Object.fromEntries(Object.entries(response.headers()).filter(([name]) => !VARYING.has(name)));

  for (const path of [
    "/.well-known/oauth-protected-resource",
    "/.well-known/oauth-protected-resource/",
    "/.well-known/oauth-authorization-server/_emdash",
    "/.well-known/oauth-authorization-server/_emdash/",
    "/_server-islands/AnyName",
  ]) {
    test(`${path} answers 404 with the not-found page and an unknown address's headers`, async ({ request }) => {
      const unknown = await request.get("/no-such-page/");
      const response = await request.get(path);
      expect(response.status()).toBe(404);
      const body = await response.text();
      expect(body).toContain("Page not found");
      expect(body).not.toContain("authorization_servers");
      expect(headersOf(response)).toEqual(headersOf(unknown));
    });
  }
});
