// Updated for slice 8 (T039; contracts/post-rendering.md P1 to P6, P10; FR-010a, FR-013, FR-015): the post is
// the EmDash view (`CmsPostView`, src/lib/cms/posts.ts) and the body is its Portable Text `content`, drawn by
// EmDash's <PortableText> with the site's BlockTable, not a slot.
// PostLayout (contracts/blog-pages.md "Post"; FR-019 to FR-030, FR-047): hero,
// then the title card, then the article body, the views note and the head
// metadata. DOM order is hero first even though the card overlaps it visually.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parseTransformParams } from "emdash/media/image-endpoint";
import PostLayout from "../../../src/layouts/PostLayout.astro";
import { blog } from "../../../src/config/blog.ts";
import { topicLocals } from "../../helpers/topic-terms.ts";
import { byName, classList, meta, tags } from "../html.ts";
import { cmsView, cmsWithImage, heading, paragraph, tableNode } from "./fixtures.ts";
import type { CmsPostView } from "../../../src/lib/cms/posts.ts";

const { panelImage } = vi.hoisted(() => ({ panelImage: vi.fn() }));
vi.mock("../../../src/lib/cms/share-image.ts", () => ({ readPanelImage: panelImage }));

const viewWithImage = (slug: string, extra: Partial<CmsPostView> = {}) =>
  cmsView(slug, { featureImage: cmsWithImage(slug).featureImage, ...extra });

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create({ astroConfig: { site: "https://example.test" } });
});

const render = (post: CmsPostView, extra: Record<string, unknown> = {}) =>
  container.renderToString(PostLayout, {
    partial: false,
    props: { post, navigation: { header: [{ label: "Writing", href: "/writing/", kind: "primary" }], footer: [] }, ...extra },
    locals: topicLocals as unknown as App.Locals,
    request: new Request(`https://example.test${post.href}`),
  });

describe("PostLayout structure", () => {
  it("has one h1 with the title, one article and the eyebrow with the blog's name", async () => {
    const html = await render(cmsView("one"));
    expect(byName(html, "h1")).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>\s*Title of one\s*<\/h1>/);
    expect(byName(html, "article")).toHaveLength(1);
    const eyebrow = html.indexOf(blog.sectionName.replace("&", "&amp;"), html.indexOf("<article"));
    expect(eyebrow).toBeGreaterThan(html.indexOf("<article"));
    expect(eyebrow).toBeLessThan(html.indexOf("<h1"));
  });

  it("shows the summary and the Featured mark for a featured post only", async () => {
    const featured = await render(cmsView("one", { featured: true }));
    expect(featured).toContain("Summary of one.");
    expect(byName(featured, "span").filter((s) => "data-featured-mark" in s.attrs)).toHaveLength(1);
    const plain = await render(cmsView("one"));
    expect(plain).not.toContain("data-featured-mark");
  });

  it("puts the hero before the title card in the DOM when there is a feature image", async () => {
    const html = await render(viewWithImage("pic"));
    const imgs = byName(html, "img");
    expect(imgs[0]!.attrs.alt).toBe("Picture for pic");
    expect(imgs[0]!.attrs.fetchpriority).toBe("high");
    expect(html.indexOf("<img")).toBeLessThan(html.indexOf("<h1"));
  });

  it("keeps the caption inside the hero figure, before the title card and the body (FR-019, FR-023)", async () => {
    const post = cmsView("cap", { featureImage: { ...cmsWithImage("cap").featureImage!, caption: "Caption for cap." } });
    const html = await render(post);
    const figure = html.indexOf("<figure");
    const caption = html.indexOf("Caption for cap.");
    expect(figure).toBeGreaterThan(-1);
    expect(caption).toBeGreaterThan(figure);
    expect(caption).toBeLessThan(html.indexOf("</figure>"));
    expect(html.indexOf("</figure>")).toBeLessThan(html.indexOf("data-title-card"));
    expect(html.indexOf("data-title-card")).toBeLessThan(html.indexOf("Body text."));
  });

  it("has no image and no empty hero box without a feature image", async () => {
    const html = await render(cmsView("plain"));
    // The only image is the author card's photo, which comes last in the article.
    expect(byName(html, "img").filter((img) => img.index < html.indexOf("data-author-card"))).toHaveLength(0);
    expect(html).not.toContain("data-post-hero");
  });

  it("renders the meta (dates, reading time, topics) inside the title card, before the body", async () => {
    const html = await render(cmsView("one", { updated: new Date("2026-09-15") }));
    expect(html.indexOf("<time")).toBeGreaterThan(html.indexOf("<h1"));
    expect(html.indexOf("Body text.")).toBeGreaterThan(html.lastIndexOf("data-topic-pill"));
  });

  it("puts the views note after the body", async () => {
    const html = await render(cmsView("one"));
    const body = tags(html).find((t) => "data-post-body" in t.attrs);
    expect(body).toBeDefined();
    expect(html.indexOf("data-views-note")).toBeGreaterThan(html.indexOf("Body text."));
    expect(html).toContain(blog.viewsNote);
  });

  it("P3 draws the body from the post's Portable Text, headings and paragraphs in order", async () => {
    const html = await render(
      cmsView("one", { content: [paragraph("First paragraph."), heading("A section heading"), paragraph("Second paragraph.")] }),
    );
    const body = html.slice(html.indexOf("data-post-body"), html.indexOf("data-post-footer"));
    expect(body).toMatch(/<p[^>]*>\s*First paragraph\.\s*<\/p>/);
    expect(body).toMatch(/<h2[^>]*>\s*A section heading\s*<\/h2>/);
    expect(body.indexOf("First paragraph.")).toBeLessThan(body.indexOf("A section heading"));
    expect(body.indexOf("A section heading")).toBeLessThan(body.indexOf("Second paragraph."));
  });

  it("P2 leaves the title-extra slot unfilled: no assessment link in the title card", async () => {
    const html = await render(cmsView("one"));
    const card = html.slice(html.indexOf("data-title-card"), html.indexOf("data-post-body"));
    expect(card).not.toContain("/interactive/");
    expect(card).not.toMatch(/assessment/i);
  });
});

