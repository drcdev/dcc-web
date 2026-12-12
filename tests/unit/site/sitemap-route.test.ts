// The sitemap route's failure answer (slice 9, FR-016; contracts/public-routes.md G9): a failed read of the pages,
// the posts or the projects answers a 503 that is never cached and never a short list. Ported from the deleted
// sitemap-writing.test.ts, which called the route. Layer: unit; the readers are fakes, `cache` is a stub.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPublishedPosts, getPublishedProjects, getPublishedPages, getTaxonomyTerms, readTopicTerms, readSitemapExclusions } = vi.hoisted(() => ({
  readSitemapExclusions: vi.fn(),
  getPublishedPosts: vi.fn(),
  getPublishedProjects: vi.fn(),
  getPublishedPages: vi.fn(),
  getTaxonomyTerms: vi.fn(),
  readTopicTerms: vi.fn(),
}));
vi.mock("../../../src/lib/cms/posts.ts", () => ({ getPublishedPosts }));
vi.mock("../../../src/lib/cms/projects.ts", () => ({ getPublishedProjects }));
vi.mock("../../../src/lib/cms/pages.ts", () => ({ getPublishedPages }));
vi.mock("../../../src/lib/cms/seo-panel.ts", async (importOriginal) => ({ ...(await importOriginal<typeof import("../../../src/lib/cms/seo-panel.ts")>()), readSitemapExclusions }));
vi.mock("../../../src/lib/cms/topic-terms.ts", () => ({ readTopicTerms }));
vi.mock("emdash", () => ({ getTaxonomyTerms, getEmDashCollection: vi.fn(), getEmDashEntry: vi.fn() }));

const { GET } = await import("../../../src/pages/sitemap.xml.ts");

const site = new URL("https://www.doncoleman.ca");
const run = (cache: { set: ReturnType<typeof vi.fn> }) => GET({ site, cache } as never) as Promise<Response>;

beforeEach(() => {
  getPublishedPosts.mockReset().mockResolvedValue({ posts: [], cacheHint: { tags: ["posts"] } });
  getPublishedProjects.mockReset().mockResolvedValue({ projects: [], cacheHint: { tags: ["projects"] } });
  getPublishedPages.mockReset().mockResolvedValue({ pages: [], cacheHint: { tags: ["pages"] } });
  readTopicTerms.mockReset().mockResolvedValue({ terms: [], cacheHint: { tags: ["emdash:taxonomy:category"] } });
  getTaxonomyTerms.mockReset().mockResolvedValue([]);
  readSitemapExclusions.mockReset().mockResolvedValue([]);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /sitemap.xml", () => {
  it("answers the list as XML and tags it for the cache when every read works", async () => {
    const cache = { set: vi.fn() };
    const response = await run(cache);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/xml");
    expect(cache.set).toHaveBeenCalledTimes(1);
  });

  for (const [name, reader] of [
    ["pages", getPublishedPages],
    ["posts", getPublishedPosts],
    ["projects", getPublishedProjects],
    ["SEO panel", readSitemapExclusions],
  ] as const) {
    it(`answers a 503 that is never cached when the ${name} read fails (G9)`, async () => {
      reader.mockRejectedValue(new Error("database unavailable"));
      const cache = { set: vi.fn() };
      const response = await run(cache);
      expect(response.status).toBe(503);
      expect(response.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
      expect(response.headers.get("Cache-Tag")).toBeNull();
      expect(cache.set).not.toHaveBeenCalled();
      expect(await response.text()).not.toContain("<urlset");
    });
  }
});
