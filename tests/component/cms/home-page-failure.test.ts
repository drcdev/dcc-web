// The home page when the project read fails (slice 10, T080; Edge Cases "The content database is unavailable",
// FR-002a). The seeded server cannot make its database fail, so the failure answer is checked here, through the
// Container API with the readers stubbed. Posts read well and projects throw; Start here is the section that
// reads the projects. The page must answer the site's error page (status 500, never cached, no cache tag)
// before anything is drawn, not throw inside the section after the response was tagged for the cache.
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
vi.mock("../../../src/lib/pages", () => ({
  getPages: async () => [{ id: "index", body: "", data: { title: "Home" } }],
  getNavigation: async () => ({ header: [{ label: "Home", href: "/", kind: "primary" }], footer: [] }),
}));
vi.mock("../../../src/components/page/PageEntry.astro", async () => ({ default: (await import("./StartHereEntry.astro")).default }));

import HomePage from "../../../src/pages/index.astro";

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
    response = await container.renderToResponse(HomePage, { request: new Request(`${ORIGIN}/`) }).catch((error: unknown) => new Response(String(error), { status: 599 }));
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