describe("PostLayout tables (P3, FR-010a)", () => {
  const withTables = () =>
    cmsView("tables", { content: [paragraph("Before."), tableNode("t1"), paragraph("Between."), tableNode("t2"), paragraph("After.")] });
  const regions = (html: string) => byName(html, "div").filter((d) => classList(d).includes("table-wrapper"));

  it("draws each table node through BlockTable, in a keyboard-reachable region", async () => {
    const found = regions(await render(withTables()));
    expect(found).toHaveLength(2);
    for (const region of found) {
      expect(region.attrs.role).toBe("region");
      expect(region.attrs.tabindex).toBe("0");
    }
  });

  it("names the regions Table 1 and Table 2 in body order", async () => {
    const html = await render(withTables());
    expect(regions(html).map((r) => r.attrs["aria-label"])).toEqual(["Table 1", "Table 2"]);
    expect(html.indexOf("t1A")).toBeLessThan(html.indexOf("Between."));
    expect(html.indexOf("Between.")).toBeLessThan(html.indexOf("t2A"));
  });

  it("marks the header cells and writes no style attribute in the body", async () => {
    const html = await render(withTables());
    expect(byName(html, "th")).toHaveLength(4);
    const body = html.slice(html.indexOf("data-post-body"), html.indexOf("data-post-footer"));
    expect(tags(body).filter((t) => "style" in t.attrs)).toEqual([]);
  });

  it("a body with no table has no region", async () => {
    expect(regions(await render(cmsView("plain")))).toHaveLength(0);
  });
});

describe("PostLayout pictures (P5, FR-013)", () => {
  it("draws a feature picture whose alt text is empty as alt=\"\", with no missing-alt attribute", async () => {
    const post = cmsView("noalt", { featureImage: { value: cmsWithImage("noalt").featureImage!.value, alt: "" } });
    const [hero] = byName(await render(post), "img");
    expect(hero!.attrs.alt).toBe("");
    expect("alt" in hero!.attrs).toBe(true);
  });

  it("draws no hero and no empty box for a post with no picture", async () => {
    const html = await render(cmsView("nopic"));
    expect(html).not.toContain("data-post-hero");
    expect(html).toContain("data-title-card");
  });
});

describe("PostLayout share and related (FR-028, FR-029)", () => {
  it("puts the share area after the views note, then the related posts, in the page", async () => {
    const html = await render(cmsView("one"), { related: [cmsView("two")] });
    expect(html.indexOf("data-share")).toBeGreaterThan(html.indexOf("data-views-note"));
    expect(html.indexOf("data-related")).toBeGreaterThan(html.indexOf("data-share"));
    expect(html).toContain("https://example.test/writing/one/");
  });

  it("leaves the related section out when there are no related posts", async () => {
    const html = await render(cmsView("one"));
    expect(html).toContain("data-share");
    expect(html).not.toContain("data-related");
  });
});

