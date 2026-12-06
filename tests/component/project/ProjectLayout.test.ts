// ProjectLayout's head: the sharing picture, its alt text, the description and the preview's noindex (slice 10,
// T082; FR-009, FR-008; projects-seeded contract PS9). The seeded server refuses `/_image` for the fixtures'
// host, so the address the layout builds is checked here.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { parseTransformParams } from "emdash/media/image-endpoint";
import ProjectLayout from "../../../src/layouts/ProjectLayout.astro";
import type { ProjectView } from "../../../src/lib/cms/projects.ts";
import { meta } from "../html.ts";

const ORIGIN = "https://example.test";
const picture = (extra: Record<string, unknown> = {}) =>
  ({ id: "media-share", src: `${ORIGIN}/_emdash/api/media/file/share.png`, alt: "A sharing picture", width: 1600, height: 900, ...extra }) as unknown as NonNullable<ProjectView["shareImage"]>;

const view = (extra: Partial<ProjectView> = {}): ProjectView => ({
  id: "entry-1",
  slug: "one",
  href: "/projects/one/",
  title: "Project one",
  problem: "The problem line of one.",
  description: "The description of one.",
  themes: [],
  buildLinks: {},
  content: [],
  minutesRead: 1,
  isPreview: false,
  ...extra,
});

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
});

const render = (project: ProjectView) =>
  container.renderToString(ProjectLayout, {
    partial: false,
    props: { project, navigation: { header: [{ label: "Projects", href: "/projects/", kind: "primary" }], footer: [] } },
    request: new Request(`${ORIGIN}${project.href}`),
  });
const content = (html: string, key: "name" | "property", value: string) => meta(html, key, value)[0]?.attrs.content;

describe("ProjectLayout sharing picture", () => {
  it("is the image endpoint's address for a 1200 px wide jpeg, the height following the picture's shape", async () => {
    const html = await render(view({ shareImage: picture() }));
    const image = content(html, "property", "og:image")!;
    expect(image).toMatch(/^https:\/\/example\.test\/_image\?/);
    const url = new URL(image);
    expect(url.searchParams.get("w")).toBe("1200");
    expect(url.searchParams.get("h")).toBe("675");
    // EmDash's endpoint sends the original for a format it does not list ("jpg" is not one).
    expect(url.searchParams.get("f")).toBe("jpeg");
    expect(parseTransformParams(url.searchParams).ok).toBe(true);
  });

  it("is the picture's alt text, else the project's title", async () => {
    expect(content(await render(view({ shareImage: picture() })), "property", "og:image:alt")).toBe("A sharing picture");
    expect(content(await render(view({ shareImage: picture({ alt: "" }) })), "property", "og:image:alt")).toBe("Project one");
  });

  it("keeps the site default for a project with no sharing picture or one with no stored size", async () => {
    for (const project of [view(), view({ shareImage: picture({ width: undefined, height: undefined }) })]) {
      expect(content(await render(project), "property", "og:image")).toBe(`${ORIGIN}/og-default.png`);
    }
  });
});

describe("ProjectLayout head", () => {
  it("uses the description field, else the problem line", async () => {
    expect(content(await render(view()), "name", "description")).toBe("The description of one.");
    expect(content(await render(view({ description: "" })), "name", "description")).toBe("The problem line of one.");
  });

});

// In the indexable (main) build a published story has no robots meta and a preview has noindex.
describe("ProjectLayout robots meta in a main build", () => {
  afterEach(() => {
    vi.doUnmock("astro:env/server");
    vi.resetModules();
  });

  async function renderMain(project: ProjectView) {
    vi.resetModules();
    vi.doMock("astro:env/server", () => ({ WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }));
    const { default: Layout } = await import("../../../src/layouts/ProjectLayout.astro");
    const main = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
    return main.renderToString(Layout, {
      partial: false,
      props: { project, navigation: { header: [], footer: [] } },
      request: new Request(`${ORIGIN}${project.href}`),
    });
  }

  it("is noindex on a preview only", async () => {
    expect(content(await renderMain(view({ isPreview: true })), "name", "robots")).toBe("noindex");
    expect(meta(await renderMain(view()), "name", "robots")).toHaveLength(0);
  });
});
