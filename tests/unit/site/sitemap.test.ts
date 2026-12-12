// The site's own `/sitemap.xml` address list (slice 9, FR-016; contracts/public-routes.md G9; research R3). It
// absorbs the writing sitemap's list (tests/unit/site/sitemap-writing.test.ts, deleted with the route in Phase 7)
// and adds published pages, `/interactive/wayfinder/` and the leave-outs. This file replaces the old one that
// ran the sitemap integration's build hook: that integration is removed by this slice (spec FR-016,
// T009). Layer: unit; the readers are replaced by fakes, so the test needs no database.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { REDIRECT_LINES } from "../../fixtures/redirect-lines.ts";
import { TODAY_TOPIC_TERMS } from "../../helpers/topic-terms.ts";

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

const { getSitemap } = await import("../../../src/lib/cms/sitemap.ts");

const PRODUCTION = "https://www.doncoleman.ca";
const PREVIEW = "https://br-x-dcc-web.drc-dev.workers.dev";

const post = (slug: string, topics: string[], date: string) => ({
  slug,
  href: `/writing/${slug}/`,
  title: slug,
  summary: slug,
  date: new Date(date),
  topics,
  topicRefs: topics.map((id) => ({ id, label: id, series: id === "drift" || id === "convergence" })),
  featured: false,
  draft: false,
  minutesRead: 1,
  contentId: `id-${slug}`,
});
const POSTS = [
  ...Array.from({ length: 13 }, (_, i) => post(`p${i + 1}`, ["agentic-ai"], `2026-03-${String(i + 1).padStart(2, "0")}`)),
  post("in-drift", ["drift"], "2026-02-01"),
  post("in-cloud-cost", ["cloud-cost"], "2026-02-02"),
];
const project = (slug: string) => ({ contentId: `id-${slug}`, slug, href: `/projects/${slug}/`, title: slug, problem: "A problem.", themes: [], minutesRead: 1 });
const PROJECTS = ["every-part", "minimal"].map(project);
const page = (path: string) => ({ id: `db${path}`, contentId: `id-${path}`, path, template: "default", title: path, description: "d", intro: {}, content: [], contentAfter: [], isPreview: false });
const PAGES = ["/", "/about/", "/contact/", "/work-with-me/", "/privacy/fixture-app/"].map(page);

async function locations(origin = PRODUCTION): Promise<string[]> {
  const { xml } = await getSitemap(origin);
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
}
const paths = async (origin = PRODUCTION) => (await locations(origin)).map((loc) => loc.replace(origin, ""));

beforeEach(() => {
  readSitemapExclusions.mockReset().mockResolvedValue([]);
  getPublishedPosts.mockReset().mockResolvedValue({ posts: POSTS, cacheHint: { tags: ["posts"] } });
  getPublishedProjects.mockReset().mockResolvedValue({ projects: PROJECTS, cacheHint: { tags: ["projects"] } });
  getPublishedPages.mockReset().mockResolvedValue({ pages: PAGES, cacheHint: { tags: ["pages"] } });
  readTopicTerms.mockReset().mockResolvedValue({
    terms: [...TODAY_TOPIC_TERMS, { slug: "cloud-cost", label: "Cloud cost" }],
    cacheHint: { tags: ["emdash:taxonomy:category"] },
  });
  getTaxonomyTerms.mockReset().mockResolvedValue([
    { id: "t1", name: "agentic-ai", slug: "agentic-ai", label: "Agentic AI", count: 13 },
    { id: "t2", name: "cloud-cost", slug: "cloud-cost", label: "Cloud cost", count: 1 },
  ]);
});

