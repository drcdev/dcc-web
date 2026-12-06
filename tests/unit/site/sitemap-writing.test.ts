// The on-request writing sitemap, `/sitemap-writing.xml` (slice 8, T048, T051; FR-026; contracts/public-routes.md
// R10, R11, L5). Written first and failing: `src/pages/sitemap-writing.xml.ts` does not exist yet. Layer: unit,
// the route's handler is a function of the posts it reads; the built `sitemap-0.xml` and the index are covered
// against the seeded server in tests/e2e/posts-seeded.spec.ts. The reader (`src/lib/cms/posts.ts`) and the
// taxonomy query are replaced by fakes, so the test needs no database.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as route } from "../../../src/pages/sitemap-writing.xml.ts";

const { getPublishedPosts, getPublishedProjects, getTaxonomyTerms } = vi.hoisted(() => ({
  getPublishedPosts: vi.fn(),
  getPublishedProjects: vi.fn(),
  getTaxonomyTerms: vi.fn(),
}));
vi.mock("../../../src/lib/cms/posts.ts", () => ({ getPublishedPosts }));
// Slice 10 (T019; FR-025, PR4): the project reader is replaced too.
vi.mock("../../../src/lib/cms/projects.ts", () => ({ getPublishedProjects }));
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
// The route reads only `site` from its context.
const GET = (): Promise<Response> => route({ site: new URL(SITE) } as Parameters<typeof route>[0]) as Promise<Response>;

const POSTS = [
  ...Array.from({ length: 13 }, (_, i) => post(`p${i + 1}`, ["agentic-ai"], `2026-03-${String(i + 1).padStart(2, "0")}`)),
  post("in-drift", ["drift"], "2026-02-01"),
  post("in-cloud-cost", ["cloud-cost"], "2026-02-02"),
];

async function locations(): Promise<string[]> {
  const response: Response = await GET();
  expect(response.status).toBe(200);
  const xml = await response.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!.replace(SITE, ""));
}

const project = (slug: string) => ({ slug, href: `/projects/${slug}/`, title: slug, problem: "A problem.", themes: [], minutesRead: 1 });
const PROJECTS = ["every-part", "every-setting", "minimal", "retired"].map(project);

beforeEach(() => {
  getPublishedProjects.mockReset();
  getPublishedProjects.mockResolvedValue({ projects: PROJECTS, cacheHint: { tags: ["projects"] } });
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
    const xml = await (await GET()).text();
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
    const response: Response = await GET();
    expect(response.headers.get("content-type")).toMatch(/xml/);
  });

  it("throws, or answers a 5xx that is never cached, when the posts cannot be read: never a short list (L5)", async () => {
    getPublishedPosts.mockRejectedValue(new Error("D1 is unavailable"));
    const outcome = await Promise.resolve()
      .then(() => GET())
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

  it("PR4 lists /projects/ and every published project, once each (slice 10)", async () => {
    const found = await locations();
    expect(found).toContain("/projects/");
    for (const { slug } of PROJECTS) expect(found, slug).toContain(`/projects/${slug}/`);
    expect(found.filter((address) => address.startsWith("/projects/"))).toHaveLength(PROJECTS.length + 1);
  });

  it("PR4 lists /projects/ even when no project is published, and never invents a project address", async () => {
    getPublishedProjects.mockResolvedValue({ projects: [], cacheHint: {} });
    const found = await locations();
    expect(found).toContain("/projects/");
    expect(found.filter((address) => address.startsWith("/projects/"))).toEqual(["/projects/"]);
  });

  it("PR4 throws, or answers a never-cached 5xx, when the projects cannot be read: never a short list", async () => {
    getPublishedProjects.mockRejectedValue(new Error("projects: D1 is unavailable"));
    const outcome = await Promise.resolve()
      .then(() => GET())
      .then(
        (response: Response) => ({ response }),
        (error: unknown) => ({ error }),
      );
    if ("response" in outcome) {
      expect(outcome.response.status).toBeGreaterThanOrEqual(500);
      expect(outcome.response.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    } else {
      expect(String(outcome.error)).toMatch(/projects: D1 is unavailable/);
    }
  });
});
