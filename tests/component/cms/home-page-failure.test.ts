// The home page when the project read fails (slice 10, T080, rewritten for slice 9, T030; Edge Cases "The
// content database is unavailable", FR-002a, G7). The seeded server cannot make its database fail, so the
// failure answer is checked here, through the Container API with the readers stubbed. The home page is now the
// catch-all route drawing the `home` template from a `PageView`. Posts read well and projects throw; Start here
// is the section that reads the projects. The page must answer the site's error page (status 500, never cached,
// no cache tag) before anything is drawn, not throw inside the section after the response was tagged for the
// cache. It mocks the post and project readers and the page and menu readers, never `locals.emdash`.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it, vi } from "vitest";
import ServerError from "../../../src/pages/500.astro";

const { getPublishedPosts, getPublishedProjects } = vi.hoisted(() => ({ getPublishedPosts: vi.fn(), getPublishedProjects: vi.fn() }));
vi.mock("emdash/runtime", () => ({ getDb: vi.fn() }));
vi.mock("../../../src/lib/cms/posts.ts", () => ({ getPublishedPosts }));
vi.mock("../../../src/lib/cms/projects.ts", () => ({ getPublishedProjects }));
vi.mock("../../../src/lib/cms/redirects.ts", () => ({ readPostRedirects: vi.fn().mockResolvedValue([]) }));
// Content collections are not synced in a component test: one reading path that names a project.
vi.mock("astro:content", () => ({
  getCollection: async () => [
    {
      id: "path-one",
      filePath: "src/content/reading-paths/path-one.yaml",
      data: { title: "A path", description: "A path to read.", position: 1, items: [{ project: "any-project" }] },
    },
  ],
}));
vi.mock("../../../src/lib/cms/navigation.ts", () => ({ getSiteNavigation: async () => ({
    navigation: { header: [{ label: "Home", href: "/", external: false }], footer: [] },
    cacheHint: { tags: ["emdash:menu:header", "emdash:menu:footer", "pages"] },
  }) }));
vi.mock("../../../src/lib/cms/pages.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getPageByPath: async () => ({
    page: {
      id: "01HOME",
      path: "/",
      template: "home",
      title: "Home",
      description: "The home page.",
      intro: { name: "A name", links: [] },
      contactNote: [],
      content: [],
      contentAfter: [],
      isPreview: false,
    },
    cacheHint: { tags: ["pages", "01HOME"] },
  }),
  getPagePreview: async () => ({ page: null, cacheHint: { tags: [] } }),
}));

import CatchAll from "../../../src/pages/[...slug].astro";

const ORIGIN = "https://www.doncoleman.ca";

describe("the home page when the project read fails", () => {
  let response: Response;
  let body = "";
  beforeAll(async () => {
    getPublishedPosts.mockReset().mockResolvedValue({ posts: [], cacheHint: { tags: ["posts"] } });
    getPublishedProjects.mockReset().mockRejectedValue(new Error("database unavailable: secret detail"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
    container.insertPageRoute("/500", ServerError);
    // A draw that throws mid-render rejects here; report it as a plain status so the assertion below names it.
    response = await container.renderToResponse(CatchAll, { request: new Request(`${ORIGIN}/`), params: { slug: undefined } }).catch((error: unknown) => new Response(String(error), { status: 599 }));
    body = await response.text();
  });

  it("answers the site's error page with status 500", () => {
    expect(response.status).toBe(500);
    expect(body).toContain("<h1");
    expect(body).not.toContain("data-start-here");
  });

  it("is never cached: no-store and no Cache-Tag", () => {
    expect(response.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect(response.headers.get("Cache-Tag")).toBeNull();
  });

  it("does not put the cause in the response", () => {
    expect(body + [...response.headers.values()].join("\n")).not.toContain("secret detail");
  });
});
