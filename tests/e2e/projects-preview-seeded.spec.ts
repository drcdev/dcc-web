// Draft project stories and signed preview links, on the seeded fixture server (port 4322, project `sections`;
// slice 10, task T016; contracts/public-routes.md PV1 to PV3, PC4; spec FR-002a, FR-017, SC-007). Written first
// and failing (Constitution I): the project pages do not read EmDash yet. Mirrors the posts' cases in
// tests/e2e/posts-preview-seeded.spec.ts. The fixture-only page `/preview-link/` (tests/fixtures/server/
// preview-link.ts) signs a link for a seeded entry; this slice gave it `collection=projects`.
import { test, expect, type APIRequestContext } from "@playwright/test";
import { headerRules } from "../helpers/headers";

const contract = headerRules().get("/*")!;
const ORIGIN = "https://www.doncoleman.ca";
const DRAFT = "/projects/draft/";
const DRAFT_TITLE = "Draft project";
const DRAFT_NOTICE = "This project is not published yet and will change.";

async function signed(request: APIRequestContext, slug: string, expiresIn?: number): Promise<{ path: string; id: string }> {
  const query = new URLSearchParams({ collection: "projects", slug, ...(expiresIn === undefined ? {} : { expiresIn: String(expiresIn) }) });
  const response = await request.get(`/preview-link/?${query}`);
  expect(response.status(), "the fixture-only preview-link page answers for a project").toBe(200);
  const body = (await response.json()) as { path: string; id: string };
  expect(body.path).toContain("/projects/");
  expect(body.path).toContain("_preview=");
  return body;
}

/** The same link with its signature changed on its first character, all six bits of which are data. */
function altered(path: string): string {
  const url = new URL(path, "http://localhost:4322");
  const token = url.searchParams.get("_preview")!;
  const start = token.lastIndexOf(".") + 1;
  expect(start, "the token has a payload and a signature").toBeGreaterThan(0);
  const first = token[start] === "A" ? "B" : "A";
  url.searchParams.set("_preview", token.slice(0, start) + first + token.slice(start + 1));
  return `${url.pathname}${url.search}`;
}

test.describe("a draft project for a visitor (PV1, PV3)", () => {
  test("PV1 the draft's address answers 404 with no link to it anywhere a visitor can read", async ({ request }) => {
    expect((await request.get(DRAFT)).status()).toBe(404);
    // FR-016 (slice 9): the draft must be absent from the one /sitemap.xml (it was /sitemap-writing.xml).
    for (const address of ["/projects/", "/", "/sitemap.xml", "/projects/minimal/", "/projects/retired-to-draft/"]) {
      const text = await (await request.get(address)).text();
      expect(text, address).not.toContain(DRAFT);
      expect(text, address).not.toContain(DRAFT_TITLE);
    }
  });

  test("PV1 the draft is not in the site navigation or in Start here", async ({ page }) => {
    for (const address of ["/projects/", "/"]) {
      await page.goto(address);
      await expect(page.locator(`header a[href="${DRAFT}"], nav a[href="${DRAFT}"], [data-start-here] a[href="${DRAFT}"]`)).toHaveCount(0);
    }
  });

  test("PV3 an expired, altered or unsigned _preview token answers the same 404 as an unknown slug", async ({ request }) => {
    const unknown = await request.get("/projects/no-such-project/");
    expect(unknown.status()).toBe(404);
    const reference = await unknown.text();
    const { path: valid } = await signed(request, "draft");
    const { path: expired } = await signed(request, "draft", -60);
    for (const [name, address] of [
      ["expired", expired],
      ["altered", altered(valid)],
      ["unsigned", `${DRAFT}?_preview=not-a-token`],
    ] as const) {
      const response = await request.get(address);
      expect(response.status(), name).toBe(404);
      expect(await response.text(), name).toBe(reference);
      expect(response.headers()["cloudflare-cdn-cache-control"], name).toContain("no-store");
      expect(response.headers()["cache-tag"], name).toBeUndefined();
    }
  });
});

test.describe("a signed preview link (PV2, PC4)", () => {
  test("PV2 a valid link draws the draft with the story template, a draft notice, noindex and the public canonical", async ({
    page,
    request,
  }) => {
    const { path } = await signed(request, "draft");
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText(DRAFT_TITLE);
    await expect(page.locator("[data-story-header]")).toBeVisible();
    await expect(page.locator("[data-draft-notice]")).toContainText(DRAFT_NOTICE);
    await expect(page.locator("main article")).toContainText("Who had the problem and what it was.");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toBe(`${ORIGIN}${DRAFT}`);
  });

  test("PC4 a preview response is private, no-store and no-transform, carries no cache tag and the header contract", async ({ request }) => {
    const { path } = await signed(request, "draft");
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    const control = response.headers()["cache-control"] ?? "";
    for (const directive of ["private", "no-store", "no-transform"]) expect(control, "cache-control").toContain(directive);
    expect(control).not.toMatch(/(^|,\s*)public|s-maxage/);
    expect(response.headers()["cache-tag"], "cache-tag").toBeUndefined();
    const cdn = response.headers()["cloudflare-cdn-cache-control"];
    if (cdn !== undefined) expect(cdn).toContain("no-store");
    expect(response.headers()["set-cookie"]).toBeUndefined();
    for (const [name, value] of contract) {
      if (name === "content-security-policy") continue;
      expect(response.headers()[name], name).toBe(value);
    }
    for (const policy of (response.headers()["content-security-policy"] ?? "").split(",")) expect(policy).not.toContain("'unsafe-inline'");
  });

  test("PC4 a request carrying _preview, valid or not, on a published story or the index is private and no-store", async ({ request }) => {
    const { path } = await signed(request, "draft");
    for (const address of [path, `${DRAFT}?_preview=junk`, "/projects/minimal/?_preview=junk", "/projects/?_preview=junk"]) {
      const response = await request.get(address);
      const control = response.headers()["cache-control"] ?? "";
      expect(control, address).toContain("private");
      expect(control, address).toContain("no-store");
      expect(control, address).not.toMatch(/s-maxage|(^|,\s*)public/);
      expect(response.headers()["cache-tag"], address).toBeUndefined();
    }
  });
});