describe("getSitemap addresses (G9)", () => {
  it("lists every published page at its path, including nested ones", async () => {
    const found = await paths();
    for (const address of ["/", "/about/", "/contact/", "/work-with-me/", "/privacy/fixture-app/"]) expect(found, address).toContain(address);
  });

  it("lists the writing listings with every page number, each series and topic, and every post", async () => {
    const found = await paths();
    for (const address of ["/writing/", "/writing/all/", "/writing/all/2/", "/writing/drift/", "/writing/topics/agentic-ai/", "/writing/topics/agentic-ai/2/", "/writing/topics/cloud-cost/"]) {
      expect(found, address).toContain(address);
    }
    expect(found).not.toContain("/writing/all/1/");
    expect(found).not.toContain("/writing/all/3/");
    expect(found).not.toContain("/writing/topics/cloud-cost/2/");
    for (const { slug } of POSTS) expect(found, slug).toContain(`/writing/${slug}/`);
  });

  it("leaves out a series and a plain topic that have no term, and lists them when they do", async () => {
    const without = (...slugs: string[]) => ({ terms: [...TODAY_TOPIC_TERMS, { slug: "cloud-cost", label: "Cloud cost" }].filter((term) => !slugs.includes(term.slug)), cacheHint: { tags: [] } });
    readTopicTerms.mockResolvedValue(without("drift", "healthtech-leadership", "cloud-cost"));
    const found = await paths();
    for (const address of ["/writing/drift/", "/writing/topics/healthtech-leadership/", "/writing/topics/cloud-cost/"]) expect(found, address).not.toContain(address);
    expect(found).toContain("/writing/topics/agentic-ai/");
    readTopicTerms.mockResolvedValue(without());
    const listed = await paths();
    for (const address of ["/writing/drift/", "/writing/topics/healthtech-leadership/", "/writing/topics/cloud-cost/"]) expect(listed, address).toContain(address);
  });

  it("lists a plain topic page for a term with no post, and none for a series' topic address", async () => {
    readTopicTerms.mockResolvedValue({ terms: [...TODAY_TOPIC_TERMS, { slug: "fixture-empty", label: "Empty" }], cacheHint: { tags: [] } });
    const found = await paths();
    expect(found).toContain("/writing/topics/fixture-empty/");
    expect(found).toContain("/writing/topics/healthtech-leadership/");
    expect(found).not.toContain("/writing/topics/drift/");
  });

  it("carries the category term tag in its cache hint and throws when the term read rejects", async () => {
    expect((await getSitemap(PRODUCTION)).cacheHint.tags).toContain("emdash:taxonomy:category");
    readTopicTerms.mockRejectedValue(new Error("terms: D1 is unavailable"));
    await expect(getSitemap(PRODUCTION)).rejects.toThrow("terms: D1 is unavailable");
  });

  it("does not list a series' second page when its posts fit on one page", async () => {
    const found = await paths();
    expect(found).toContain("/writing/drift/");
    expect(found).not.toContain("/writing/drift/2/");
  });

  it("lists /projects/ with each published project, and /interactive/wayfinder/", async () => {
    const found = await paths();
    expect(found).toContain("/projects/");
    for (const { slug } of PROJECTS) expect(found, slug).toContain(`/projects/${slug}/`);
    expect(found).toContain("/interactive/wayfinder/");
  });

  it("lists /projects/ even when no project is published", async () => {
    getPublishedProjects.mockResolvedValue({ projects: [], cacheHint: {} });
    expect((await paths()).filter((address) => address.startsWith("/projects/"))).toEqual(["/projects/"]);
  });

  it("never lists the 404, the 500, a preview address, a sitemap or the admin", async () => {
    const found = await paths();
    for (const address of ["/404/", "/500/", "/sitemap.xml", "/robots.txt"]) expect(found, address).not.toContain(address);
    expect(found.some((address) => address.includes("?") || address.startsWith("/pages/") || address.startsWith("/_emdash"))).toBe(false);
  });

  it("leaves out a page whose first segment is reserved (a path a code route owns)", async () => {
    getPublishedPages.mockResolvedValue({ pages: [...PAGES, page("/writing/about-writing/"), page("/projects/old/"), page("/pages/x/"), page("/interactive/y/")], cacheHint: {} });
    const found = await paths();
    for (const address of ["/writing/about-writing/", "/projects/old/", "/pages/x/", "/interactive/y/"]) expect(found, address).not.toContain(address);
    expect(found).toContain("/about/");
  });

  it("leaves out a page whose address equals a redirect source, with and without the trailing slash", async () => {
    const sources = REDIRECT_LINES.map((line) => line.source).filter((source) => !source.includes("*") && !source.startsWith("/writing/") && !source.startsWith("/projects/"));
    expect(sources.length).toBeGreaterThan(0);
    const clashing = sources.map((source) => page(`${source.replace(/\/$/, "")}/`));
    getPublishedPages.mockResolvedValue({ pages: [...PAGES, ...clashing], cacheHint: {} });
    const found = await paths();
    for (const { path } of clashing) expect(found, path).not.toContain(path);
    expect(found).toContain("/about/");
  });

  it("holds addresses only, once each, in one urlset", async () => {
    const { xml } = await getSitemap(PRODUCTION);
    expect(xml).not.toMatch(/<(lastmod|changefreq|priority)>/);
    expect(xml.match(/<urlset\b/g)).toHaveLength(1);
    expect(xml).not.toContain("<sitemapindex");
    const found = await locations();
    expect(found.length).toBeGreaterThan(10);
    expect(new Set(found).size).toBe(found.length);
  });

  it("is absolute on the production origin on production and on the served host elsewhere", async () => {
    for (const origin of [PRODUCTION, PREVIEW]) {
      const found = await locations(origin);
      expect(found.length).toBeGreaterThan(10);
      for (const loc of found) expect(loc.startsWith(`${origin}/`), loc).toBe(true);
    }
  });

  it("names the pages, posts and projects collections in its cache hint (GC3)", async () => {
    const { cacheHint } = await getSitemap(PRODUCTION);
    expect([...(cacheHint.tags ?? [])].sort()).toEqual(expect.arrayContaining(["pages", "posts", "projects"]));
  });

  it.each([
    ["pages", () => getPublishedPages],
    ["posts", () => getPublishedPosts],
    ["projects", () => getPublishedProjects],
  ])("throws when the %s read fails: never a short list", async (name, reader) => {
    reader().mockRejectedValue(new Error(`${name}: D1 is unavailable`));
    await expect(getSitemap(PRODUCTION)).rejects.toThrow(`${name}: D1 is unavailable`);
  });
});

