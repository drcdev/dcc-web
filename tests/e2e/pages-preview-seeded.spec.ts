// Draft pages and signed preview links, on the seeded fixture server (port 4322, project `sections`; slice 9,
// task T025; contracts/public-routes.md G4, GC4, GM2; contracts/page-rendering.md T7; spec FR-005, FR-005a,
// SC-006). Written first and failing (Constitution I): no page route reads the `pages` collection yet.
// Mirrors tests/e2e/projects-preview-seeded.spec.ts. The fixture-only page `/preview-link/` (tests/fixtures/
// server/preview-link.ts) signs a link for a seeded entry; it already answers for `collection=pages` and gives
// the address EmDash's admin uses, `/pages/<id>/?_preview=<token>`.
//
// Not covered here, with the layer that covers it: "a page whose template Don changes is drawn by the new one"
// (FR-005a). The seeded server cannot edit a stored entry between two requests without a signed-in session, so
// the case is held where the template is chosen from the stored value: the `toPageView` unit test
// (tests/unit/cms/pages.test.ts) and the template component tests (tests/component/templates/), and the
// seeded pairs of two pages on one template in pages-seeded.spec.ts (T15).
import { test, expect, type APIRequestContext } from "@playwright/test";
import { headerRules } from "../helpers/headers";

const contract = headerRules().get("/*")!;
const ORIGIN = "https://www.doncoleman.ca";
const DRAFT_SLUG = "fixture-draft-page";
const DRAFT_PATH = "/fixture-draft-page/";
const DRAFT_TITLE = "Fixture draft page";
const DRAFT_NOTICE = "This page is a placeholder and will change.";

async function signed(request: APIRequestContext, slug: string, expiresIn?: number): Promise<{ path: string; id: string }> {
  const query = new URLSearchParams({ collection: "pages", slug, ...(expiresIn === undefined ? {} : { expiresIn: String(expiresIn) }) });
  const response = await request.get(`/preview-link/?${query}`);
  expect(response.status(), "the fixture-only preview-link page answers for a page").toBe(200);
  const body = (await response.json()) as { path: string; id: string };
  expect(body.path).toContain("/pages/");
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

test.describe("a draft page for a visitor (G4, SC-006)", () => {
  test("G4 the draft's address answers 404 and no page, menu, sitemap or tag a visitor reads names it", async ({ request }) => {
    expect((await request.get(DRAFT_PATH)).status()).toBe(404);
    for (const address of ["/", "/about/", "/work-with-me/", "/writing/", "/projects/", "/sitemap.xml"]) {
      const response = await request.get(address);
      const text = await response.text();
      expect(text, address).not.toContain(DRAFT_PATH);
      expect(text, address).not.toContain(DRAFT_TITLE);
      expect(text, address).not.toContain("Fixture draft");
    }
  });

  test("G4 an expired, altered, unsigned or other-entry token answers the same 404 as an unknown address", async ({ request }) => {
    const unknown = await request.get("/pages/no-such-id/?_preview=junk");
    expect(unknown.status()).toBe(404);
    const reference = await unknown.text();
    const { path: valid, id } = await signed(request, DRAFT_SLUG);
    const { path: expired } = await signed(request, DRAFT_SLUG, -60);
    const { path: other } = await signed(request, "work-with-me");
    // A valid token for another entry, carried on this draft's address.
    const otherToken = new URL(other, "http://localhost:4322").searchParams.get("_preview")!;
    for (const [name, address] of [
      ["expired", expired],
      ["altered", altered(valid)],
      ["unsigned", `/pages/${id}/?_preview=not-a-token`],
      ["no token", `/pages/${id}/`],
      ["another entry's token", `/pages/${id}/?_preview=${otherToken}`],
    ] as const) {
      const response = await request.get(address);
      expect(response.status(), name).toBe(404);
      expect(await response.text(), name).toBe(reference);
      expect(response.headers()["cloudflare-cdn-cache-control"], name).toContain("no-store");
      expect(response.headers()["cache-tag"], name).toBeUndefined();
    }
  });

  test("G4 the draft is absent from the menus and from every cache tag a visitor's page carries", async ({ page }) => {
    const { id } = await signed(page.request, DRAFT_SLUG);
    for (const address of ["/", "/about/", "/work-with-me/", "/writing/"]) {
      await page.goto(address);
      await expect(page.locator(`header a[href="${DRAFT_PATH}"], footer a[href="${DRAFT_PATH}"]`), address).toHaveCount(0);
      await expect(page.locator("header nav"), address).not.toContainText("Fixture draft");
      const tags = ((await page.request.get(address)).headers()["cache-tag"] ?? "").split(",").map((tag) => tag.trim());
      expect(tags, address).not.toContain(id);
    }
  });
});

test.describe("a signed preview link (G4, T7)", () => {
  test("T7 a valid link draws the draft by its template with a draft notice, noindex and the public canonical", async ({ page, request }) => {
    const { path } = await signed(request, DRAFT_SLUG);
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator("main h1")).toHaveText(DRAFT_TITLE);
    await expect(page.locator("main")).toContainText("Fixture draft text.");
    await expect(page.locator("[data-draft-notice]")).toContainText(DRAFT_NOTICE);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toBe(`${ORIGIN}${DRAFT_PATH}`);
    expect(response?.headers()["x-robots-tag"] ?? "").toContain("noindex");
  });

  test("T7 a published page has no draft notice", async ({ page }) => {
    await page.goto("/work-with-me/");
    await expect(page.locator("[data-draft-notice]")).toHaveCount(0);
  });

  test("G4 GC4 a preview response is private, no-store and no-transform, carries no cache tag and the header contract", async ({ request }) => {
    const { path } = await signed(request, DRAFT_SLUG);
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

  test("G4 a request carrying _preview, valid or not, on a published page is private and no-store", async ({ request }) => {
    for (const address of ["/work-with-me/?_preview=junk", "/about/?_preview=junk", "/?_preview=junk"]) {
      const response = await request.get(address);
      const control = response.headers()["cache-control"] ?? "";
      expect(control, address).toContain("private");
      expect(control, address).toContain("no-store");
      expect(control, address).not.toMatch(/s-maxage|(^|,\s*)public/);
      expect(response.headers()["cache-tag"], address).toBeUndefined();
    }
  });
});
