// Drafts, signed preview links, cache headers and the question source, on the seeded fixture server (port
// 4321, project `e2e`; slice 8, tasks T035 and T037; contracts/public-routes.md R7, C2 to C5, C8, C9,
// V1 to V3, V5; spec FR-002, FR-002a, FR-014, FR-015, FR-017, SC-007). Written first and failing
// (FR-024a step 1): the routes do not read EmDash yet. Fixed values and fixture slugs are literals on
// purpose (test-owned seed content, docs/testing.md "Real content in tests").
//
// Local servers do not run Workers Cache ("Local Vitest tests do not exercise Workers Caching", research
// R2), so these cases check the headers that drive caching, never a cache hit. That a preview request cannot
// fill or read a visitor's copy is Don's production check (tasks T122).
//
// Assumption for Phase 9 (T063), which writes the page these cases call: the fixture-only server page
// `/preview-link/` (tests/fixtures/server/preview-link.ts) answers
//   GET /preview-link/?slug=<seeded slug>[&expiresIn=<seconds, may be negative>]
// with JSON `{ "path": "/writing/<slug>/?_preview=<token>" }`, signed with the fixture's fixed
// EMDASH_PREVIEW_SECRET (scripts/build-fixture-site.ts) through EmDash's generatePreviewToken, because a
// seeded draft's id is made at seed time and only the server can name it. A negative `expiresIn` mints an
// already-expired token.
import { test, expect, type APIRequestContext } from "@playwright/test";
import { headerRules } from "../helpers/headers";
import { CACHE_LIFETIME } from "../../src/config/cache.ts";

const contract = headerRules().get("/*")!;
const ORIGIN = "https://www.doncoleman.ca";
const DRAFT = "/writing/fixture-draft/";
const DRAFT_TITLE = "A draft post";
const DRAFT_NOTICE = "This post is a draft and is not on the live site.";

async function signedPath(request: APIRequestContext, slug: string, expiresIn?: number): Promise<string> {
  const query = new URLSearchParams({ slug, ...(expiresIn === undefined ? {} : { expiresIn: String(expiresIn) }) });
  const response = await request.get(`/preview-link/?${query}`);
  expect(response.status(), "the fixture-only preview-link page answers").toBe(200);
  const { path } = (await response.json()) as { path: string };
  expect(path).toContain("_preview=");
  return path;
}

/**
 * The same link with its signature changed. The token is `<payload>.<signature>`, both base64url, and the
 * swap is made on the signature's first character, whose six bits are all data. The last character of a
 * 32-byte signature carries two unused bits, so swapping "A" for "B" there decodes to the same bytes and
 * the token stays valid: about one token in sixteen ends in "A", which made this case fail now and then.
 */
function altered(path: string): string {
  const url = new URL(path, "http://localhost:4321");
  const token = url.searchParams.get("_preview")!;
  const start = token.lastIndexOf(".") + 1;
  expect(start, "the token has a payload and a signature").toBeGreaterThan(0);
  const first = token[start] === "A" ? "B" : "A";
  url.searchParams.set("_preview", token.slice(0, start) + first + token.slice(start + 1));
  return `${url.pathname}${url.search}`;
}

// R1 to R10 for a visitor: one address each (a post, the landing page, an all-posts page, a series page, a
// topic page, the feed, a question source, the home page, About and the writing sitemap).
const PUBLIC_ROUTES = [
  { id: "R1", address: "/writing/text-only/", entryTag: true },
  { id: "R2", address: "/writing/" },
  { id: "R3", address: "/writing/all/" },
  { id: "R4", address: "/writing/drift/" },
  { id: "R5", address: "/writing/topics/fixture-cards/" },
  { id: "R6", address: "/writing/rss.xml" },
  { id: "R7", address: "/writing/text-only/question-source.json", entryTag: true },
  { id: "R8", address: "/" },
  { id: "R9", address: "/about/" },
  // FR-016 (slice 9) changes R10: the writing sitemap is now the one /sitemap.xml.
  { id: "R10", address: "/sitemap.xml" },
];