// Spec 058, FR-009 to FR-012, FR-022: the SEO panel's noindex and canonical decide whether an entry is listed.
describe("getSitemap panel exclusions", () => {
  const row = (collection: string, contentId: string, extra: { canonical?: string; noIndex?: boolean } = {}) => ({ collection, contentId, noIndex: false, ...extra });

  it("leaves out a noindex entry of each collection and keeps its listings and the rest", async () => {
    readSitemapExclusions.mockResolvedValue([row("posts", "id-p3", { noIndex: true }), row("pages", "id-/about/", { noIndex: true }), row("projects", "id-minimal", { noIndex: true })]);
    const found = await paths();
    for (const address of ["/writing/p3/", "/about/", "/projects/minimal/"]) expect(found, address).not.toContain(address);
    for (const address of ["/writing/p4/", "/contact/", "/projects/every-part/", "/writing/all/2/", "/writing/topics/agentic-ai/2/"]) expect(found, address).toContain(address);
  });

  it("leaves out an entry whose canonical names another address on the site or another host", async () => {
    readSitemapExclusions.mockResolvedValue([
      row("posts", "id-p1", { canonical: "/writing/p2/" }),
      row("posts", "id-p2", { canonical: "https://example.com/p2/" }),
      row("projects", "id-minimal", { canonical: `${PRODUCTION}/projects/every-part/` }),
    ]);
    const found = await paths();
    for (const address of ["/writing/p1/", "/writing/p2/", "/projects/minimal/"]) expect(found, address).not.toContain(address);
  });

  it("keeps an entry whose canonical names its own address, in any written form", async () => {
    readSitemapExclusions.mockResolvedValue([
      row("pages", "id-/about/", { canonical: "/about/" }),
      row("posts", "id-p1", { canonical: "/writing/p1" }),
      row("projects", "id-minimal", { canonical: `${PRODUCTION}/projects/minimal/` }),
    ]);
    const found = await paths();
    for (const address of ["/about/", "/writing/p1/", "/projects/minimal/"]) expect(found, address).toContain(address);
  });

  it("keeps an entry whose canonical is empty and one with no row", async () => {
    readSitemapExclusions.mockResolvedValue([row("posts", "id-p1", { canonical: "  " })]);
    const found = await paths();
    expect(found).toContain("/writing/p1/");
    expect(found).toContain("/writing/p2/");
  });

  it("matches rows by collection as well as content id", async () => {
    readSitemapExclusions.mockResolvedValue([row("pages", "id-p3", { noIndex: true })]);
    expect(await paths()).toContain("/writing/p3/");
  });

  it("reads the panel table once per render", async () => {
    await getSitemap(PRODUCTION);
    expect(readSitemapExclusions).toHaveBeenCalledTimes(1);
  });

  it("throws when the panel read fails: never a list that includes what should be left out", async () => {
    readSitemapExclusions.mockRejectedValue(new Error("seo: D1 is unavailable"));
    await expect(getSitemap(PRODUCTION)).rejects.toThrow("seo: D1 is unavailable");
  });

  it("still names pages, posts and projects in its cache hint", async () => {
    const { cacheHint } = await getSitemap(PRODUCTION);
    expect([...(cacheHint.tags ?? [])].sort()).toEqual(expect.arrayContaining(["pages", "posts", "projects"]));
  });
});
