// Component tests for src/layouts/PageLayout.astro via Astro's Container API
// (contracts/page-rendering.md T1, T5, T7, T8; FR-013, FR-014, FR-015; US4 scenario 6). Slice 9 (T031): the layout
// takes a `PageView` and the menus (`MenuLink[]`), and `isPreview` replaces the `draft` flag that came from page
// files. A layout that cannot take these props yet throws while it draws; `render` reports that as no markup, so
// each case fails on what it expects to see.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { site } from "../../src/config/site.ts";
import PageLayout from "../../src/layouts/PageLayout.astro";
import { byName, tags } from "./html.ts";
import { NAVIGATION, draw, pageView, picture } from "./templates/helpers.ts";
import type { PageView } from "../../src/lib/cms/pages.ts";

const { panelImage } = vi.hoisted(() => ({ panelImage: vi.fn() }));
vi.mock("../../src/lib/cms/share-image.ts", () => ({ readPanelImage: panelImage }));

const render = (overrides: Partial<PageView> = {}, navigation = NAVIGATION) =>
  draw(PageLayout as never, { page: pageView({ title: "Workshops", ...overrides }), navigation }, "/workshops/");

describe("PageLayout title and body", () => {
  let html = "";
  beforeAll(async () => {
    html = await render();
  });

  it("renders exactly one <h1> with the title", () => {
    const h1s = byName(html, "h1");
    expect(h1s).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>\s*Workshops\s*<\/h1>/);
  });

  it("renders inside <main> as an <article> with the content section", () => {
    expect(byName(html, "article")).toHaveLength(1);
    const section = tags(html).find((t) => t.attrs.id === "content-section");
    expect(section).toBeDefined();
  });

  it("puts the slot content inside the content section", () => {
    const start = html.indexOf('id="content-section"');
    expect(html.indexOf("Slot body.", start)).toBeGreaterThan(start);
  });

  it("adds no share bar", () => {
    expect(html.toLowerCase()).not.toContain("share");
  });

  it("uses the title for the document title and the description for metadata", () => {
    expect(html).toContain("<title>Workshops · Don Coleman</title>");
    expect(html).toContain(`content="${site.defaultDescription}"`);
  });
});

describe("PageLayout feature image", () => {
  it("renders a figure with alt text and caption when set", async () => {
    const html = await render({ featureImage: picture("A stage", "From 2025") as never });
    const figures = byName(html, "figure");
    expect(figures).toHaveLength(1);
    const img = byName(html, "img");
    expect(img).toHaveLength(1);
    expect(img[0]!.attrs.alt).toBe("A stage");
    expect(html).toMatch(/<figcaption[^>]*>\s*From 2025\s*<\/figcaption>/);
  });

  it("renders no figure and no empty wrapper when absent", async () => {
    const html = await render();
    expect(byName(html, "figure")).toHaveLength(0);
    expect(byName(html, "img")).toHaveLength(0);
    // Only the title section and the content section sit in the article.
    const sections = byName(html, "section");
    expect(sections).toHaveLength(2);
  });
});

describe("PageLayout draft notice", () => {
  it("shows the notice inside the content section for a preview", async () => {
    const html = await render({ isPreview: true });
    const notice = tags(html).filter((t) => "data-draft-notice" in t.attrs);
    expect(notice).toHaveLength(1);
    expect(html.indexOf("data-draft-notice")).toBeGreaterThan(html.indexOf('id="content-section"'));
  });

  it("omits the notice otherwise", async () => {
    expect(await render({})).not.toContain("data-draft-notice");
    expect(await render({ isPreview: false })).not.toContain("data-draft-notice");
  });
});

describe("PageLayout navigation", () => {
  it("passes navigation to the header", async () => {
    const html = await render({}, { header: [{ label: "Only", href: "/only/", external: false }], footer: [] });
    const list = /<ul[^>]+id="primary-nav-list"[\s\S]*?<\/ul>/.exec(html)?.[0] ?? "";
    expect(list).toContain("Only");
    expect(list).not.toContain("Services");
  });
});

describe("PageLayout with an intro (home)", () => {
  it("replaces the title heading with the card and keeps one <h1>", async () => {
    const html = await render({
      template: "home",
      title: "Home",
      intro: { photo: picture("Don, smiling") as never, bio: "Bio" },
    });
    expect(byName(html, "h1")).toHaveLength(1);
    expect(html).toContain("bg-gradient-to-br");
    expect(html).not.toContain("text-5xl");
  });
});


