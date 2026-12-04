// The on-request writing sitemap, `/sitemap-writing.xml` (slice 8, T048, T051; FR-026; contracts/public-routes.md
// R10, R11, L5). Written first and failing: `src/pages/sitemap-writing.xml.ts` does not exist yet. Layer: unit,
// the route's handler is a function of the posts it reads; the built `sitemap-0.xml` and the index are covered
// against the seeded server in tests/e2e/posts-seeded.spec.ts. The reader (`src/lib/cms/posts.ts`) and the
// taxonomy query are replaced by fakes, so the test needs no database.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { importSource } from "../../helpers/source.ts";

const getPublishedPosts = vi.fn();
const getTaxonomyTerms = vi.fn();
vi.mock("../../../src/lib/cms/posts.ts", () => ({ getPublishedPosts }));
vi.mock("emdash", () => ({ getTaxonomyTerms, getEmDashCollection: vi.fn(), getEmDashEntry: vi.fn() }));

const SITE = "https://www.example.test";

const post = (slug: string, topics: string[], date: string) => ({
  slug,
  href: `/writing/${slug}/`,
  title: slug,
  summary: slug,
  date: new Date(date),
  topics,
  topicRefs: topics.map((id) => ({ id, label: id, series: id === "drift" || id === "convergence", freeForm: id === "cloud-cost" })),
  featured: false,
  draft: false,
  minutesRead: 1,
});

// 13 posts: a second page of /writing/all/, 13 in agentic-ai (a second topic page), one in drift, one free-form.
const POSTS = [
  ...Array.from({ length: 13 }, (_, i) => post(`p${i + 1}`, ["agentic-ai"], `2026-03-${String(i + 1).padStart(2, "0")}`)),
  post("in-drift", ["drift"], "2026-02-01"),
  post("in-cloud-cost", ["cloud-cost"], "2026-02-02"),
];

async function locations(): Promise<string[]> {
  const { GET } = await importSource("src/pages/sitemap-writing.xml.ts");
  const response: Response = await GET({ site: new URL(SITE) });
  expect(response.status).toBe(200);
  const xml = await response.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!.replace(SITE, ""));
}

beforeEach(() => {
  getPublishedPosts.mockReset();
  getTaxonomyTerms.mockReset();
  getPublishedPosts.mockResolvedValue({ posts: POSTS, cacheHint: { tags: ["posts"] } });
  getTaxonomyTerms.mockResolvedValue([
    { id: "t1", name: "agentic-ai", slug: "agentic-ai", label: "Agentic AI", count: 13 },
    { id: "t2", name: "cloud-cost", slug: "cloud-cost", label: "Cloud cost", count: 1 },
  ]);
});

describe("sitemap-writing.xml", () => {
  it("lists the home page, About, the writing pages with every page number, and every published post", async () => {
    const found = await locations();
    for (const address of ["/", "/about/", "/writing/", "/writing/all/", "/writing/all/2/"]) {
      expect(found, address).toContain(address);
    }
    expect(found).not.toContain("/writing/all/1/");
    expect(found).not.toContain("/writing/all/3/");
    for (const slug of POSTS.map((p) => p.slug)) expect(found, slug).toContain(`/writing/${slug}/`);
  });

  it("lists the series pages and every topic page in use, with page numbers, and no empty page", async () => {
    const found = await locations();
    for (const address of [
      "/writing/drift/",
      "/writing/convergence/",
      "/writing/topics/agentic-ai/",
      "/writing/topics/agentic-ai/2/",
      "/writing/topics/cloud-cost/",
    ]) {
      expect(found, address).toContain(address);
    }
    expect(found).not.toContain("/writing/topics/cloud-cost/2/");
    expect(found).not.toContain("/writing/drift/2/");
  });

  it("holds addresses only: no lastmod, changefreq or priority, and no duplicates", async () => {
    const { GET } = await importSource("src/pages/sitemap-writing.xml.ts");
    const xml = await (await GET({ site: new URL(SITE) })).text();
    expect(xml).not.toMatch(/<(lastmod|changefreq|priority)>/);
    const found = await locations();
    expect(new Set(found).size).toBe(found.length);
  });

  it("does not list the self-assessment page, which the built sitemap holds", async () => {
    expect(await locations()).not.toContain("/interactive/wayfinder/");
  });

  it("leaves out a post whose slug a code route owns, and anything with a query string", async () => {
    getPublishedPosts.mockResolvedValue({ posts: [...POSTS, post("all", [], "2026-01-01")], cacheHint: {} });
    const found = await locations();
    // The reader drops reserved slugs; the sitemap must not add them back.
    expect(found.filter((address) => address === "/writing/all/")).toHaveLength(1);
    expect(found.some((address) => address.includes("?"))).toBe(false);
  });

  it("is served as XML", async () => {
    const { GET } = await importSource("src/pages/sitemap-writing.xml.ts");
    const response: Response = await GET({ site: new URL(SITE) });
    expect(response.headers.get("content-type")).toMatch(/xml/);
  });

  it("throws, or answers a 5xx that is never cached, when the posts cannot be read: never a short list (L5)", async () => {
    getPublishedPosts.mockRejectedValue(new Error("D1 is unavailable"));
    const { GET } = await importSource("src/pages/sitemap-writing.xml.ts");
    const outcome = await Promise.resolve()
      .then(() => GET({ site: new URL(SITE) }))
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