describe("PostLayout footer block (specs/045 rows F1 and F2)", () => {
  const cases: [string, CmsPostView, Record<string, unknown>][] = [
    ["a post without related posts or questions", cmsView("one"), {}],
    ["a post with related posts", cmsView("one"), { related: [cmsView("two")] }],
    ["a post with the questions panel", cmsView("one"), { questionHash: "ab".repeat(32) }],
    ["a draft post", cmsView("one", { draft: true }), { related: [cmsView("two")], questionHash: "ab".repeat(32) }],
  ];
  for (const [name, post, extra] of cases) {
    it(`F1/F2: one footer, last in the article, holding the card, note and share part, for ${name}`, async () => {
      const html = await render(post, extra);
      const starts = [...html.matchAll(/<div\b[^>]*data-post-footer/g)].map((m) => m.index!);
      expect(starts).toHaveLength(1);
      const footer = starts[0]!;
      const end = html.indexOf("</article>");
      expect(footer).toBeGreaterThan(html.indexOf("<article"));
      // Last element child of the article: the footer's own div closes right before </article>.
      expect(html.slice(footer, end).trimEnd().endsWith("</div>")).toBe(true);
      expect(html.slice(footer, end).split("<div").length).toBe(html.slice(footer, end).split("</div>").length);
      const inside = html.slice(footer, end);
      for (const marker of ["data-author-card", "data-views-note", "data-share"]) {
        const opening = new RegExp(`<[a-z]+\\b[^>]*\\s${marker}[\\s>=]`, "g");
        expect(inside.match(opening)?.length, marker).toBe(1);
        expect(html.match(opening)?.length, marker).toBe(1);
      }
      expect(inside.indexOf("data-author-card")).toBeLessThan(inside.indexOf("data-share "));
      expect(inside.indexOf("data-views-note")).toBeLessThan(inside.indexOf("data-share "));
      if (extra.related) expect(html.indexOf("data-related")).toBeGreaterThan(end);
    });
  }
});

describe("PostLayout views note widget (spec 067, FR-005)", () => {
  const viewsNote = [
    {
      _type: "block" as const,
      _key: "v1",
      style: "normal" as const,
      markDefs: [],
      children: [{ _type: "span" as const, _key: "v1a", text: "Widget views note text.", marks: [] as string[] }],
    },
  ];

  it("passes the viewsNote prop through the footer to the author card's note", async () => {
    const html = await render(cmsView("one"), { viewsNote });
    const card = html.slice(html.indexOf("data-author-card"), html.indexOf("data-share "));
    expect(card).toContain("Widget views note text.");
    expect(html).not.toContain(blog.viewsNote);
    expect(byName(html, "div").filter((d) => "data-views-note" in d.attrs)).toHaveLength(1);
  });

  it("draws the code text without a viewsNote prop", async () => {
    const html = await render(cmsView("one"));
    expect(html).toContain(blog.viewsNote);
    expect(byName(html, "p").filter((p) => "data-views-note" in p.attrs)).toHaveLength(1);
  });
});

describe("PostLayout draft (FR-032, FR-045)", () => {
  it("starts the title card with a Draft notice, before the eyebrow and the title", async () => {
    const html = await render(cmsView("d", { draft: true }));
    const notices = byName(html, "p").filter((p) => "data-draft-notice" in p.attrs);
    expect(notices).toHaveLength(1);
    expect(html).toMatch(
      /data-draft-notice[^>]*>\s*<strong[^>]*>Draft\.<\/strong>\s*This post is a draft and is not on the live site\./,
    );
    const card = html.indexOf("data-title-card");
    expect(html.indexOf("data-draft-notice")).toBeGreaterThan(card);
    expect(html.indexOf("data-draft-notice")).toBeLessThan(html.indexOf(blog.sectionName.replace("&", "&amp;"), card));
    expect(html.indexOf("data-draft-notice")).toBeLessThan(html.indexOf("<h1"));
  });

  it("has no Draft notice for a published post", async () => {
    expect(await render(cmsView("p"))).not.toContain("data-draft-notice");
  });

  it("asks search engines not to index a draft", async () => {
    const draft = await render(cmsView("d", { draft: true }));
    expect(meta(draft, "name", "robots")).toHaveLength(1);
    expect(meta(draft, "name", "robots")[0]!.attrs.content).toBe("noindex");
  });
});

