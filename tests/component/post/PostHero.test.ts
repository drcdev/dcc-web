// PostHero (FR-019, FR-052; slice 8 T040, FR-009, P4, P5): the feature image, full width, from the EmDash image
// value, loaded eagerly at high priority because it is the largest paint on the page. It is drawn at the post
// column's widths, so `sizes` names the column; width and height are the stored ones. Failing until Phase 7 (T043).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import PostHero from "../../../src/components/post/PostHero.astro";
import { byName } from "../html.ts";
import { imageValue } from "./fixtures.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create({ astroConfig: { site: "https://example.test" } });
});

const image = (alt: string, caption?: string) => ({ value: imageValue("hero"), alt, ...(caption ? { caption } : {}) });
const render = (props: Record<string, unknown>) =>
  container.renderToString(PostHero, { props, request: new Request("https://example.test/writing/hero/") });

describe("PostHero", () => {
  it("renders one image with alt text, stored size, eager loading and high priority", async () => {
    const html = await render({ image: image("A plain diagram") });
    const imgs = byName(html, "img");
    expect(imgs).toHaveLength(1);
    const img = imgs[0]!;
    expect(img.attrs.alt).toBe("A plain diagram");
    expect(img.attrs.width).toBe("1600");
    expect(img.attrs.height).toBe("900");
    expect(img.attrs.loading).toBe("eager");
    expect(img.attrs.fetchpriority).toBe("high");
  });

  it("names the post column in sizes, not the picture's own width (P4)", async () => {
    const [img] = byName(await render({ image: image("x") }), "img");
    expect(img!.attrs.sizes).toBe("(min-width: 1280px) 1280px, 100vw");
  });

  it("puts no quality parameter on any image candidate URL (FR-006)", async () => {
    const [img] = byName(await render({ image: image("x") }), "img");
    expect(`${img!.attrs.src} ${img!.attrs.srcset ?? ""}`).not.toMatch(/[?&]q=/);
  });

  it("draws a picture with empty alt text as alt=\"\" (P5, FR-013)", async () => {
    const [img] = byName(await render({ image: image("") }), "img");
    expect(img!.attrs.alt).toBe("");
    expect("alt" in img!.attrs).toBe(true);
  });

  it("is not wrapped in a link", async () => {
    expect(byName(await render({ image: image("x") }), "a")).toHaveLength(0);
  });

  it("renders a caption as a figure with a figcaption around the image (FR-023)", async () => {
    const html = await render({ image: image("A plain diagram", "A caption for the diagram.") });
    const figures = byName(html, "figure");
    expect(figures).toHaveLength(1);
    expect("data-post-hero" in figures[0]!.attrs).toBe(true);
    expect(html).toMatch(/<figure[^>]*data-post-hero[\s\S]*<img[\s\S]*<figcaption[^>]*>\s*A caption for the diagram\.\s*<\/figcaption>[\s\S]*<\/figure>/);
    const img = byName(html, "img")[0]!;
    expect(img.attrs.alt).toBe("A plain diagram");
    expect(img.attrs.loading).toBe("eager");
    expect(img.attrs.fetchpriority).toBe("high");
  });

  it("renders no figcaption without a caption", async () => {
    const html = await render({ image: image("x") });
    expect(byName(html, "figcaption")).toHaveLength(0);
    expect(html).toContain("data-post-hero");
  });
});
