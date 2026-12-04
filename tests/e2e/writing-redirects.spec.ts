// Redirects from the old series topic addresses (spec 013 FR-008a). Moved out of blog.spec.ts (slice 8, T087,
// FR-028): they hold no post, so they stay on the 4321 server, where the rules in public/_redirects answer
// before any page, and the page past the last page is the site's not-found page.
import { test, expect } from "@playwright/test";

const cases: Array<[string, string]> = [
  ["/writing/topics/drift", "/writing/drift/"],
  ["/writing/topics/drift/", "/writing/drift/"],
  ["/writing/topics/drift/2/", "/writing/drift/2/"],
  ["/writing/topics/convergence/", "/writing/convergence/"],
];

for (const [from, to] of cases) {
  test(`${from} answers 301 to ${to}`, async ({ request }) => {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status()).toBe(301);
    expect(new URL(response.headers().location!, "http://127.0.0.1:4321").pathname).toBe(to);
  });
}

test("following the redirect for a page past the last ends on the not-found page with status 404", async ({ request }) => {
  const response = await request.get("/writing/topics/drift/99/");
  expect(response.status()).toBe(404);
  expect(new URL(response.url()).pathname).toBe("/writing/drift/99/");
});
