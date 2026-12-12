// Component tests for src/components/SiteFooter.astro via Astro's Container API
// (contracts/shell-dom.md "Footer"; research R4, R15; FR-004, FR-008, FR-008a,
// FR-010a).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import SiteFooter from "../../src/components/SiteFooter.astro";
import type { MenuLink } from "../../src/lib/cms/navigation.ts";
import { byName, focusable, tags, textOf, type Tag } from "./html.ts";

// Slice 9 (T030): the footer takes `MenuLink[]` from EmDash's menu, not the old items with a `kind`.
const NAVIGATION: MenuLink[] = [
  { label: "Privacy policy", href: "/privacy-policy/", external: false },
  { label: "Terms of use", href: "/terms-of-use/", external: false },
  { label: "Technology", href: "/technology/", external: false },
];

const NOTE = [
  {
    _type: "block" as const,
    _key: "n1",
    style: "normal" as const,
    markDefs: [],
    children: [{ _type: "span" as const, _key: "n1s", text: "A note for the footer", marks: [] as string[] }],
  },
];

let html = "";
let emptyHtml = "";

beforeAll(async () => {
  const container = await AstroContainer.create();
  html = await container.renderToString(SiteFooter, {
    props: { navigation: [...NAVIGATION] },
    request: new Request("https://example.test/"),
  });
  emptyHtml = await container.renderToString(SiteFooter, {
    props: { navigation: [] },
    request: new Request("https://example.test/"),
  });
});

