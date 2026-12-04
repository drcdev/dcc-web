// The posts a page draw reads once and shares between the page and its sections (slice 8, T057; FR-002c,
// FR-024e). Layer: unit, with a counting fake of the readers.
import { describe, expect, it, vi } from "vitest";

const getPublishedPosts = vi.fn();
const readPostRedirects = vi.fn();
vi.mock("emdash/runtime", () => ({ getDb: vi.fn() }));
vi.mock("../../../src/lib/cms/posts.ts", () => ({ getPublishedPosts }));
vi.mock("../../../src/lib/cms/redirects.ts", () => ({ readPostRedirects }));

const { postsForRequest, namedPostsForRequest } = await import("../../../src/lib/cms/request-posts.ts");

const post = (slug: string) => ({ slug, title: `Title ${slug}` });
const request = () => new Request("https://example.test/");

describe("postsForRequest", () => {
  it("reads the published posts once for one request, however many sections ask", async () => {
    getPublishedPosts.mockReset().mockResolvedValue({ posts: [post("a")], cacheHint: { tags: ["posts"] } });
    const req = request();
    const first = await postsForRequest(req);
    const second = await postsForRequest(req);
    expect(second).toBe(first);
    expect(getPublishedPosts).toHaveBeenCalledTimes(1);
  });

  it("reads again for another request", async () => {
    getPublishedPosts.mockReset().mockResolvedValue({ posts: [], cacheHint: {} });
    await postsForRequest(request());
    await postsForRequest(request());
    expect(getPublishedPosts).toHaveBeenCalledTimes(2);
  });

  it("throws when the read fails, for every asker, so the page answers the error page (FR-024e)", async () => {
    getPublishedPosts.mockReset().mockRejectedValue(new Error("database unavailable"));
    const req = request();
    await expect(postsForRequest(req)).rejects.toThrow("database unavailable");
    await expect(postsForRequest(req)).rejects.toThrow("database unavailable");
  });
});

describe("namedPostsForRequest", () => {
  it("resolves named slugs, reading the redirect record once and only when a slug is missing", async () => {
    getPublishedPosts.mockReset().mockResolvedValue({ posts: [post("new")], cacheHint: {} });
    readPostRedirects.mockReset().mockResolvedValue([{ source: "/writing/old/", destination: "/writing/new/" }]);
    const req = request();
    expect((await namedPostsForRequest(req, ["new"])).size).toBe(1);
    expect(readPostRedirects).not.toHaveBeenCalled();
    expect((await namedPostsForRequest(req, ["old"])).get("old")).toEqual(post("new"));
    expect((await namedPostsForRequest(req, ["old", "gone"])).has("gone")).toBe(false);
    expect(readPostRedirects).toHaveBeenCalledTimes(1);
  });
});