describe("PostLayout preview (P10, FR-015, FR-008a)", () => {
  const preview = (extra: Record<string, unknown> = {}) =>
    container.renderToString(PostLayout, {
      partial: false,
      props: {
        post: cmsView("d", { draft: true, isPreview: true }),
        navigation: { header: [], footer: [] },
        questionHash: "ab".repeat(32),
        ...extra,
      },
      locals: topicLocals as unknown as App.Locals,
      request: new Request("https://example.test/writing/d/?_preview=signed-token"),
    });

  it("shows the draft notice in the title card and asks search engines not to index it", async () => {
    const html = await preview();
    expect(html).toContain("data-draft-notice");
    expect(html.indexOf("data-draft-notice")).toBeGreaterThan(html.indexOf("data-title-card"));
    expect(meta(html, "name", "robots")[0]!.attrs.content).toBe("noindex");
  });

  it("leaves out the questions panel, even when a hash is passed", async () => {
    const html = await preview();
    expect(html).not.toContain("data-questions");
    expect(html).not.toContain("/api/questions");
  });

  it("keeps the canonical link on the public address, with no preview token", async () => {
    const html = await preview();
    const canonical = byName(html, "link").find((l) => l.attrs.rel === "canonical")!;
    expect(canonical.attrs.href).toBe("https://example.test/writing/d/");
    expect(html).not.toContain("signed-token");
  });
});

describe("PostLayout head", () => {
  it("is an article with published and modified times", async () => {
    const html = await render(cmsView("one", { date: new Date("2026-08-27"), updated: new Date("2026-09-15") }));
    expect(meta(html, "property", "og:type")[0]!.attrs.content).toBe("article");
    expect(meta(html, "property", "article:published_time")[0]!.attrs.content).toBe("2026-08-27");
    expect(meta(html, "property", "article:modified_time")[0]!.attrs.content).toBe("2026-09-15");
  });

  it("has no modified time for a post that was never updated", async () => {
    expect(meta(await render(cmsView("one")), "property", "article:modified_time")).toHaveLength(0);
  });

  it("uses the post title with the site suffix, the summary as the description, and its own canonical address", async () => {
    const html = await render(cmsView("one"));
    expect(html).toContain("<title>Title of one · Don Coleman</title>");
    expect(meta(html, "name", "description")[0]!.attrs.content).toBe("Summary of one.");
    expect(byName(html, "link").find((l) => l.attrs.rel === "canonical")!.attrs.href).toBe(
      "https://example.test/writing/one/",
    );
  });

  it("uses the feature image for og:image with its alt text when a sharing image is passed", async () => {
    const html = await render(viewWithImage("pic"), { image: "/_astro/pic.png" });
    expect(meta(html, "property", "og:image")[0]!.attrs.content).toBe("https://example.test/_astro/pic.png");
    expect(meta(html, "property", "og:image:alt")[0]!.attrs.content).toBe("Picture for pic");
  });

  it("P6 shares a 1200 px wide JPEG of the feature picture through the image endpoint when no image is passed", async () => {
    const html = await render(viewWithImage("pic"));
    const image = meta(html, "property", "og:image")[0]!.attrs.content!;
    expect(image).toMatch(/^https:\/\/example\.test\/_image\?/);
    const url = new URL(image);
    expect(url.searchParams.get("w")).toBe("1200");
    // EmDash's image endpoint serves the original for a format it does not list ("jpg" is not one), so the
    // address must pass its own parser and name a JPEG.
    const parsed = parseTransformParams(url.searchParams);
    expect(parsed.ok).toBe(true);
    expect(url.searchParams.get("f")).toBe("jpeg");
    expect(meta(html, "property", "og:image:alt")[0]!.attrs.content).toBe("Picture for pic");
  });

  it("P6 falls back to the site default sharing image for a post with no feature picture", async () => {
    const html = await render(cmsView("nopic"));
    expect(meta(html, "property", "og:image")[0]!.attrs.content).toBe("https://example.test/og-default.png");
  });

  it("advertises the feed through the head slot", async () => {
    const html = await render(cmsView("one"));
    const feed = byName(html, "link").find((l) => l.attrs.type === "application/rss+xml");
    expect(feed!.attrs.rel).toBe("alternate");
    expect(feed!.attrs.title).toBe(blog.feedTitle);
    expect(feed!.attrs.href).toBe("https://example.test/writing/rss.xml");
  });
});

describe("PostLayout questions panel (specs/022 P01, P03)", () => {
  it("renders the panel once, after the title card and before the body", async () => {
    const html = await render(cmsView("one"), { questionHash: "ab".repeat(32) });
    expect(html.match(/data-questions(?=[\s>])/g)).toHaveLength(1);
    expect(html.indexOf("data-title-card")).toBeLessThan(html.indexOf("data-questions"));
    expect(html.indexOf("data-questions")).toBeLessThan(html.indexOf("data-post-body"));
    expect(html).toContain('data-slug="one"');
  });

  it("hands the panel the post's hash, which is the one the API checks (FR-017, P10)", async () => {
    const hash = "cd".repeat(32);
    const html = await render(cmsView("one"), { questionHash: hash });
    expect(html).toContain(`data-hash="${hash}"`);
  });

  it("leaves the panel out when the route gives no hash", async () => {
    expect(await render(cmsView("one"))).not.toContain("data-questions");
  });
});


