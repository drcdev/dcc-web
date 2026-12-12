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

const { readTopicTerms, getPublishedPosts, getPublishedProjects, getNow, getReadingPaths, getCareerTimeline, pageTemplate } = vi.hoisted(() => ({
  readTopicTerms: vi.fn(),
  getPublishedPosts: vi.fn(),
  getPublishedProjects: vi.fn(),
  getNow: vi.fn(),
  getReadingPaths: vi.fn(),
  getCareerTimeline: vi.fn(),
  pageTemplate: { current: "home" as "home" | "about" },
}));
vi.mock("emdash/runtime", () => ({ getDb: vi.fn() }));
vi.mock("../../../src/lib/cms/posts.ts", () => ({ getPublishedPosts }));
vi.mock("../../../src/lib/cms/projects.ts", () => ({ getPublishedProjects }));
vi.mock("../../../src/lib/cms/topic-terms.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readTopicTerms,
}));
vi.mock("../../../src/lib/cms/now.ts", () => ({ getNow }));
vi.mock("../../../src/lib/cms/reading-paths.ts", () => ({ getReadingPaths }));
vi.mock("../../../src/lib/cms/career.ts", () => ({ getCareerTimeline }));
vi.mock("../../../src/lib/cms/redirects.ts", () => ({ readPostRedirects: vi.fn().mockResolvedValue([]) }));
vi.mock("../../../src/lib/cms/navigation.ts", () => ({ getSiteNavigation: async () => ({
    navigation: { header: [{ label: "Home", href: "/", external: false }], footer: [] },
    cacheHint: { tags: ["emdash:menu:header", "emdash:menu:footer", "pages"] },
  }) }));
vi.mock("../../../src/lib/cms/pages.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getPageByPath: async () => ({
    page: {
      id: "01HOME",
      path: pageTemplate.current === "home" ? "/" : "/about/",
      template: pageTemplate.current,
      title: pageTemplate.current === "home" ? "Home" : "About",
      description: "The home page.",
      intro: {},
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

const ok = {
  now: { now: null, cacheHint: { tags: ["now"] } },
  paths: { paths: [], cacheHint: { tags: ["reading_paths"] } },
  career: { timeline: { steps: [], categories: [] }, cacheHint: { tags: ["career_steps"] } },
};

/** Draws the catch-all route for the home page or About with every reader healthy except the one the case breaks. */
async function draw(template: "home" | "about", broken: "projects" | "now" | "reading_paths" | "career_steps" | "topic_terms") {
  pageTemplate.current = template;
  getPublishedPosts.mockReset().mockResolvedValue({ posts: [], cacheHint: { tags: ["posts"] } });
  getPublishedProjects.mockReset().mockResolvedValue({ projects: [], cacheHint: { tags: ["projects"] } });
  readTopicTerms.mockReset().mockResolvedValue({ terms: [], cacheHint: { tags: [] } });
  getNow.mockReset().mockResolvedValue(ok.now);
  getReadingPaths.mockReset().mockResolvedValue(ok.paths);
  getCareerTimeline.mockReset().mockResolvedValue(ok.career);
  const failure = new Error("database unavailable: secret detail");
  if (broken === "projects") {
    // Start here is the section that reads the projects (for a project item), through the reading path reader.
    getPublishedProjects.mockRejectedValue(failure);
    getReadingPaths.mockImplementation(() => getPublishedProjects().then(() => ok.paths));
  }
  if (broken === "topic_terms") readTopicTerms.mockRejectedValue(failure);
  if (broken === "now") getNow.mockRejectedValue(failure);
  if (broken === "reading_paths") getReadingPaths.mockRejectedValue(failure);
  if (broken === "career_steps") getCareerTimeline.mockRejectedValue(failure);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
  container.insertPageRoute("/500", ServerError);
  const path = template === "home" ? "/" : "/about/";
  // A draw that throws mid-render rejects here; report it as a plain status so the assertion below names it.
  const response = await container
    .renderToResponse(CatchAll, { request: new Request(`${ORIGIN}${path}`), params: { slug: template === "home" ? undefined : "about" } })
    .catch((error: unknown) => new Response(String(error), { status: 599 }));
  return { response, body: await response.text() };
}

describe.each([
  ["the home page when the project read fails", "home", "projects", "data-start-here"],
  ["the home page when the Now read fails (SC3)", "home", "now", "data-now"],
  ["the home page when the reading path read fails (SC3)", "home", "reading_paths", "data-start-here"],
  ["the home page when the topic term read fails (FR-009)", "home", "topic_terms", "data-recent-writing"],
  ["About when the career step read fails (SC3)", "about", "career_steps", "data-career"],
] as const)("%s", (_title, template, broken, marker) => {
  let response: Response;
  let body = "";
  beforeAll(async () => {
    ({ response, body } = await draw(template, broken));
  });

  it("answers the site's error page with status 500", () => {
    expect(response.status).toBe(500);
    expect(body).toContain("<h1");
    expect(body).not.toContain(marker);
  });

  it("is never cached: no-store and no Cache-Tag", () => {
    expect(response.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect(response.headers.get("Cache-Tag")).toBeNull();
  });

  it("does not put the cause in the response", () => {
    expect(body + [...response.headers.values()].join("\n")).not.toContain("secret detail");
  });
});
