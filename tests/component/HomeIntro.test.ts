// HomeIntro: the home page's introduction card (port of Flux
// layout-author-hero.hbs; contracts/page-dom.md "Home page"; FR-013, FR-016,
// FR-017).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import HomeIntro from "../../src/components/page/HomeIntro.astro";
import SiteFooter from "../../src/components/SiteFooter.astro";
import { byName, classList, focusable, tags, textOf, type Tag } from "./html.ts";

// Slice 9 (T030, contracts/page-rendering.md T11): the card takes the page's `intro` as `PageView` holds it:
// an optional photo, name and bio, and 0 to 2 links that already hold both a label and an address
// (`toPageView` drops half-filled pairs, tests/unit/cms/pages.test.ts). The card draws what it is given and
// nothing else, so a missing field leaves its element out.
const photo = { provider: "external", id: "fixture-photo", src: "https://example.test/photo.jpg", alt: "Don Coleman smiling, outdoors" };
const intro = {
  photo,
  name: "Don Coleman",
  bio: "A short bio about Don.",
  links: [{ label: "Work with Don", href: "/work-with-me/" }],
};

const secondaryLink = { label: "Read my writing", href: "/writing/" };

let html = "";
let both = "";
let bare = "";
let withTagline = "";
let sized = "";
let footer = "";

beforeAll(async () => {
  const container = await AstroContainer.create();
  // A card that cannot take this shape throws while it draws; report that as no markup, so each case below
  // fails on what it expects to see and not on the throw.
  const draw = (props: Record<string, unknown>) => container.renderToString(HomeIntro, { props: props as never }).catch(() => "");
  html = await draw({ intro });
  both = await draw({ intro: { ...intro, links: [...intro.links, secondaryLink] } });
  bare = await draw({ intro: { name: "Only a name", links: [] } });
  withTagline = await draw({ intro: { ...intro, tagline: "A stale tagline" } });
  // A photo with a stored size goes through Astro's image endpoint (the seeded fixture photo has none).
  sized = await draw({ intro: { ...intro, photo: { ...photo, src: "https://example.test/_emdash/api/media/file/photo.png", width: 1200, height: 1200 } } });
  footer = await container.renderToString(SiteFooter, { props: { navigation: [] }, request: new Request("https://example.test/") });
});