// Spec 058 (FR-001 to FR-006, FR-008): the SEO panel draws the head; an empty panel changes nothing.
describe("PostLayout SEO panel", () => {
  const withPanel = (seo: Partial<CmsPostView["seo"]>, extra: Partial<CmsPostView> = {}) =>
    render(cmsView("one", { seo: { noIndex: false, ...seo }, ...extra }));
  const canonicalOf = (html: string) => byName(html, "link").find((l) => l.attrs.rel === "canonical")!.attrs.href;

  beforeEach(() => panelImage.mockReset());

  it("draws the panel title, with the suffix, while the heading keeps the post's own title", async () => {
    const html = await withPanel({ title: "Panel title" });
    expect(html).toContain("<title>Panel title · Don Coleman</title>");
    expect(meta(html, "property", "og:title")[0]!.attrs.content).toBe("Panel title");
    expect(html).toMatch(/<h1[^>]*>\s*Title of one\s*<\/h1>/);
  });

  it("draws the panel description before the summary", async () => {
    const html = await withPanel({ description: "Panel description." });
    expect(meta(html, "name", "description")[0]!.attrs.content).toBe("Panel description.");
    expect(meta(html, "property", "og:description")[0]!.attrs.content).toBe("Panel description.");
  });

  it("draws the panel image with its alt text, ahead of the feature picture", async () => {
    panelImage.mockResolvedValue({ src: "/_image?panel", alt: "Panel alt" });
    const html = await render(viewWithImage("pic", { seo: { noIndex: false, image: "/_emdash/api/media/file/p.png" } }));
    expect(panelImage).toHaveBeenCalledWith("/_emdash/api/media/file/p.png", expect.objectContaining({ title: "Title of pic" }));
    expect(meta(html, "property", "og:image")[0]!.attrs.content).toBe("https://example.test/_image?panel");
    expect(meta(html, "property", "og:image:alt")[0]!.attrs.content).toBe("Panel alt");
  });

  it("falls back to the feature picture when the panel image cannot be used", async () => {
    panelImage.mockResolvedValue(undefined);
    const html = await render(viewWithImage("pic", { seo: { noIndex: false, image: "gone" } }));
    expect(meta(html, "property", "og:image")[0]!.attrs.content).toMatch(/^https:\/\/example\.test\/_image\?/);
    expect(meta(html, "property", "og:image:alt")[0]!.attrs.content).toBe("Picture for pic");
  });

  it("names the panel canonical for the link and og:url", async () => {
    for (const canonical of ["/writing/elsewhere/", "https://other.test/x/"]) {
      const html = await withPanel({ canonical });
      const expected = new URL(canonical, "https://example.test").href;
      expect(canonicalOf(html)).toBe(expected);
      expect(meta(html, "property", "og:url")[0]!.attrs.content).toBe(expected);
    }
  });

  it("falls back to its own address for a canonical that cannot be read", async () => {
    expect(canonicalOf(await withPanel({ canonical: "http://" }))).toBe("https://example.test/writing/one/");
  });

  it("adds noindex for a panel noindex, and the panel never removes the draft or preview noindex", async () => {
    expect(meta(await withPanel({ noIndex: true }), "name", "robots")[0]!.attrs.content).toBe("noindex");
    expect(meta(await withPanel({ noIndex: false }), "name", "robots")).toHaveLength(0);
    expect(meta(await withPanel({ noIndex: false }, { draft: true }), "name", "robots")[0]!.attrs.content).toBe("noindex");
    expect(meta(await withPanel({ noIndex: false }, { isPreview: true }), "name", "robots")[0]!.attrs.content).toBe("noindex");
  });

  it("gives today's head for an empty panel", async () => {
    const html = await withPanel({});
    expect(html).toContain("<title>Title of one · Don Coleman</title>");
    expect(meta(html, "name", "description")[0]!.attrs.content).toBe("Summary of one.");
    expect(meta(html, "property", "og:image")[0]!.attrs.content).toBe("https://example.test/og-default.png");
    expect(panelImage.mock.calls.every(([value]) => value === undefined)).toBe(true);
  });
});
