// Share (FR-028; research R10): plain LinkedIn and email links always, a hidden
// Share button at the end of the same row, and the post's own title and address.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import Share from "../../../src/components/post/Share.astro";
import { shareLinks } from "../../../src/lib/share.ts";
import { byName, classList, tags, textOf } from "../html.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create({ astroConfig: { site: "https://example.test" } });
});

const props = { title: "Tom & Jerry", href: "/writing/one/" };
const render = () => container.renderToString(Share, { props });

describe("Share", () => {
  it("is a data-share section with the h2 'Share this post'", async () => {
    const html = await render();
    const [section] = tags(html).filter((t) => "data-share" in t.attrs);
    expect(section).toBeDefined();
    expect(byName(html, "h2")).toHaveLength(1);
    expect(textOf(html, "h2")).toBe("Share this post");
  });

  it("always has plain links 'Share on LinkedIn' and 'Share by email' with the title and full address", async () => {
    const html = await render();
    const links = byName(html, "a");
    const expected = shareLinks("Tom & Jerry", "https://example.test/writing/one/");
    expect(links.map((a) => a.attrs.href)).toEqual([expected.linkedin, expected.email]);
    expect(html).toMatch(/>\s*Share on LinkedIn\s*</);
    expect(html).toMatch(/>\s*Share by email\s*</);
    expect(links.every((a) => !("hidden" in a.attrs))).toBe(true);
  });

  it("has a hidden Share button after the links, in the same row, carrying the title and address", async () => {
    const html = await render();
    const buttons = byName(html, "button");
    expect(buttons).toHaveLength(1);
    const button = buttons[0]!;
    expect(button.attrs.type).toBe("button");
    expect("hidden" in button.attrs).toBe(true);
    expect(html).toMatch(/<button[^>]*>\s*(?:<[^>]+>\s*)*Share\s*<\/button>/);
    expect(button.index).toBeGreaterThan(byName(html, "a").at(-1)!.index);
    const [section] = tags(html).filter((t) => "data-share" in t.attrs);
    expect(section!.attrs["data-share-title"]).toBe("Tom & Jerry");
    expect(section!.attrs["data-share-url"]).toBe("https://example.test/writing/one/");
    // Same row: links and button are siblings, not a list (a hidden item would leave an empty one).
    expect(byName(html, "ul")).toHaveLength(0);
    expect(button.index).toBeGreaterThan(html.indexOf("<h2"));
  });

  it("045 F4/F5: sits in the footer box as a divided part: no gradient, radius, side borders or top margin", async () => {
    const [section] = tags(await render()).filter((t) => "data-share" in t.attrs);
    const classes = classList(section!);
    for (const c of ["mt-6", "border-t", "border-dusk-200", "pt-6", "dark:border-dusk-700"]) expect(classes, c).toContain(c);
    for (const c of ["mt-8", "p-4", "rounded-lg", "border-rust-200", "bg-gradient-to-r", "dark:border-dusk-600"]) {
      expect(classes, c).not.toContain(c);
    }
    expect(classes.filter((c) => /^(dark:)?(from|to)-/.test(c))).toEqual([]);
  });
  it("045 F13: the links and the Share button carry the light and the dark focus ring colours", async () => {
    const html = await render();
    const controls = [...byName(html, "a"), ...byName(html, "button")];
    expect(controls).toHaveLength(3);
    for (const c of controls) {
      const classes = classList(c);
      expect(classes, "light ring").toContain("focus-visible:outline-rust-600");
      expect(classes, "dark ring").toContain("dark:focus-visible:outline-rust-300");
    }
  });
});

// Slice 8 (T041; FR-008a, FR-015): a draft preview is opened on a signed link, but the address it shares is the
// post's public one, with no preview token. This already holds (the address is built from `href` and the site
// origin, never from the request), so the test is a guard that the switch to EmDash keeps it.
describe("Share on a preview", () => {
  it("shares the public address, never the signed preview link", async () => {
    const html = await container.renderToString(Share, {
      props,
      request: new Request("https://example.test/writing/one/?_preview=signed-token"),
    });
    const [section] = tags(html).filter((t) => "data-share" in t.attrs);
    expect(section!.attrs["data-share-url"]).toBe("https://example.test/writing/one/");
    expect(html).not.toContain("signed-token");
    expect(html).not.toContain("_preview");
  });
});

