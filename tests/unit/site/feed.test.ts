// The feed's item mapping and channel (data-model.md "Feed item"; contracts/feed.md;
// FR-036, SC-008). Pure mapping is tested directly; escaping and the guid are checked
// on the XML that `@astrojs/rss` renders from the mapped options.
import rss from "@astrojs/rss";
import { afterEach, describe, expect, it, vi } from "vitest";
import { feedOptions } from "../../../src/lib/feed.ts";

const site = "https://example.test";
const post = (over: Partial<Parameters<typeof feedOptions>[0][number]> = {}) => ({
  slug: "one",
  title: "One",
  summary: "The first post.",
  date: new Date("2026-06-01T00:00:00Z"),
  draft: false,
  ...over,
});

const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}[^>]*>([^<]*)</${name}>`))?.[1];

const render = async (posts: Parameters<typeof feedOptions>[0]) => {
  const response = await rss(feedOptions(posts, site));
  return response.text();
};

describe("feedOptions", () => {
  it("maps title, absolute link, description and pubDate", () => {
    const { items } = feedOptions([post()], site);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      title: "One",
      link: "https://example.test/writing/one/",
      description: "The first post.",
      pubDate: new Date("2026-06-01T00:00:00Z"),
    });
  });

  it("adds dcterms:modified only when the post was updated", () => {
    const { items } = feedOptions([post({ updated: new Date("2026-06-10T00:00:00Z") }), post({ slug: "two" })], site);
    expect(items[0]!.customData).toBe("<dcterms:modified>2026-06-10T00:00:00.000Z</dcterms:modified>");
    expect(items[1]!.customData).toBeUndefined();
  });

  it("never maps a draft", () => {
    const { items } = feedOptions([post(), post({ slug: "d", draft: true })], site);
    expect(items.map((i) => i.link)).toEqual(["https://example.test/writing/one/"]);
  });

  it("keeps the order it is given (getPosts sorts newest first)", () => {
    const { items } = feedOptions([post({ slug: "b" }), post({ slug: "a" })], site);
    expect(items.map((i) => i.link)).toEqual(["https://example.test/writing/b/", "https://example.test/writing/a/"]);
  });
});

describe("series in the feed (FR-013)", () => {
  it("adds no category or series element for tagged or untagged posts", async () => {
    const xml = await render([post({ topics: ["convergence"] } as never), post({ slug: "two" })]);
    expect(xml).not.toMatch(/<category/i);
    expect(xml.slice(xml.indexOf("<item>"))).not.toMatch(/series/i);
  });
});

describe("the rendered feed", () => {
  it("is RSS 2.0 with the channel title, language and the dcterms namespace", async () => {
    const xml = await render([post()]);
    expect(xml).toMatch(/<rss [^>]*version="2\.0"/);
    expect(xml).toContain('xmlns:dcterms="http://purl.org/dc/terms/"');
    expect(tag(xml, "title")).toBe("Drift &amp; Convergence");
    expect(tag(xml, "language")).toBe("en-ca");
    expect(tag(xml, "link")).toBe("https://example.test/");
  });

  it("uses the absolute link as a permalink guid", async () => {
    const xml = await render([post()]);
    expect(xml).toContain('<guid isPermaLink="true">https://example.test/writing/one/</guid>');
    expect(tag(xml, "pubDate")).toBe("Mon, 01 Jun 2026 00:00:00 GMT");
    expect(xml).not.toContain("<dcterms:modified>");
  });

  it("writes dcterms:modified for an updated post", async () => {
    const xml = await render([post({ updated: new Date("2026-06-10T00:00:00Z") })]);
    expect(xml).toContain("<dcterms:modified>2026-06-10T00:00:00.000Z</dcterms:modified>");
  });

  it("escapes & and < in a title", async () => {
    const xml = await render([post({ title: "Fish & <chips>" })]);
    expect(xml).toContain("Fish &amp; &lt;chips&gt;");
    expect(xml).not.toContain("<chips>");
  });

  it("is a valid channel with no items when nothing is published", async () => {
    const xml = await render([post({ draft: true })]);
    expect(xml).not.toContain("<item>");
    expect(tag(xml, "title")).toBe("Drift &amp; Convergence");
    expect(xml).toContain("</channel></rss>");
  });
});

// The feed route reads published posts from EmDash (slice 8, T047, T050; FR-007; contracts/public-routes.md R6,
// L5). Written first and failing: `src/pages/writing/rss.xml.ts` still reads the post files. The reader is
// replaced by a fake. Layer: unit, the route's handler is a function of the posts it reads; the served feed is
// covered against the seeded server in tests/e2e/posts-seeded.spec.ts.
describe("the feed route reads EmDash posts", () => {
  const published = (slug: string, title: string) => ({
    slug,
    href: `/writing/${slug}/`,
    title,
    summary: `Summary of ${title}.`,
    date: new Date("2026-06-01T00:00:00Z"),
    topics: [],
    topicRefs: [],
    featured: false,
    draft: false,
    minutesRead: 1,
  });

  async function loadRoute(read: () => Promise<unknown>) {
    vi.resetModules();
    vi.doMock("../../../src/lib/cms/posts.ts", () => ({ getPublishedPosts: read }));
    const { GET: route } = await import("../../../src/pages/writing/rss.xml.ts");
    // The route reads only `site` from its context.
    return { GET: (context: { site: URL }) => route(context as Parameters<typeof route>[0]) as Promise<Response> };
  }

  afterEach(() => {
    vi.doUnmock("../../../src/lib/cms/posts.ts");
    vi.resetModules();
  });

  it("lists the published posts it is given, newest first, with title, address, date and summary", async () => {
    const { GET } = await loadRoute(async () => ({
      posts: [published("beta", "Beta post"), published("alpha", "Alpha post")],
      cacheHint: { tags: ["posts"] },
    }));
    const xml = await (await GET({ site: new URL(site) })).text();
    expect(xml).toContain("<title>Beta post</title>");
    expect(xml).toContain("<link>https://example.test/writing/beta/</link>");
    expect(xml).toContain("<description>Summary of Beta post.</description>");
    expect(xml).toContain("<pubDate>Mon, 01 Jun 2026 00:00:00 GMT</pubDate>");
    expect(xml.indexOf("Beta post")).toBeLessThan(xml.indexOf("Alpha post"));
    expect(xml.match(/<item>/g)).toHaveLength(2);
  });

  it("never lists a draft, even if the reader returns one", async () => {
    const { GET } = await loadRoute(async () => ({
      posts: [published("beta", "Beta post"), { ...published("secret", "Secret draft"), draft: true }],
      cacheHint: {},
    }));
    const xml = await (await GET({ site: new URL(site) })).text();
    expect(xml).toContain("Beta post");
    expect(xml).not.toContain("Secret draft");
  });

  it("does not answer a feed with no posts when the read fails (L5)", async () => {
    const { GET } = await loadRoute(async () => {
      throw new Error("D1 is unavailable");
    });
    const outcome = await Promise.resolve()
      .then(() => GET({ site: new URL(site) }))
      .then(
        (response: Response) => ({ response }),
        (error: unknown) => ({ error }),
      );
    if ("response" in outcome) {
      expect(outcome.response.status).toBeGreaterThanOrEqual(500);
      expect(outcome.response.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    } else {
      expect(String(outcome.error)).toMatch(/D1 is unavailable/);
    }
  });
});
