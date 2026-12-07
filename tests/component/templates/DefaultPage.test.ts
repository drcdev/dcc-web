// The default page template, src/layouts/templates/DefaultPage.astro (slice 9, T030; contracts/page-rendering.md
// T1, T5, T7, T10): title, feature picture, then the body, from a `PageView`. Markup only; the seeded request
// that shows a visitor the same is tests/e2e/pages-seeded.spec.ts.
import { beforeAll, describe, expect, it } from "vitest";
import DefaultPage from "../../../src/layouts/templates/DefaultPage.astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import EntryBody from "../../../src/lib/cms/EntryBody.astro";
import { byName } from "../html.ts";
import { NAVIGATION, draw, pageView, paragraph, picture } from "./helpers.ts";

let published = "";
let preview = "";
let bare = "";
let sized = "";
let bodyPicture = "";

beforeAll(async () => {
  const page = pageView({
    title: "A default page",
    featureImage: picture("A stage", "From 2025") as never,
    content: [paragraph("First body paragraph."), paragraph("Second body paragraph.")] as never,
  });
  published = await draw(DefaultPage as never, { page, navigation: NAVIGATION });
  preview = await draw(DefaultPage as never, { page: { ...page, isPreview: true }, navigation: NAVIGATION });
  bare = await draw(DefaultPage as never, { page: pageView({ title: "Only a title" }), navigation: NAVIGATION });
  // A feature picture with a stored size goes through the image endpoint (the seeded fixture pictures have none, and
  // 4322 refuses resized addresses), so only a component shows its width and height (FR-008, contract T5).
  const stored = { ...picture("A square stage"), src: "https://example.test/_emdash/api/media/file/stage.png", width: 1200, height: 1200 };
  sized = await draw(DefaultPage as never, { page: pageView({ title: "Sized", featureImage: stored as never }), navigation: NAVIGATION });
  const container = await AstroContainer.create();
  bodyPicture = await container.renderToString(EntryBody, {
    props: {
      content: [
        { _type: "image", _key: "bp", alt: "A body picture", width: 2000, height: 1000, asset: { _ref: "m1", url: "https://example.test/_emdash/api/media/file/body.png" } },
      ],
    },
  });
});

describe("DefaultPage", () => {
  it("draws one h1, the page title, first in main", () => {
    expect(byName(published, "h1")).toHaveLength(1);
    const main = published.slice(published.indexOf("<main"), published.indexOf("</main>"));
    expect(main).toMatch(/<h1[^>]*>\s*A default page\s*<\/h1>/);
    expect(main.search(/<h[1-6]\b/)).toBe(main.indexOf("<h1"));
  });

  it("draws the feature picture with its alt text and caption before the body", () => {
    const [img] = byName(published, "img");
    expect(img!.attrs.alt).toBe("A stage");
    expect(img!.attrs.loading).toBe("eager");
    expect(published).toMatch(/<figcaption[^>]*>\s*From 2025\s*<\/figcaption>/);
    expect(published.indexOf("<figure")).toBeLessThan(published.indexOf("First body paragraph."));
  });

  it("draws the body paragraphs in order", () => {
    expect(published.indexOf("First body paragraph.")).toBeGreaterThan(-1);
    expect(published.indexOf("Second body paragraph.")).toBeGreaterThan(published.indexOf("First body paragraph."));
  });

  it("draws no draft notice for a published page and one for a preview", () => {
    expect(published).not.toContain("data-draft-notice");
    expect(preview.match(/data-draft-notice/g)).toHaveLength(1);
  });

  it("draws no figure when the page has no feature picture", () => {
    expect(byName(bare, "h1")).toHaveLength(1);
    expect(byName(bare, "figure")).toHaveLength(0);
    expect(byName(bare, "img")).toHaveLength(0);
  });

  it("a feature picture with a stored size draws its width and height and is eager (FR-008, T5)", () => {
    const [img] = byName(sized, "img");
    expect(img!.attrs.width, "width").toBe("1200");
    expect(img!.attrs.height, "height").toBe("1200");
    expect(img!.attrs.loading).toBe("eager");
  });

  it("a body image block has width, height and lazy loading (FR-008, T5)", () => {
    const [img] = byName(bodyPicture, "img");
    expect(img!.attrs.width).toBe("1280");
    expect(img!.attrs.height).toBe("640");
    expect(img!.attrs.loading).toBe("lazy");
    // `sizes` is written only on the image-service path, which the Container API does not have (see
    // tests/component/post/EntryBody.test.ts), so it cannot be asserted at this layer.
  });
});