// Spec 058 (FR-001 to FR-006, FR-008): the SEO panel draws the head; an empty panel changes nothing.
describe("PageLayout SEO panel", () => {
  const withPanel = (seo: Partial<PageView["seo"]>, extra: Partial<PageView> = {}) =>
    render({ seo: { noIndex: false, ...seo }, ...extra });
  const canonicalOf = (html: string) => html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
  const metaContent = (html: string, attr: string, value: string) =>
    html.match(new RegExp(`<meta ${attr}="${value}" content="([^"]*)"`))?.[1];

  beforeEach(() => panelImage.mockReset());

  it("draws the panel title and description, while the heading keeps the page's own title", async () => {
    const html = await withPanel({ title: "Panel title", description: "Panel description." });
    expect(html).toContain("<title>Panel title · Don Coleman</title>");
    expect(metaContent(html, "property", "og:title")).toBe("Panel title");
    expect(metaContent(html, "name", "description")).toBe("Panel description.");
    expect(html).toMatch(/<h1[^>]*>\s*Workshops\s*<\/h1>/);
  });

  it("lets the panel title replace the home page's site-name title, and leaves it alone otherwise", async () => {
    const home = { template: "home" as const, intro: {} };
    expect(await withPanel({}, home)).toContain("<title>Don Coleman</title>");
    expect(await withPanel({ title: "Hello" }, home)).toContain("<title>Hello · Don Coleman</title>");
  });

  it("draws the panel image with its alt text, and falls back when it is unusable", async () => {
    panelImage.mockResolvedValue({ src: "/_image?panel", alt: "Panel alt" });
    const used = await withPanel({ image: "p" });
    expect(metaContent(used, "property", "og:image")).toBe("https://www.doncoleman.ca/_image?panel");
    expect(metaContent(used, "property", "og:image:alt")).toBe("Panel alt");
    panelImage.mockResolvedValue(undefined);
    expect(metaContent(await withPanel({ image: "p" }), "property", "og:image")).toBe("https://www.doncoleman.ca/og-default.png");
  });

  it("keeps the site default image whatever an old share image holds when the panel image is missing or unusable (spec 061)", async () => {
    const old = { id: "s", src: "https://www.doncoleman.ca/s.png", alt: "Old", width: 1600, height: 900 };
    panelImage.mockResolvedValue(undefined);
    const html = await withPanel({ image: "p" }, { shareImage: old } as never);
    expect(metaContent(html, "property", "og:image")).toBe("https://www.doncoleman.ca/og-default.png");
  });

  it("keeps the page's own path as canonical unless the panel names one, and ignores one that cannot be read", async () => {
    expect(canonicalOf(await withPanel({}, { path: "/workshops/" }))).toBe("https://www.doncoleman.ca/workshops/");
    expect(canonicalOf(await withPanel({ canonical: "/elsewhere/" }, { path: "/workshops/" }))).toBe("https://www.doncoleman.ca/elsewhere/");
    expect(canonicalOf(await withPanel({ canonical: "http://" }, { path: "/workshops/" }))).toBe("https://www.doncoleman.ca/workshops/");
    // A signed preview is served at /pages/<id>/; its canonical is still the page's path.
    const preview = await withPanel({}, { path: "/workshops/", isPreview: true });
    expect(canonicalOf(preview)).toBe("https://www.doncoleman.ca/workshops/");
  });

  it("adds noindex for a panel noindex, and the panel never removes the preview noindex", async () => {
    expect(metaContent(await withPanel({ noIndex: true }), "name", "robots")).toBe("noindex");
    expect(metaContent(await withPanel({ noIndex: false }, { isPreview: true }), "name", "robots")).toBe("noindex");
    expect(metaContent(await withPanel({ noIndex: false }), "name", "robots")).toBeUndefined();
  });

  it("gives today's head for an empty panel", async () => {
    const html = await withPanel({});
    expect(html).toContain("<title>Workshops · Don Coleman</title>");
    expect(metaContent(html, "name", "description")).toBe(site.defaultDescription);
    expect(metaContent(html, "property", "og:image")).toBe("https://www.doncoleman.ca/og-default.png");
    expect(panelImage.mock.calls.every(([value]) => value === undefined)).toBe(true);
  });
});
