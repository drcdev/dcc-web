// Mapping EmDash `posts` entries to the view shapes, and the two readers (FR-002c, FR-005, FR-013,
// FR-024e; data-model.md 1 and 2). The CMS is replaced by a counting fake of its two query functions.
import { beforeEach, describe, expect, it, vi } from "vitest";

const getEmDashCollection = vi.fn();
const getEmDashEntry = vi.fn();
vi.mock("emdash", () => ({
  getEmDashCollection,
  getEmDashEntry,
  getContentSeo: (item: { data?: { seo?: unknown } }) => item.data?.seo,
}));

const { getPublishedPosts, getPostBySlug, toPostSummary, toPostView } = await import("../../../src/lib/cms/posts.ts");

interface Fake {
  id: string;
  data: Record<string, unknown>;
}

function entry(slug: string, over: Record<string, unknown> = {}): Fake {
  return {
    id: slug,
    data: {
      title: `Title ${slug}`,
      summary: `Summary ${slug}`,
      date: "2026-03-01T00:00:00.000Z",
      status: "published",
      featured: false,
      content: [{ _type: "block", _key: "a", children: [{ _type: "span", _key: "b", text: "Some words here" }] }],
      terms: { category: [{ slug: "agentic-ai", label: "Agentic AI" }] },
      ...over,
    },
  };
}

beforeEach(() => {
  getEmDashCollection.mockReset();
  getEmDashEntry.mockReset();
});

describe("toPostSummary", () => {
  it("fills every PostSummary field", () => {
    const image = { id: "m1", src: "/media/a.jpg", width: 1600, height: 900 };
    const summary = toPostSummary(
      entry("hello", {
        updated: "2026-04-01T00:00:00.000Z",
        featured: true,
        feature_image: { ...image, alt: "A view", caption: "Caption" },
      }) as never,
    );
    expect(summary).toMatchObject({
      slug: "hello",
      href: "/writing/hello/",
      title: "Title hello",
      summary: "Summary hello",
      topics: ["agentic-ai"],
      featured: true,
      draft: false,
      minutesRead: 1,
      featureImage: { alt: "A view", caption: "Caption" },
    });
    expect(summary?.date).toEqual(new Date("2026-03-01T00:00:00.000Z"));
    expect(summary?.updated).toEqual(new Date("2026-04-01T00:00:00.000Z"));
    expect(summary?.featureImage?.value).toMatchObject(image);
  });

  it("draws a feature picture with no alt as decorative (alt empty)", () => {
    const summary = toPostSummary(entry("p", { feature_image: { id: "m", src: "/m.jpg" } }) as never);
    expect(summary?.featureImage?.alt).toBe("");
  });

  it("has no picture when there is none or it has no usable source", () => {
    expect(toPostSummary(entry("p") as never)?.featureImage).toBeUndefined();
    expect(toPostSummary(entry("p", { feature_image: {} }) as never)?.featureImage).toBeUndefined();
    expect(toPostSummary(entry("p", { feature_image: null }) as never)?.featureImage).toBeUndefined();
  });

  it("leaves out a feature picture whose media record is gone, and keeps one that carries its storage key", () => {
    const gone = { provider: "local", id: "gone" };
    expect(toPostSummary(entry("p", { feature_image: gone }) as never)?.featureImage).toBeUndefined();
    const kept = { provider: "local", id: "m", meta: { storageKey: "m.jpg" } };
    expect(toPostSummary(entry("p", { feature_image: kept }) as never)?.featureImage?.value).toMatchObject(kept);
  });

  it("leaves out an updated date before the date, or one that does not parse", () => {
    expect(toPostSummary(entry("p", { updated: "2026-01-01T00:00:00.000Z" }) as never)?.updated).toBeUndefined();
    expect(toPostSummary(entry("p", { updated: "not a date" }) as never)?.updated).toBeUndefined();
    expect(toPostSummary(entry("p", { updated: "2026-03-01T00:00:00.000Z" }) as never)?.updated).toBeDefined();
  });

  it("skips an entry with no slug and one with a reserved slug", () => {
    expect(toPostSummary(entry("") as never)).toBeUndefined();
    for (const slug of ["all", "drift", "convergence", "topics", "rss.xml"]) {
      expect(toPostSummary(entry(slug) as never)).toBeUndefined();
    }
  });

  it("leaves out a missing or unusable value and maps the rest", () => {
    const summary = toPostSummary(
      entry("p", { featured: "yes", content: "oops", terms: undefined, summary: undefined }) as never,
    );
    expect(summary).toMatchObject({ slug: "p", featured: false, topics: [], minutesRead: 1, summary: "" });
  });

  it("marks a draft entry as a draft", () => {
    expect(toPostSummary(entry("p", { status: "draft" }) as never)?.draft).toBe(true);
  });

  it("skips an entry whose date is missing or unusable", () => {
    expect(toPostSummary(entry("p", { date: undefined }) as never)).toBeUndefined();
    expect(toPostSummary(entry("p", { date: "nonsense" }) as never)).toBeUndefined();
  });
});

