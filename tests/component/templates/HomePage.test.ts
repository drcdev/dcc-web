// The home template, src/layouts/templates/HomePage.astro (slice 9, T030; contracts/page-rendering.md T11):
// the intro card, then the body only when it holds text, then Now, Start here and Recent writing. The three
// sections read their own data, which is not this test's business, so each is a marker. Markup only; the seeded
// request is tests/e2e/pages-seeded.spec.ts (T11).
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/components/sections/Now.astro", async () => ({ default: (await import("./markers/Now.astro")).default }));
vi.mock("../../../src/components/sections/StartHere.astro", async () => ({ default: (await import("./markers/StartHere.astro")).default }));
vi.mock("../../../src/components/sections/RecentWriting.astro", async () => ({ default: (await import("./markers/RecentWriting.astro")).default }));

import HomePage from "../../../src/layouts/templates/HomePage.astro";
import { byName } from "../html.ts";
import { NAVIGATION, draw, pageView, paragraph, picture } from "./helpers.ts";

const intro = {
  photo: picture("A plain fixture photograph") as never,
  name: "Fixture Name",
  tagline: "A fixture tagline",
  bio: "A fixture biography.",
  links: [
    { label: "Read the writing", href: "/writing/" },
    { label: "Get in touch", href: "/contact/" },
  ],
};

let empty = "";
let withText = "";
let noText = "";
let withMenu = "";
let emptyMenu = "";

beforeAll(async () => {
  const base = pageView({ template: "home", title: "Home", intro });
  empty = await draw(HomePage as never, { page: base, navigation: NAVIGATION }, "/");
  withText = await draw(HomePage as never, { page: { ...base, content: [paragraph("A body under the card.")] as never }, navigation: NAVIGATION }, "/");
  // A body block with no text in it counts as no body.
  noText = await draw(
    HomePage as never,
    { page: { ...base, content: [{ _type: "block", _key: "e", style: "normal", markDefs: [], children: [{ _type: "span", _key: "s", text: "  ", marks: [] }] }] as never }, navigation: NAVIGATION },
    "/",
  );
  withMenu = await draw(
    HomePage as never,
    { page: base, navigation: { ...NAVIGATION, homeButtons: [{ label: "Menu one", href: "/one/", external: false }, { label: "Menu two", href: "/two/", external: false }] } },
    "/",
  );
  emptyMenu = await draw(HomePage as never, { page: base, navigation: { ...NAVIGATION, homeButtons: [] } }, "/");
});

describe("HomePage", () => {
  it("draws the home-buttons menu in the card instead of intro.links when it has usable links", () => {
    const main = withMenu.slice(withMenu.indexOf("<main"), withMenu.indexOf("</main>"));
    const hrefs = byName(main, "a").map((a) => a.attrs.href);
    expect(hrefs).toEqual(expect.arrayContaining(["/one/", "/two/"]));
    expect(hrefs.indexOf("/one/")).toBeLessThan(hrefs.indexOf("/two/"));
    expect(main).not.toContain("Read the writing");
    expect(main).not.toContain("Get in touch");
  });

  it("draws intro.links when homeButtons is absent or empty", () => {
    for (const html of [empty, emptyMenu]) {
      expect(html).toContain("Read the writing");
      expect(html).toContain("Get in touch");
    }
  });

  it("draws the intro name as the one h1, then the two buttons", () => {
    expect(byName(empty, "h1")).toHaveLength(1);
    expect(empty).toMatch(/<h1[^>]*>\s*Fixture Name\s*<\/h1>/);
    // Only the card's buttons: the header menu also links /writing/.
    const main = empty.slice(empty.indexOf("<main"), empty.indexOf("</main>"));
    expect(byName(main, "a").filter((a) => ["/writing/", "/contact/"].includes(a.attrs.href ?? "")).map((a) => a.attrs.href)).toEqual(["/writing/", "/contact/"]);
  });

  it("draws Now, Start here and Recent writing after the card, in that order", () => {
    const at = ["Fixture biography", "data-now", "data-start-here", "data-recent-writing"].map((needle) => empty.indexOf(needle === "Fixture biography" ? "A fixture biography." : needle));
    expect(at.every((n) => n >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("draws the body between the card and Now when it holds text", () => {
    const body = withText.indexOf("A body under the card.");
    expect(body).toBeGreaterThan(withText.indexOf("A fixture biography."));
    expect(body).toBeLessThan(withText.indexOf("data-now"));
  });

  it("draws nothing between the card and Now when the body is empty or holds no text", () => {
    for (const html of [empty, noText]) {
      // From the start of the content card (which carries the prose classes itself) to Now.
      const between = html.slice(html.indexOf('id="content-section"'), html.indexOf("data-now"));
      expect(between).toContain("content-section");
      expect(between).not.toContain("<p>A body");
      expect(between.replace(/^[^>]*>/, "")).not.toMatch(/prose/);
    }
  });
});