test.describe("drafts for a visitor (V1, V3)", () => {
  test("V1 a draft address answers 404 with the same page as an unknown address, a past-last page and an unknown topic", async ({
    request,
  }) => {
    const draft = await request.get(DRAFT);
    const unknown = await request.get("/writing/no-such-post/");
    expect(draft.status()).toBe(404);
    expect(unknown.status()).toBe(404);
    const reference = await unknown.text();
    expect(await draft.text()).toBe(reference);
  });

  test("V3 an expired or altered _preview token answers 404 for the draft, the same page as an unknown slug", async ({ request }) => {
    const unknown = await request.get("/writing/no-such-post/");
    const reference = await unknown.text();
    const valid = await signedPath(request, "fixture-draft");
    const expired = await signedPath(request, "fixture-draft", -60);
    for (const [name, address] of [
      ["expired", expired],
      ["altered", altered(valid)],
      ["unsigned", `${DRAFT}?_preview=not-a-token`],
    ] as const) {
      const response = await request.get(address);
      expect(response.status(), name).toBe(404);
      expect(await response.text(), name).toBe(reference);
    }
  });

  test("SC-007 the draft is in no listing, feed, sitemap, related list, home, About or question source", async ({ request }) => {
    const addresses = [
      "/writing/",
      "/writing/all/",
      "/writing/all/2/",
      "/writing/topics/agentic-ai/",
      "/writing/topics/agentic-ai/2/",
      "/writing/rss.xml",
      "/sitemap.xml",
      "/writing/fixture-post-02/",
      "/writing/fixture-post-05/",
      "/",
      "/about/",
    ];
    for (const address of addresses) {
      const response = await request.get(address);
      expect(response.status(), address).toBe(200);
      const text = await response.text();
      expect(text, address).not.toContain("fixture-draft");
      expect(text, address).not.toContain(DRAFT_TITLE);
    }
    // The question source of a draft is the same 404 as an unknown address.
    expect((await request.get(`${DRAFT}question-source.json`)).status()).toBe(404);
  });
});

test.describe("a signed preview link (V2, V5, C5)", () => {
  test("V2 FR-015 a valid link draws the draft with the post template, a draft notice and noindex, and no questions panel", async ({
    page,
    request,
  }) => {
    const link = await signedPath(request, "fixture-draft");
    const requests: string[] = [];
    page.on("request", (req) => requests.push(req.url()));
    const response = await page.goto(link);
    expect(response?.status()).toBe(200);
    await expect(page.locator("[data-title-card] h1")).toHaveText(DRAFT_TITLE);
    await expect(page.locator("[data-title-card]")).toContainText(DRAFT_NOTICE);
    await expect(page.locator("[data-post-body]")).toContainText("This draft exists to check that unpublished posts stay hidden.");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator("[data-questions]")).toHaveCount(0);
    // V5: no questions script and no request to the questions service.
    const html = await page.content();
    expect(html).not.toContain("data-questions");
    expect(html).not.toContain("/api/questions");
    await page.waitForLoadState("networkidle");
    expect(requests.filter((url) => url.includes("/api/questions"))).toEqual([]);
    // The canonical link is the public address, never the signed link.
    expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toBe(`${ORIGIN}${DRAFT}`);
  });

  test("C5 FR-002a a preview response is private, no-store and no-transform, and carries the header contract", async ({ request }) => {
    const response = await request.get(await signedPath(request, "fixture-draft"));
    expect(response.status()).toBe(200);
    const control = response.headers()["cache-control"] ?? "";
    for (const directive of ["private", "no-store", "no-transform"]) expect(control, "cache-control").toContain(directive);
    expect(control).not.toMatch(/(^|,\s*)public|s-maxage/);
    const cdn = response.headers()["cloudflare-cdn-cache-control"];
    if (cdn !== undefined) expect(cdn).toContain("no-store");
    for (const [name, value] of contract) {
      if (name === "content-security-policy") continue;
      expect(response.headers()[name], name).toBe(value);
    }
    const policies = (response.headers()["content-security-policy"] ?? "").split(",");
    for (const policy of policies) expect(policy).not.toContain("'unsafe-inline'");
  });

  test("C5 a request carrying _preview, valid or not, gets no-store and no shared-cache directive that allows storing", async ({ request }) => {
    const valid = await signedPath(request, "fixture-draft");
    for (const address of [valid, `${DRAFT}?_preview=junk`, "/writing/text-only/?_preview=junk", "/writing/?_preview=junk"]) {
      const response = await request.get(address);
      const control = response.headers()["cache-control"] ?? "";
      expect(control, address).toContain("private");
      expect(control, address).toContain("no-store");
      expect(control, address).not.toMatch(/s-maxage|(^|,\s*)public/);
      const cdn = response.headers()["cloudflare-cdn-cache-control"];
      if (cdn !== undefined) expect(cdn, address).not.toMatch(/max-age=[1-9]/);
    }
  });
});