describe("getPublishedPosts", () => {
  it("issues one collection query however many posts there are, and returns them newest first", async () => {
    const entries = Array.from({ length: 200 }, (_, i) =>
      entry(`post-${i}`, { date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString() }),
    );
    getEmDashCollection.mockResolvedValue({ entries, cacheHint: { tags: ["posts"] } });
    const { posts, cacheHint } = await getPublishedPosts();
    expect(getEmDashCollection).toHaveBeenCalledTimes(1);
    expect(getEmDashCollection).toHaveBeenCalledWith("posts", expect.objectContaining({ status: "published" }));
    expect(getEmDashEntry).not.toHaveBeenCalled();
    expect(posts).toHaveLength(200);
    expect(posts[0]?.slug).toBe("post-199");
    expect(cacheHint).toEqual({ tags: ["posts"] });
  });

  it("leaves reserved and slugless entries out of the list", async () => {
    getEmDashCollection.mockResolvedValue({
      entries: [entry("ok"), entry("all"), entry("topics"), entry("")],
      cacheHint: { tags: ["posts"] },
    });
    expect((await getPublishedPosts()).posts.map((post) => post.slug)).toEqual(["ok"]);
  });

  it("throws when the query errors, never returning a short or empty list (L5, FR-024e)", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [], error: new Error("database unavailable"), cacheHint: {} });
    await expect(getPublishedPosts()).rejects.toThrow("database unavailable");
  });
});

describe("getPostBySlug", () => {
  const list = [entry("a", { date: "2026-01-01T00:00:00.000Z" }), entry("b", { date: "2026-02-01T00:00:00.000Z" })];

  it("returns the post with related posts picked in code and both cache hints", async () => {
    getEmDashEntry.mockResolvedValue({ entry: entry("a"), isPreview: false, cacheHint: { tags: ["a-id"] } });
    getEmDashCollection.mockResolvedValue({ entries: list, cacheHint: { tags: ["posts"] } });
    const result = await getPostBySlug("a", { preview: false });
    expect(result.post?.slug).toBe("a");
    expect(result.post?.relatedPosts.map((post) => post.slug)).toEqual(["b"]);
    expect(result.cacheHint.tags).toEqual(expect.arrayContaining(["a-id", "posts"]));
    expect(getEmDashCollection).toHaveBeenCalledTimes(1);
  });

  it("answers no post for an unknown slug, a reserved slug, and a draft outside a preview", async () => {
    getEmDashEntry.mockResolvedValue({ entry: null, isPreview: false, cacheHint: {} });
    expect((await getPostBySlug("nope", { preview: false })).post).toBeNull();
    expect((await getPostBySlug("all", { preview: false })).post).toBeNull();
    getEmDashEntry.mockResolvedValue({ entry: entry("d", { status: "draft" }), isPreview: false, cacheHint: {} });
    expect((await getPostBySlug("d", { preview: false })).post).toBeNull();
  });

  it("serves a draft only when the request is a preview, and says so", async () => {
    getEmDashEntry.mockResolvedValue({ entry: entry("d", { status: "draft" }), isPreview: true, cacheHint: {} });
    getEmDashCollection.mockResolvedValue({ entries: list, cacheHint: { tags: ["posts"] } });
    const result = await getPostBySlug("d", { preview: true });
    expect(result.post?.draft).toBe(true);
    expect(result.isPreview).toBe(true);
  });

  it("throws when the entry read errors", async () => {
    getEmDashEntry.mockResolvedValue({ entry: null, error: new Error("boom"), isPreview: false, cacheHint: {} });
    await expect(getPostBySlug("a", { preview: false })).rejects.toThrow("boom");
  });
});

describe("toPostView", () => {
  it("adds the body, the series and the preview flag to the summary", () => {
    const view = toPostView(entry("p", { terms: { category: [{ slug: "drift", label: "Drift" }] } }) as never, [], {
      isPreview: false,
    });
    expect(view).toMatchObject({ slug: "p", seriesId: "drift", isPreview: false, relatedPosts: [] });
    expect(Array.isArray(view?.content)).toBe(true);
  });
});

describe("panel and content id (spec 058, FR-001, FR-007)", () => {
  it("the summary carries the entry's content id, and leaves it out when there is none", () => {
    expect(toPostSummary(entry("a", { id: "db-a" }) as never)?.contentId).toBe("db-a");
    expect(toPostSummary(entry("a") as never)).not.toHaveProperty("contentId");
  });

  it("the view carries the normalised panel; an entry with no panel row has an empty panel", () => {
    const withPanel = toPostView(entry("a", { seo: { title: "  Panel  ", description: "", noIndex: true } }) as never, [], { isPreview: false });
    expect(withPanel?.seo).toEqual({ title: "Panel", noIndex: true });
    expect(toPostView(entry("a") as never, [], { isPreview: false })?.seo).toEqual({ noIndex: false });
  });
});
