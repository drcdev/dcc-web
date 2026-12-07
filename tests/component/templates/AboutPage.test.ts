// The About template, src/layouts/templates/AboutPage.astro (slice 9, T030; contracts/page-rendering.md T12):
// title, feature picture, the body, the career timeline, then the text after it, nothing after it when that
// text is empty. The timeline reads its own data, so it is a marker. Markup only; the seeded request is
// tests/e2e/pages-seeded.spec.ts (T12).
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/components/sections/CareerTimeline.astro", async () => ({ default: (await import("./markers/CareerTimeline.astro")).default }));

import AboutPage from "../../../src/layouts/templates/AboutPage.astro";
import { byName } from "../html.ts";
import { NAVIGATION, draw, pageView, paragraph, picture } from "./helpers.ts";

let full = "";
let short = "";
let sized = "";

beforeAll(async () => {
  const page = pageView({
    template: "about",
    title: "About",
    featureImage: picture("A portrait") as never,
    content: [paragraph("Before the timeline.")] as never,
    contentAfter: [paragraph("After the timeline.")] as never,
  });
  full = await draw(AboutPage as never, { page, navigation: NAVIGATION }, "/about/");
  short = await draw(AboutPage as never, { page: { ...page, contentAfter: [] }, navigation: NAVIGATION }, "/about/");
  const stored = { ...picture("A square portrait"), src: "https://example.test/_emdash/api/media/file/portrait.png", width: 1200, height: 1200 };
  sized = await draw(AboutPage as never, { page: { ...page, featureImage: stored as never }, navigation: NAVIGATION }, "/about/");
});

describe("AboutPage", () => {
  it("draws one h1, the feature picture, the text, the timeline, then the text after, in that order", () => {
    expect(byName(full, "h1")).toHaveLength(1);
    const at = ["<h1", "<figure", "Before the timeline.", "data-career", "After the timeline."].map((needle) => full.indexOf(needle));
    expect(at.every((n) => n >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("draws nothing after the timeline when the second text is empty", () => {
    expect(short).toContain("Before the timeline.");
    expect(short).toContain("data-career");
    const afterTimeline = short.slice(short.indexOf("data-career"), short.indexOf("</main>"));
    expect(afterTimeline).not.toContain("<p");
    expect(afterTimeline).not.toContain("After the timeline.");
  });

  it("a feature picture with a stored size draws its width and height and is eager (FR-008, T5)", () => {
    const [img] = byName(sized, "img");
    expect(img!.attrs.width, "width").toBe("1200");
    expect(img!.attrs.height, "height").toBe("1200");
    expect(img!.attrs.loading).toBe("eager");
  });
});
