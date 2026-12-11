// ProjectLayout's head: the sharing picture, its alt text, the description and the preview's noindex (slice 10,
// T082; FR-009, FR-008; projects-seeded contract PS9). The seeded server refuses `/_image` for the fixtures'
// host, so the address the layout builds is checked here.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import ProjectLayout from "../../../src/layouts/ProjectLayout.astro";
import type { ProjectView } from "../../../src/lib/cms/projects.ts";
import { meta } from "../html.ts";

const { panelImage } = vi.hoisted(() => ({ panelImage: vi.fn() }));
vi.mock("../../../src/lib/cms/share-image.ts", () => ({ readPanelImage: panelImage }));

const ORIGIN = "https://example.test";
const picture = (extra: Record<string, unknown> = {}) =>
  ({ id: "media-share", src: `${ORIGIN}/_emdash/api/media/file/share.png`, alt: "A sharing picture", width: 1600, height: 900, ...extra }) as never;

const view = (extra: Partial<ProjectView> = {}): ProjectView => ({
  id: "entry-1",
  slug: "one",
  href: "/projects/one/",
  title: "Project one",
  problem: "The problem line of one.",
  themes: [],
  buildLinks: {},
  content: [],
  minutesRead: 1,
  isPreview: false,
  seo: { noIndex: false },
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

describe("ProjectLayout head", () => {
  it("uses the problem line for the description", async () => {
    expect(content(await render(view()), "name", "description")).toBe("The problem line of one.");
  });

  it("keeps the site default image whatever an old share image holds (spec 061)", async () => {
    expect(content(await render(view({ shareImage: picture() } as never)), "property", "og:image")).toBe(`${ORIGIN}/og-default.png`);
  });
});

// A published story has no robots meta and a preview has noindex.
describe("ProjectLayout robots meta", () => {
  it("is noindex on a preview only", async () => {
    expect(content(await render(view({ isPreview: true })), "name", "robots")).toBe("noindex");
    expect(meta(await render(view()), "name", "robots")).toHaveLength(0);
  });
});


// Spec 058 (FR-001 to FR-006, FR-008): the SEO panel draws the head; an empty panel changes nothing.
describe("ProjectLayout SEO panel", () => {
  const withPanel = (seo: Partial<ProjectView["seo"]>, extra: Partial<ProjectView> = {}) =>
    render(view({ seo: { noIndex: false, ...seo }, ...extra }));
  const canonicalOf = (html: string) => html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];

  beforeEach(() => panelImage.mockReset());

  it("draws the panel title and description, while the heading keeps the project's own title", async () => {
    const html = await withPanel({ title: "Panel title", description: "Panel description." });
    expect(html).toContain("<title>Panel title · Don Coleman</title>");
    expect(content(html, "property", "og:title")).toBe("Panel title");
    expect(content(html, "name", "description")).toBe("Panel description.");
    expect(html).toMatch(/<h1[^>]*>\s*Project one\s*<\/h1>/);
  });

  it("draws the panel image with its alt text, and falls back to the site default when it is unusable, whatever an old share image holds", async () => {
    panelImage.mockResolvedValue({ src: "/_image?panel", alt: "Panel alt" });
    const used = await withPanel({ image: "p" }, { shareImage: picture() } as never);
    expect(content(used, "property", "og:image")).toBe(`${ORIGIN}/_image?panel`);
    expect(content(used, "property", "og:image:alt")).toBe("Panel alt");
    panelImage.mockResolvedValue(undefined);
    const fallback = await withPanel({ image: "p" }, { shareImage: picture() } as never);
    expect(content(fallback, "property", "og:image")).toBe(`${ORIGIN}/og-default.png`);
  });

  it("names the panel canonical for the link and og:url, and keeps its own address for one that cannot be read", async () => {
    const html = await withPanel({ canonical: "https://other.test/x/" });
    expect(canonicalOf(html)).toBe("https://other.test/x/");
    expect(content(html, "property", "og:url")).toBe("https://other.test/x/");
    expect(canonicalOf(await withPanel({ canonical: "http://" }))).toBe(`${ORIGIN}/projects/one/`);
    expect(canonicalOf(await withPanel({}))).toBe(`${ORIGIN}/projects/one/`);
  });

  it("adds noindex for a panel noindex, and the panel never removes the preview noindex", async () => {
    expect(content(await withPanel({ noIndex: true }), "name", "robots")).toBe("noindex");
    expect(content(await withPanel({ noIndex: false }, { isPreview: true }), "name", "robots")).toBe("noindex");
  });

  it("gives today's head for an empty panel", async () => {
    const html = await withPanel({});
    expect(html).toContain("<title>Project one · Don Coleman</title>");
    expect(content(html, "name", "description")).toBe("The problem line of one.");
    expect(content(html, "property", "og:image")).toBe(`${ORIGIN}/og-default.png`);
    expect(panelImage.mock.calls.every(([value]) => value === undefined)).toBe(true);
  });
});