test.describe("cache headers for a visitor (C2 to C4, C8, C9)", () => {
  for (const route of PUBLIC_ROUTES) {
    test(`${route.id} C2 C4 C9 ${route.address} is cacheable for five minutes, tagged posts, with no cookie and no Vary on a request header`, async ({
      request,
    }) => {
      const response = await request.get(route.address);
      expect(response.status()).toBe(200);
      const headers = response.headers();
      const cdn = headers["cloudflare-cdn-cache-control"] ?? "";
      expect(cdn, "cloudflare-cdn-cache-control").toContain(`max-age=${CACHE_LIFETIME.maxAge}`);
      expect(cdn, "cloudflare-cdn-cache-control").toContain(`stale-while-revalidate=${CACHE_LIFETIME.swr}`);
      const tags = (headers["cache-tag"] ?? "").split(",").map((tag) => tag.trim()).filter(Boolean);
      expect(tags, "cache-tag").toContain("posts");
      // C3: a post and its question source also carry the entry's id tag.
      if (route.entryTag) expect(tags.length, "the entry id tag").toBeGreaterThanOrEqual(2);
      expect(headers["set-cookie"], "set-cookie").toBeUndefined();
      const vary = (headers["vary"] ?? "").split(",").map((name) => name.trim().toLowerCase()).filter(Boolean);
      expect(vary.filter((name) => name !== "accept-encoding"), "vary").toEqual([]);
    });
  }

  test("C8 FR-002a a draft, an unknown slug, a past-last page and an unknown topic answer 404 with Cloudflare-CDN-Cache-Control: no-store", async ({
    request,
  }) => {
    for (const address of [DRAFT, "/writing/no-such-post/", "/writing/all/3/", "/writing/topics/no-such-topic/", "/writing/drift/2/"]) {
      const response = await request.get(address);
      expect(response.status(), address).toBe(404);
      expect(response.headers()["cloudflare-cdn-cache-control"], address).toContain("no-store");
      expect(response.headers()["set-cookie"], address).toBeUndefined();
    }
  });
});

// FR-002a, FR-024e. The 500 answer of a failed read goes through the same helper as the 404 (src/lib/cms/failure.ts),
// but the seeded server's database cannot be made to fail, so no request here gets that answer. What this
// checks is the error page itself, the page that answer is made from, as a visitor can open it at /500/: it
// asks for no shared-cache lifetime and carries no cache tag. It does not observe the headers of a real 500
// answer; those are covered in tests/component/ServerError.test.ts on the helper alone.
test("C8 the error page asks for no shared-cache lifetime and carries no cache tag", async ({ request }) => {
  const response = await request.get("/500/");
  const headers = response.headers();
  expect(`${headers["cloudflare-cdn-cache-control"] ?? ""} ${headers["cdn-cache-control"] ?? ""} ${headers["cache-control"] ?? ""}`).not.toMatch(
    /max-age=[1-9]|s-maxage|stale-while-revalidate/,
  );
  expect(headers["cache-tag"], "cache-tag").toBeUndefined();
});

test.describe("the question source (R7, Q1 to Q3)", () => {
  test("R7 Q2 Q3 a published post's source holds its text and the hash its page renders", async ({ page, request }) => {
    const response = await request.get("/writing/text-only/question-source.json");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("json");
    const source = (await response.json()) as { slug: string; title: string; summary: string; text: string; hash: string };
    expect(source.slug).toBe("text-only");
    expect(source.title).toBe("A post with no feature image");
    expect(source.text).toContain("This post exists only to check how the blog looks without a feature image.");
    expect(source.text).toContain("A short paragraph, so the reading time rounds up to one minute.");
    expect(source.hash).toMatch(/^[0-9a-f]{64}$/);
    await page.goto("/writing/text-only/");
    expect(await page.locator("[data-questions]").getAttribute("data-hash")).toBe(source.hash);
  });

  test("R7 Q1 a draft and an unknown address answer 404 with the same body", async ({ request }) => {
    const draft = await request.get(`${DRAFT}question-source.json`);
    const unknown = await request.get("/writing/no-such-post/question-source.json");
    expect(draft.status()).toBe(404);
    expect(unknown.status()).toBe(404);
    expect(await draft.text()).toBe(await unknown.text());
  });

  test("R7 Q1 a _preview parameter is ignored: the draft's source stays 404 and a published one is unchanged", async ({ request }) => {
    const link = await signedPath(request, "fixture-draft");
    const token = new URL(link, "http://localhost:4321").searchParams.get("_preview")!;
    const draft = await request.get(`${DRAFT}question-source.json?_preview=${token}`);
    expect(draft.status()).toBe(404);
    const plain = await request.get("/writing/text-only/question-source.json");
    const withPreview = await request.get(`/writing/text-only/question-source.json?_preview=${token}`);
    expect(withPreview.status()).toBe(200);
    expect(await withPreview.text()).toBe(await plain.text());
  });
});
