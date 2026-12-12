// The shared preamble of the four listing routes (all posts, two series, a topic). Layer: unit.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPublishedPosts, getSiteNavigation, readTopicTerms } = vi.hoisted(() => ({ getPublishedPosts: vi.fn(), getSiteNavigation: vi.fn(), readTopicTerms: vi.fn() }));
vi.mock("emdash/runtime", () => ({ getDb: vi.fn() }));
vi.mock("../../../src/lib/cms/posts.ts", () => ({ getPublishedPosts }));
vi.mock("../../../src/lib/cms/navigation.ts", () => ({ getSiteNavigation }));
vi.mock("../../../src/lib/cms/topic-terms.ts", async (importOriginal) => ({ ...(await importOriginal<object>()), readTopicTerms }));

import { readPostListing } from "../../../src/lib/cms/post-listing.ts";

const NAVIGATION = { header: [], footer: [] };

function context(page?: string) {
  const set = vi.fn();
  const rewrite = vi.fn(async (path: string) => new Response(path, { status: path === "/404" ? 200 : 500 }));
  const locals: { topicTerms?: unknown } = {};
  return { params: { page }, cache: { set }, rewrite, set, locals };
}

const posts = (count: number) => Array.from({ length: count }, (_, i) => ({ slug: `p${i}` }));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  getPublishedPosts.mockReset().mockResolvedValue({ posts: posts(3), cacheHint: { tags: ["entry-1"] } });
  readTopicTerms.mockReset().mockResolvedValue({ terms: [{ slug: "t", label: "T" }], cacheHint: { tags: ["emdash:taxonomy:category"] } });
  getSiteNavigation.mockReset().mockResolvedValue({ navigation: NAVIGATION, cacheHint: { tags: ["pages"] } });
});

describe("readPostListing", () => {
  it("answers not-found for an invalid page number without reading", async () => {
    const ctx = context("1");
    const result = await readPostListing(ctx as never, (all) => all);
    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(404);
    expect(getPublishedPosts).not.toHaveBeenCalled();
    expect(ctx.set).not.toHaveBeenCalled();
  });

  it("answers the read failure when a read throws", async () => {
    getPublishedPosts.mockRejectedValue(new Error("db down"));
    const ctx = context();
    const result = (await readPostListing(ctx as never, (all) => all)) as Response;
    expect(result.status).toBe(500);
    expect(ctx.rewrite).toHaveBeenCalledWith("/500");
    expect(ctx.set).not.toHaveBeenCalled();
  });

  it("answers not-found when select returns undefined, after the read", async () => {
    const ctx = context();
    const result = (await readPostListing(ctx as never, () => undefined)) as Response;
    expect(result.status).toBe(404);
    expect(getPublishedPosts).toHaveBeenCalledTimes(1);
    expect(ctx.set).not.toHaveBeenCalled();
  });

  it("returns every published post as posts, before select cuts the page", async () => {
    const result = (await readPostListing(context() as never, (all) => all.slice(0, 1))) as { page: { items: unknown[] }; posts: unknown[] };
    expect(result.page.items).toHaveLength(1);
    expect(result.posts).toEqual(posts(3));
  });

  it("answers not-found for a page past the last", async () => {
    const ctx = context("9");
    const result = (await readPostListing(ctx as never, (all) => all)) as Response;
    expect(result.status).toBe(404);
    expect(ctx.set).not.toHaveBeenCalled();
  });

  it("returns the page and the navigation, and tags the response with posts, the hint and the shell", async () => {
    const ctx = context();
    const result = await readPostListing(ctx as never, (all) => all.slice(0, 2));
    expect(result).not.toBeInstanceOf(Response);
    const { page, navigation } = result as { page: { items: unknown[]; page: number }; navigation: unknown };
    expect(page.items).toHaveLength(2);
    expect(page.page).toBe(1);
    expect(navigation).toBe(NAVIGATION);
    expect(ctx.set).toHaveBeenCalledTimes(1);
    const { tags } = ctx.set.mock.calls[0]![0] as { tags: string[] };
    expect([...tags].sort()).toEqual(["emdash:taxonomy:category", "entry-1", "pages", "posts"]);
    expect(ctx.locals.topicTerms).toEqual([{ slug: "t", label: "T" }]);
  });

  it("answers the read failure when the term read rejects (FR-009)", async () => {
    readTopicTerms.mockRejectedValue(new Error("terms down"));
    const ctx = context();
    const result = (await readPostListing(ctx as never, (all) => all)) as Response;
    expect(result.status).toBe(500);
    expect(ctx.set).not.toHaveBeenCalled();
    expect(ctx.locals.topicTerms).toBeUndefined();
  });

  it("gives select the posts the read returned", async () => {
    const select = vi.fn((all: unknown[]) => all);
    await readPostListing(context() as never, select as never);
    expect(select).toHaveBeenCalledWith(posts(3), [{ slug: "t", label: "T" }]);
  });
});