/** Plain text of the card in source order, tags stripped. */
function words(): string[] {
  return html
    .replace(/<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<[^>]+>/g, "\n")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

describe("HomeIntro structure", () => {
  it("renders the name as the only <h1>", () => {
    expect(byName(html, "h1")).toHaveLength(1);
    expect(textOf(html, "h1")).toBe("Don Coleman");
    expect(byName(html, "h2")).toHaveLength(0);
  });

  it("renders the photo with its alt text, eager and high priority", () => {
    const [img] = byName(html, "img");
    expect(img!.attrs.alt).toBe(photo.alt);
    expect(img!.attrs.loading).toBe("eager");
    expect(img!.attrs.fetchpriority).toBe("high");
  });

  // Ported from the removed pages.spec.ts "the photo is an optimised WebP loaded with high priority" (slice 9, T053):
  // the 4321 server refuses resized addresses (localhost is no allowed image host), so only the component shows it.
  it("draws a photo with a stored size as an optimised WebP, eager and high priority", () => {
    const [img] = byName(sized, "img");
    expect(img!.attrs.src).toMatch(/\.webp|f=webp/);
    // FR-008, contract T5: the stored 1200 by 1200 sets the drawn width and height (square, so equal).
    expect(Number(img!.attrs.width), "width").toBeGreaterThan(0);
    expect(img!.attrs.height, "height equals width for a square source").toBe(img!.attrs.width);
    expect(img!.attrs.loading).toBe("eager");
    expect(img!.attrs.fetchpriority).toBe("high");
  });

  it("renders the bio and no tagline line, even if one is passed", () => {
    expect(html).toContain(intro.bio);
    expect(withTagline).not.toContain("A stale tagline");
    expect(tags(withTagline).filter((t) => t.name === "p" && classList(t).includes("italic"))).toHaveLength(0);
  });

  it("adds no landmark and no region name", () => {
    for (const t of tags(html)) {
      expect(t.attrs.role, t.raw).toBeUndefined();
      expect(t.attrs["aria-label"], t.raw).toBeUndefined();
      expect(t.attrs["aria-labelledby"], t.raw).toBeUndefined();
    }
    for (const n of ["nav", "aside", "header", "footer", "main"]) expect(byName(html, n)).toHaveLength(0);
  });
});

describe("HomeIntro partial fields (T11, lost rule 7)", () => {
  it("draws only the name when nothing else is set: no photo, bio or button", () => {
    expect(textOf(bare, "h1")).toBe("Only a name");
    expect(byName(bare, "img")).toHaveLength(0);
    expect(tags(bare).filter((t) => t.name === "p")).toHaveLength(0);
    expect(byName(bare, "a").filter((a) => !a.attrs.href?.startsWith("https://"))).toHaveLength(0);
  });

  it("draws a link only from the pairs it is given, in order, the first filled and the second outlined", () => {
    const own = byName(both, "a").filter((a) => !a.attrs.href?.startsWith("https://"));
    expect(own.map((a) => a.attrs.href)).toEqual(["/work-with-me/", "/writing/"]);
  });
});

describe("HomeIntro links", () => {
  it("lists GitHub and LinkedIn with the footer's hrefs and accessible names", () => {
    expect(byName(html, "ul")).toHaveLength(1);
    expect(byName(html, "li")).toHaveLength(2);
    const links = byName(html, "a").filter((a) => a.attrs.href?.startsWith("https://"));
    const footerLinks = byName(footer, "a").filter((a) => a.attrs.href?.startsWith("https://"));
    expect(links.map((a) => a.attrs.href)).toEqual(footerLinks.map((a) => a.attrs.href));
    expect(html).toMatch(/sr-only[^>]*>\s*GitHub\s*</);
    expect(html).toMatch(/sr-only[^>]*>\s*LinkedIn\s*</);
  });

  it("links the call to action to /work-with-me/ and says nothing about Subscribe", () => {
    const cta = byName(html, "a").filter((a) => a.attrs.href === "/work-with-me/");
    expect(cta).toHaveLength(1);
    expect(html).toContain("Work with Don");
    expect(html.toLowerCase()).not.toContain("subscribe");
  });

  it("drops the Website, X and Bluesky links", () => {
    for (const name of ["Website", "Bluesky", "Twitter", "X (Twitter)"]) expect(html).not.toContain(name);
  });

  it("hides every icon from assistive technology", () => {
    const svgs = byName(html, "svg");
    expect(svgs.length).toBeGreaterThanOrEqual(2);
    for (const svg of svgs) expect(svg.attrs["aria-hidden"]).toBe("true");
  });

  it("makes only the links focusable, in order GitHub, LinkedIn, main, second call to action", () => {
    const hrefs = focusable(both).map((t) => `${t.name}:${t.attrs.href}`);
    expect(hrefs).toEqual([
      "a:https://github.com/drcdev",
      "a:https://www.linkedin.com/in/drcdev",
      "a:/work-with-me/",
      "a:/writing/",
    ]);
  });
});

describe("HomeIntro source order", () => {
  it("is photo, name, bio, GitHub, LinkedIn, main, second call to action", () => {
    const html = both;
    const at = [
      html.indexOf("<img"),
      html.indexOf("<h1"),
      html.indexOf(intro.bio),
      html.indexOf("https://github.com"),
      html.indexOf("https://www.linkedin.com"),
      html.indexOf('href="/work-with-me/"'),
      html.indexOf('href="/writing/"'),
    ];
    expect(at.every((n) => n >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(words().length).toBeGreaterThan(4);
  });
});

describe("HomeIntro second link", () => {
  // A missing link is an empty tag, so a case that expects it fails on its classes and not on a throw.
  const button = (h: string, href: string): Tag => byName(h, "a").find((a) => a.attrs.href === href) ?? { name: "a", attrs: {}, index: -1, raw: "" };

  it("renders the second link after the main", () => {
    expect(both.indexOf('href="/writing/"')).toBeGreaterThan(both.indexOf('href="/work-with-me/"'));
  });

  it("gives both a 44 px minimum, a real border and reduced-motion-safe transitions", () => {
    for (const href of ["/work-with-me/", "/writing/"]) {
      const c = classList(button(both, href));
      for (const k of ["min-h-11", "border", "motion-safe:transition-colors"]) expect(c, href).toContain(k);
    }
    expect(classList(button(both, "/work-with-me/"))).toContain("border-transparent");
  });

  it("puts the social list before the button group and names the link by its label", () => {
    expect(both.indexOf("<ul")).toBeLessThan(both.indexOf('href="/work-with-me/"'));
    expect(both).toMatch(/href="\/writing\/"[^>]*>\s*Read my writing\s*</);
    const second = button(both, "/writing/");
    expect(second.attrs["aria-label"]).toBeUndefined();
    expect(second.attrs.role).toBeUndefined();
  });

  it("renders exactly one button and no empty element with one link", () => {
    const buttons = byName(html, "a").filter((a) => !a.attrs.href?.startsWith("https://"));
    expect(buttons).toHaveLength(1);
    expect(html).not.toMatch(/<a[^>]*>\s*<\/a>/);
    expect(html).not.toContain("/writing/");
  });
});

// Spec 066 (FR-005, FR-012): the social links come in as a prop; omitted, the code links draw.
describe("HomeIntro social prop", () => {
  const hrefs = (out: string) => byName(out, "a").map((a) => a.attrs.href).filter((h) => h?.startsWith("https://github") || h?.includes("linkedin"));

  it("draws the given social links in the given order, with the icons from code", async () => {
    const container = await AstroContainer.create();
    const social = [
      { label: "GitHub", href: "https://github.com/other", kind: "social" as const },
      { label: "LinkedIn", href: "https://www.linkedin.com/in/other/", kind: "social" as const },
    ];
    const out = await container.renderToString(HomeIntro, { props: { intro, social } as never });
    expect(hrefs(out)).toEqual(["https://github.com/other", "https://www.linkedin.com/in/other/"]);
    expect(out).not.toContain("drcdev");
    expect(byName(out, "svg")).toHaveLength(2);
  });

  it("draws the code links when the prop is omitted", () => {
    expect(hrefs(html)).toEqual(["https://github.com/drcdev", "https://www.linkedin.com/in/drcdev"]);
  });
});