/** Text of the element that starts at `tag`, up to its matching close tag (non-nested use only). */
function innerText(tag: Tag): string {
  const start = tag.index + tag.raw.length;
  const end = html.indexOf(`</${tag.name}>`, start);
  return html
    .slice(start, end)
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function link(href: string): Tag {
  const found = byName(html, "a").filter((a) => a.attrs.href === href);
  expect(found, href).toHaveLength(1);
  return found[0]!;
}

describe("SiteFooter landmark", () => {
  it("renders exactly one <footer>", () => {
    expect(byName(html, "footer")).toHaveLength(1);
  });

  it("links the site name home", () => {
    const first = byName(html, "a")[0]!;
    expect(first.attrs.href).toBe("/");
    expect(innerText(first)).toBe("Don Coleman");
  });
});

describe("SiteFooter menu settings and an empty menu (GM4, GM6)", () => {
  it("ignores a menu item's target, title and class", async () => {
    const container = await AstroContainer.create();
    const odd = [{ label: "Odd", href: "/odd/", external: false, target: "_blank", titleAttr: "A title", cssClasses: "special" }];
    const out = await container.renderToString(SiteFooter, { props: { navigation: odd }, request: new Request("https://example.test/") });
    const a = byName(out, "a").find((t) => t.attrs.href === "/odd/")!;
    expect(a).toBeDefined();
    expect(a.attrs.target).toBeUndefined();
    expect(a.attrs.title).toBeUndefined();
    expect(a.raw).not.toContain("special");
  });

  it("with an empty menu draws no menu list but keeps the site name link and the social links", () => {
    const links = byName(emptyHtml, "a").map((a) => a.attrs.href);
    expect(links).toContain("/");
    expect(links.filter((href) => href?.startsWith("https://"))).toHaveLength(2);
    expect(links).not.toContain("/privacy-policy/");
  });

  it("is one contentinfo landmark with no nav landmark of its own", () => {
    expect(byName(html, "footer")).toHaveLength(1);
    expect(byName(html, "nav")).toHaveLength(0);
  });
});

describe("SiteFooter links", () => {
  it.each([
    ["/privacy-policy/", "Privacy policy"],
    ["/terms-of-use/", "Terms of use"],
    ["/technology/", "Technology"],
  ])("links to %s", (href, text) => {
    expect(innerText(link(href))).toBe(text);
  });

  it.each([
    ["https://github.com/drcdev", "GitHub"],
    ["https://www.linkedin.com/in/drcdev", "LinkedIn"],
  ])("links to %s named %s with a decorative icon", (href, name) => {
    const a = link(href);
    expect(a.attrs["aria-label"]).toBeUndefined();
    expect(innerText(a)).toBe(name);
    const end = html.indexOf("</a>", a.index);
    const svgs = byName(html, "svg").filter((s) => s.index > a.index && s.index < end);
    expect(svgs).toHaveLength(1);
    expect(svgs[0]!.attrs["aria-hidden"]).toBe("true");
  });

  it("puts the site links, then the theme switch, then the social links in source order", () => {
    const order = focusable(html).map((t) => (t.name === "button" ? "button" : t.attrs.href));
    expect(order).toEqual([
      "/",
      "/privacy-policy/",
      "/terms-of-use/",
      "/technology/",
      "button",
      "https://github.com/drcdev",
      "https://www.linkedin.com/in/drcdev",
    ]);
  });
});

describe("SiteFooter copyright", () => {
  it("states the build year and Don's name", () => {
    const text = textOf(html, "footer")!;
    expect(text).toContain(`© ${new Date().getFullYear()} Don Coleman. All rights reserved.`);
  });
});

describe("SiteFooter theme switch", () => {
  it("includes the theme switch button", () => {
    const buttons = byName(html, "button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0]!.attrs["data-theme-toggle"]).toBeDefined();
  });
});

describe("SiteFooter leaves out unused pieces", () => {
  it("has no Subscribe, Account, Facebook or X links", () => {
    expect(html).not.toMatch(/facebook\.com|twitter\.com|x\.com/i);
    const text = html.replace(/<[^>]+>/g, " ");
    expect(text).not.toMatch(/\bSubscribe\b|\bAccount\b|\bFacebook\b|\bTwitter\b/i);
  });

  it("uses no inline event handlers (CSP)", () => {
    for (const t of tags(html)) {
      expect(Object.keys(t.attrs).filter((a) => a.startsWith("on"))).toEqual([]);
    }
  });
});

// FR-006a, SC-006: an empty footer menu leaves out the page-link list and nothing else.
describe("SiteFooter with no page links", () => {
  it("renders no list of page links", () => {
    expect(byName(emptyHtml, "ul")).toHaveLength(0);
    expect(emptyHtml).not.toContain("/privacy-policy/");
  });

  it("keeps the site name, copyright, theme switch and social links", () => {
    expect(byName(emptyHtml, "footer")).toHaveLength(1);
    expect(textOf(emptyHtml, "footer")).toContain(`© ${new Date().getFullYear()} Don Coleman. All rights reserved.`);
    expect(byName(emptyHtml, "a")[0]!.attrs.href).toBe("/");
    expect(byName(emptyHtml, "button")).toHaveLength(1);
    const hrefs = byName(emptyHtml, "a").map((a) => a.attrs.href);
    expect(hrefs).toContain("https://github.com/drcdev");
    expect(hrefs).toContain("https://www.linkedin.com/in/drcdev");
  });
});

// Spec 066 (FR-003, FR-004, FR-005, FR-013): the site name and the social addresses come in as props; labels,
// icons and order stay in code.
describe("SiteFooter settings props", () => {
  const social = [
    { label: "GitHub", href: "https://github.com/other", kind: "social" as const },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/other/", kind: "social" as const },
  ];

  it("draws the given site name and social addresses, with the icons and order from code", async () => {
    const container = await AstroContainer.create();
    const out = await container.renderToString(SiteFooter, {
      props: { navigation: [], siteName: "Another Name", social },
      request: new Request("https://example.test/"),
    });
    expect(textOf(out, "footer")).toContain(`© ${new Date().getFullYear()} Another Name. All rights reserved.`);
    const links = byName(out, "a").filter((a) => a.attrs.href?.startsWith("https://"));
    expect(links.map((a) => a.attrs.href)).toEqual(["https://github.com/other", "https://www.linkedin.com/in/other/"]);
    for (const a of links) {
      const end = out.indexOf("</a>", a.index);
      expect(byName(out, "svg").filter((s) => s.index > a.index && s.index < end)).toHaveLength(1);
    }
    expect(out).not.toContain("drcdev");
    expect(out).not.toContain("Don Coleman");
  });

  it("draws the code values when the props are omitted", () => {
    expect(html).toContain("Don Coleman");
    expect(html).toContain("https://github.com/drcdev");
  });
});

// Spec 067 (FR-003): the footer note is drawn after the copyright row, inside the footer, with no heading.
describe("SiteFooter note", () => {
  async function drawWith(props: Record<string, unknown>) {
    const container = await AstroContainer.create();
    return container.renderToString(SiteFooter, { props: { navigation: [], ...props }, request: new Request("https://example.test/") });
  }

  it("draws the note after the copyright line, inside the footer, with no heading", async () => {
    const out = await drawWith({ note: NOTE });
    const footer = /<footer[\s\S]*<\/footer>/.exec(out)?.[0] ?? "";
    const note = byName(footer, "div").filter((d) => "data-footer-note" in d.attrs);
    expect(note).toHaveLength(1);
    expect(footer.indexOf("data-footer-note")).toBeGreaterThan(footer.indexOf("All rights reserved."));
    expect(footer).toContain("A note for the footer");
    expect(byName(footer, "h2")).toHaveLength(0);
  });

  it("draws no note element without one", () => {
    expect(emptyHtml).not.toContain("data-footer-note");
    expect(html).not.toContain("data-footer-note");
  });
});
