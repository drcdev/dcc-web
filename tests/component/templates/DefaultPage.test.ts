// The default page template, src/layouts/templates/DefaultPage.astro (slice 9, T030; contracts/page-rendering.md
// T1, T5, T7, T10): title, feature picture, then the body, from a `PageView`. Markup only; the seeded request
// that shows a visitor the same is tests/e2e/pages-seeded.spec.ts.
import { beforeAll, describe, expect, it } from "vitest";
import DefaultPage from "../../../src/layouts/templates/DefaultPage.astro";
import { byName } from "../html.ts";
import { NAVIGATION, draw, pageView, paragraph, picture } from "./helpers.ts";

let published = "";
let preview = "";
let bare = "";

beforeAll(async () => {
  const page = pageView({
    title: "A default page",
    featureImage: picture("A stage", "From 2025") as never,
    content: [paragraph("First body paragraph."), paragraph("Second body paragraph.")] as never,
  });
  published = await draw(DefaultPage as never, { page, navigation: NAVIGATION });
  preview = await draw(DefaultPage as never, { page: { ...page, isPreview: true }, navigation: NAVIGATION });
  bare = await draw(DefaultPage as never, { page: pageView({ title: "Only a title" }), navigation: NAVIGATION });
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
});
