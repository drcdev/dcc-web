// The not-found answer on request (FR-006a, research R7; contracts/public-routes.md G6). `answerNotFound`
// rewrites to the on-request `/404` route instead of fetching a built `404.html`, and the 404 page reads only
// the menus and the page list. Layer: unit (a rewrite and a read count are pure); that the page itself reads
// nothing else is held by its component test (T031).
import { beforeEach, describe, expect, it, vi } from "vitest";

const assetsFetch = vi.fn(async () => new Response("<html>built 404</html>", { status: 200 }));
// Today's answer reads the built page through the Worker's assets binding; the fake keeps that path loadable so
// the red run fails on the assertion that no asset is read.
vi.mock("cloudflare:workers", () => ({ env: { ASSETS: { fetch: assetsFetch } } }));
const getMenuWithCacheHint = vi.fn();
const getEmDashCollection = vi.fn();
const getSiteSettingsWithCacheHint = vi.fn(async () => ({ data: { title: "x" }, cacheHint: { tags: ["emdash:settings"] } }));
const getWidgetAreaWithCacheHint = vi.fn(async () => ({ data: null, cacheHint: { tags: ["emdash:widget-area:footer-note"] } }));
vi.mock("emdash", () => ({ getMenuWithCacheHint, getEmDashCollection, getEmDashEntry: vi.fn(), getSiteSettingsWithCacheHint, getWidgetAreaWithCacheHint }));
const postReaders = vi.hoisted(() => ({ getPublishedPosts: vi.fn(), getPublishedProjects: vi.fn() }));
vi.mock("../../../src/lib/cms/posts.ts", () => ({ getPublishedPosts: postReaders.getPublishedPosts }));
vi.mock("../../../src/lib/cms/projects.ts", () => ({ getPublishedProjects: postReaders.getPublishedProjects }));

const { answerNotFound } = await import("../../../src/lib/cms/failure.ts");
const { getSiteNavigation } = await import("../../../src/lib/cms/navigation.ts");

beforeEach(() => {
  vi.clearAllMocks();
  getMenuWithCacheHint.mockImplementation(async (name: string) => ({ data: { id: name, name, label: name, items: [], locale: "en", translationGroup: null }, cacheHint: { tags: [`emdash:menu:${name}`] } }));
  getEmDashCollection.mockResolvedValue({ entries: [], cacheHint: {} });
});

describe("answerNotFound (R7, G6)", () => {
  it("rewrites to /404 and never fetches a built page", async () => {
    const rewrite = vi.fn(async () => new Response("<html>on request 404</html>", { status: 200, headers: { "Cache-Tag": "pages,x", "Content-Type": "text/html" } }));
    const response = await answerNotFound({ request: new Request("https://www.example.test/nothing/"), rewrite } as Parameters<typeof answerNotFound>[0]);
    expect(rewrite).toHaveBeenCalledWith("/404");
    expect(assetsFetch).not.toHaveBeenCalled();
    expect(response.status).toBe(404);
    expect(await response.text()).toContain("on request 404");
    expect(response.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Cache-Tag")).toBeNull();
  });
});

describe("answerNotFound when the not-found page itself fails (FR-007a, GM5)", () => {
  it("keeps a 5xx when the rewritten not-found page fails", async () => {
    const rewrite = vi.fn(async () => new Response("<html>error</html>", { status: 500, headers: { "Cache-Tag": "pages,x" } }));
    const response = await answerNotFound({ rewrite } as Parameters<typeof answerNotFound>[0]);
    expect(response.status).toBe(500);
    expect(response.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Cache-Tag")).toBeNull();
  });

  it("answers the error page with 500 when the rewrite rejects", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const rewrite = vi.fn(async (path: string) => {
      if (path === "/404") throw new Error("menus unreadable");
      return new Response("<html>error page</html>", { status: 200, headers: { "Cache-Tag": "pages,x" } });
    });
    const response = await answerNotFound({ rewrite } as Parameters<typeof answerNotFound>[0]);
    expect(rewrite).toHaveBeenCalledWith("/500");
    expect(response.status).toBe(500);
    expect(await response.text()).toContain("error page");
    expect(response.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect(response.headers.get("Cache-Tag")).toBeNull();
  });
});

describe("the not-found page's reads (FR-006a)", () => {
  it("getSiteNavigation reads the two menus and the page list and no post or project reader", async () => {
    await getSiteNavigation();
    expect(getMenuWithCacheHint.mock.calls.map((call) => call[0]).sort()).toEqual(["footer", "header"]);
    expect(getEmDashCollection.mock.calls.map((call) => call[0])).toEqual(["pages"]);
    expect(postReaders.getPublishedPosts).not.toHaveBeenCalled();
    expect(postReaders.getPublishedProjects).not.toHaveBeenCalled();
  });
});
