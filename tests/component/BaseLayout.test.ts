// Component tests for src/layouts/BaseLayout.astro via Astro's Container API
// (contracts/shell-dom.md; data-model.md; FR-010, FR-010a, FR-013, FR-020b).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it, vi } from "vitest";
import BaseLayout from "../../src/layouts/BaseLayout.astro";
import { resolveSiteSettings } from "../../src/lib/cms/site-settings.ts";
import { byName, classList, focusable, meta as metaTags, tags, textOf } from "./html.ts";
import { site } from "../../src/config/site.ts";
import { INTER_UNICODE_RANGE, MONO_FALLBACK_STACK } from "../../src/lib/fonts/charset.ts";

const themeInitSource = readFileSync(
  fileURLToPath(new URL("../../src/scripts/theme-init.js", import.meta.url)),
  "utf-8",
);

// The default robots meta follows SITE_ENVIRONMENT, read per request from `cloudflare:workers` (slice 9, FR-019, GI1).
// This file renders a preview, so the page asks not to be indexed; tests/component/Seo.test.ts holds production.
vi.mock("cloudflare:workers", () => ({ env: { SITE_ENVIRONMENT: "preview" } }));

// The default share image is sized through `getImage` (spec 066, FR-006); the rest of astro:assets (the Font component) stays real.
const { getImage } = vi.hoisted(() => ({ getImage: vi.fn() }));
vi.mock("astro:assets", async () => ({ ...(await vi.importActual<Record<string, unknown>>("astro:assets")), getImage }));

let html = "";

beforeAll(async () => {
  const container = await AstroContainer.create({ astroConfig: { site: "https://example.test" } });
  html = await container.renderToString(BaseLayout, {
    partial: false,
    props: {
      title: "Test page",
      navigation: {
        header: [
          { label: "Alpha", href: "/alpha/", kind: "primary" },
          { label: "Beta", href: "/beta/", kind: "primary" },
        ],
        footer: [
          { label: "Gamma", href: "/gamma/", kind: "footer" },
          { label: "Delta", href: "/delta/", kind: "footer" },
        ],
      },
    },
    request: new Request("https://example.test/test-page/"),
    slots: { default: "<h1>Test page</h1><h2>Section</h2><p>Body text.</p>" },
  });
});

describe("BaseLayout document", () => {
  it('renders <html lang="en"> with the dark class server-side', () => {
    const [root, ...rest] = byName(html, "html");
    expect(rest).toHaveLength(0);
    expect(root?.attrs.lang).toBe("en");
    expect(classList(root!)).toContain("dark");
  });

  it("uses motion-safe smooth scrolling on <html> (FR-021)", () => {
    const [root] = byName(html, "html");
    expect(classList(root!)).toContain("motion-safe:scroll-smooth");
    expect(classList(root!)).not.toContain("scroll-smooth");
  });

  it("has exactly one header, one Main nav, one main#main[tabindex=-1] and one footer", () => {
    expect(byName(html, "header")).toHaveLength(1);
    const navs = byName(html, "nav");
    expect(navs.filter((n) => n.attrs["aria-label"] === "Main")).toHaveLength(1);
    const mains = byName(html, "main");
    expect(mains).toHaveLength(1);
    expect(mains[0]!.attrs.id).toBe("main");
    expect(mains[0]!.attrs.tabindex).toBe("-1");
    expect(byName(html, "footer")).toHaveLength(1);
  });

  it("places header before main before footer", () => {
    const header = byName(html, "header")[0]!.index;
    const main = byName(html, "main")[0]!.index;
    const footer = byName(html, "footer")[0]!.index;
    expect(header).toBeLessThan(main);
    expect(main).toBeLessThan(footer);
  });

  it("has exactly one h1 and no skipped heading levels", () => {
    const levels = tags(html)
      .filter((t) => /^h[1-6]$/.test(t.name))
      .map((t) => Number(t.name.slice(1)));
    expect(levels.filter((l) => l === 1)).toHaveLength(1);
    let previous = 0;
    for (const level of levels) {
      expect(level - previous).toBeLessThanOrEqual(1);
      previous = level;
    }
  });

  it("makes the skip link the first focusable element", () => {
    const [first] = focusable(html);
    expect(first?.name).toBe("a");
    expect(first?.attrs.href).toBe("#main");
    expect(html).toContain("Skip to main content");
  });

  it("uses no positive tabindex anywhere", () => {
    for (const tag of tags(html)) {
      if (tag.attrs.tabindex !== undefined) {
        expect(Number(tag.attrs.tabindex)).toBeLessThanOrEqual(0);
      }
    }
  });

  it("renders the slot inside main", () => {
    const mainStart = html.indexOf("<main");
    const mainEnd = html.indexOf("</main>");
    const h1 = html.indexOf("<h1");
    expect(h1).toBeGreaterThan(mainStart);
    expect(h1).toBeLessThan(mainEnd);
  });
});

describe("BaseLayout head", () => {
  const head = () => html.slice(html.indexOf("<head"), html.indexOf("</head>"));

  it("renders the theme-init script inline in <head>, unprocessed", () => {
    const scripts = byName(head(), "script");
    const inline = scripts.filter((s) => !("src" in s.attrs));
    expect(inline.length).toBeGreaterThanOrEqual(1);
    expect(head()).toContain(themeInitSource.trim());
    // An inline, unprocessed script is a classic script: not a module, not deferred.
    const themeScriptTag = inline[0]!;
    expect(themeScriptTag.attrs.type).toBeUndefined();
    expect("defer" in themeScriptTag.attrs).toBe(false);
    expect("async" in themeScriptTag.attrs).toBe(false);
  });

  it("places the theme-init script before any stylesheet and any other script", () => {
    const h = head();
    const scriptAt = h.indexOf(themeInitSource.trim());
    expect(scriptAt).toBeGreaterThan(-1);
    for (const tag of tags(h)) {
      if (tag.name === "link" && tag.attrs.rel === "stylesheet") {
        expect(scriptAt).toBeLessThan(tag.index);
      }
      if (tag.name === "style") expect(scriptAt).toBeLessThan(tag.index);
    }
    const firstScript = byName(h, "script")[0]!;
    expect(h.indexOf(themeInitSource.trim())).toBeGreaterThan(firstScript.index);
    expect(h.indexOf(themeInitSource.trim())).toBeLessThan(h.indexOf("</script>", firstScript.index));
  });

  it("sets charset and a responsive viewport", () => {
    expect(byName(head(), "meta").some((m) => m.attrs.charset?.toLowerCase() === "utf-8")).toBe(true);
    const viewport = byName(head(), "meta").find((m) => m.attrs.name === "viewport");
    expect(viewport?.attrs.content).toContain("width=device-width");
    expect(viewport?.attrs.content).not.toMatch(/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?\b/);
  });

  it("renders the page metadata (title and noindex) through Seo", () => {
    expect(head()).toContain("<title>Test page · Don Coleman</title>");
    const robots = byName(head(), "meta").find((m) => m.attrs.name === "robots");
    expect(robots?.attrs.content).toContain("noindex");
  });
});

describe("BaseLayout navigation prop (FR-025)", () => {
  it("passes the header list to the header and the footer list to the footer, then the social links", () => {
    const list = /<ul[^>]+id="primary-nav-list"[\s\S]*?<\/ul>/.exec(html)?.[0] ?? "";
    expect(list).toContain('href="/alpha/"');
    expect(list).toContain('href="/beta/"');
    expect(list).not.toContain("Services");
    const footer = /<footer[\s\S]*<\/footer>/.exec(html)?.[0] ?? "";
    for (const href of ["/gamma/", "/delta/", "https://github.com/drcdev", "https://www.linkedin.com/in/drcdev"]) {
      expect(footer).toContain(`href="${href}"`);
    }
    expect(footer.indexOf('href="/gamma/"')).toBeLessThan(footer.indexOf('href="/delta/"'));
    expect(footer).not.toContain('href="/alpha/"');
    expect(list).not.toContain("/gamma/");
  });
});

describe("BaseLayout head slot (blog feed link; research R3)", () => {
  const feedLink = '<link rel="alternate" type="application/rss+xml" title="Feed" href="https://example.test/writing/rss.xml">';

  async function renderWith(slots: Record<string, string>) {
    const container = await AstroContainer.create({ astroConfig: { site: "https://example.test" } });
    return container.renderToString(BaseLayout, {
      partial: false,
      props: { title: "Test page", navigation: { header: [{ label: "Alpha", href: "/alpha/", kind: "primary" }], footer: [] } },
      request: new Request("https://example.test/test-page/"),
      slots: { default: "<h1>Test page</h1>", ...slots },
    });
  }

  it("renders content passed to the named head slot inside <head>", async () => {
    const withHead = await renderWith({ head: feedLink });
    const head = withHead.slice(withHead.indexOf("<head"), withHead.indexOf("</head>"));
    expect(head).toContain(feedLink);
    expect(withHead.indexOf(feedLink)).toBeLessThan(withHead.indexOf("<body"));
  });

  it("leaves the output byte-identical when the slot is not used", async () => {
    const without = await renderWith({});
    const withHead = await renderWith({ head: feedLink });
    expect(withHead.replace(feedLink, "")).toBe(without);
    expect(without).not.toContain("application/rss+xml");
  });
});


describe("fonts", () => {
  // Layer component: head markup from the Container API (F01 to F05; FR-001, FR-004, FR-005,
  // FR-006, FR-012). If the container cannot resolve the Fonts API virtual module, these
  // assertions move to the build test, as the tasks say.
  const head = () => html.slice(html.indexOf("<head"), html.indexOf("</head>"));
  const fontStyles = () => {
    const styles = [...head().matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]!);
    return styles.filter((s) => s.includes("@font-face"));
  };
  // The Fonts API emits one style element per family; each is picked by the variable it defines.
  const styleFor = (variable: string) => {
    const found = fontStyles().filter((s) => s.includes(`${variable}:`));
    expect(found).toHaveLength(1);
    return found[0]!;
  };
  const fontStyle = () => styleFor("--font-inter");
  const monoStyle = () => styleFor("--font-jetbrains-mono");
  const faces = (css: string) => [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]!);
  const prop = (face: string, name: string) => new RegExp(`(?:^|[;\\s])${name}:\\s*([^;]+);?`).exec(face)?.[1]?.trim() ?? "";
  // Astro registers the family under a hashed name (Inter-<hash>), so the family is matched by shape.
  const isInter = (face: string) => /^Inter-[0-9a-f]+$/.test(prop(face, "font-family").replace(/["']/g, ""));

  it("holds four Inter faces, swapped, ranged, same-origin woff2", () => {
    const inter = faces(fontStyle()).filter(isInter);
    expect(inter).toHaveLength(4);
    const combos = inter.map((f) => `${prop(f, "font-weight")} ${prop(f, "font-style")}`).sort();
    expect(combos).toEqual(["400 italic", "400 normal", "700 italic", "700 normal"]);
    for (const face of inter) {
      expect(prop(face, "font-display")).toBe("swap");
      expect(prop(face, "unicode-range")).not.toBe("");
      expect(face).toMatch(/src:\s*url\(\s*["']?\/_astro\/fonts\/[^"')]+\.woff2["']?\s*\)\s*format\(["']woff2["']\)/);
    }
  });

  it("holds four metric-adjusted fallback faces from local Arial only", () => {
    const css = fontStyle();
    const inter = faces(css).filter(isInter);
    const fallbacks = faces(css).filter((f) => !isInter(f));
    expect(fallbacks).toHaveLength(4);
    for (const face of fallbacks) {
      expect(face).toMatch(/src:\s*local\(["']Arial(?: Bold)?["']\)/);
      expect(face).not.toContain("url(");
      for (const p of ["size-adjust", "ascent-override", "descent-override", "line-gap-override"]) {
        expect(prop(face, p), p).not.toBe("");
      }
      const match = inter.find(
        (i) =>
          prop(i, "font-weight") === prop(face, "font-weight") &&
          prop(i, "font-style") === prop(face, "font-style"),
      );
      expect(match, "matching Inter face").toBeDefined();
      // Astro gives the fallback faces no unicode-range, so they cover every character.
      expect(prop(face, "unicode-range")).toBe("");
    }
  });

  it("lists Inter, the fallback family, then the system stack in --font-inter", () => {
    const value = /--font-inter:\s*([^;}]+)/.exec(fontStyle())?.[1] ?? "";
    const families = value.split(",").map((f) => f.trim());
    expect(families[0]!.replace(/["']/g, "")).toMatch(/^Inter-[0-9a-f]+$/);
    expect(families.slice(1, 3).every((f) => /fallback: Arial/.test(f))).toBe(true);
    expect(families.length).toBeGreaterThan(3);
    expect(families.at(-1)).toBe("sans-serif");
  });

  it("preloads exactly the regular and bold upright files", () => {
    const preloads = byName(head(), "link").filter((l) => l.attrs.rel === "preload");
    expect(preloads).toHaveLength(2);
    for (const l of preloads) {
      expect(l.attrs.as).toBe("font");
      expect(l.attrs.type).toBe("font/woff2");
      expect("crossorigin" in l.attrs).toBe(true);
      expect(l.attrs.href).toMatch(/^\/_astro\/fonts\/[^/]+\.woff2$/);
    }
  });

  it("names no off-origin URL in the font markup", () => {
    const links = head().match(/<link[^>]*preload[^>]*>/g)?.join("") ?? "";
    expect(((fontStyles().join("") + links).match(/https?:\/\/[^\s"')]+/g)) ?? []).toEqual([]);
  });

  // M01 to M05, FR-005, FR-006, FR-007: the monospace family, same mechanism, no preload.
  const isMono = (face: string) => /^JetBrains Mono-[0-9a-f]+$/.test(prop(face, "font-family").replace(/["']/g, ""));
  const isMonoFallback = (face: string) =>
    /^JetBrains Mono-[0-9a-f]+ fallback: Courier New$/.test(prop(face, "font-family").replace(/["']/g, ""));
  const squash = (s: string) => s.replace(/\s+/g, "");

  it("holds four JetBrains Mono faces, swapped, ranged, same-origin woff2, no local() (M01, M02)", () => {
    const mono = faces(monoStyle()).filter(isMono);
    expect(mono).toHaveLength(4);
    const combos = mono.map((f) => `${prop(f, "font-weight")} ${prop(f, "font-style")}`).sort();
    expect(combos).toEqual(["400 italic", "400 normal", "700 italic", "700 normal"]);
    for (const face of mono) {
      expect(prop(face, "font-display")).toBe("swap");
      expect(squash(prop(face, "unicode-range"))).toBe(squash(INTER_UNICODE_RANGE.join(",")));
      expect(face).toMatch(/src:\s*url\(\s*["']?\/_astro\/fonts\/[^"')]+\.woff2["']?\s*\)\s*format\(["']woff2["']\)/);
      expect(face).not.toContain("local(");
    }
  });

  it("holds four Courier New fallback faces with no url() (M03)", () => {
    const fallbacks = faces(monoStyle()).filter(isMonoFallback);
    expect(fallbacks).toHaveLength(4);
    for (const face of fallbacks) {
      expect(face).toMatch(/src:\s*local\(["']Courier New(?: Bold)?["']\)/);
      expect(face).not.toContain("url(");
      expect(prop(face, "size-adjust")).not.toBe("");
    }
  });

  it("lists the mono family, its fallback family, then the mono stack ending monospace (M03)", () => {
    const value = /--font-jetbrains-mono:\s*([^;}]+)/.exec(monoStyle())?.[1] ?? "";
    const families = value.split(",").map((f) => f.trim().replace(/["']/g, ""));
    expect(families[0]!).toMatch(/^JetBrains Mono-[0-9a-f]+$/);
    expect(families[1]!).toMatch(/fallback: Courier New/);
    for (const family of MONO_FALLBACK_STACK) expect(families).toContain(family.replace(/["']/g, ""));
    expect(families.at(-1)).toBe("monospace");
  });

  it("preloads only the two Inter upright files, nothing mono (M04)", () => {
    const preloads = byName(head(), "link").filter((l) => l.attrs.rel === "preload" && l.attrs.as === "font");
    expect(preloads).toHaveLength(2);
  });
});

// Spec 066 (FR-003 to FR-007, FR-012, FR-013): the shell draws the site settings it is given, and today's code values without them.
describe("BaseLayout site settings", () => {
  const menus = { header: [{ label: "Alpha", href: "/alpha/", external: false }], footer: [{ label: "Gamma", href: "/gamma/", external: false }] };
  const view = resolveSiteSettings({
    title: "Settings Name",
    tagline: "A tagline from the settings.",
    social: { github: "settings-gh", linkedin: "https://www.linkedin.com/in/settings-li/" },
  });

  async function draw(props: Record<string, unknown>, path = "/test-page/") {
    const container = await AstroContainer.create({ astroConfig: { site: "https://example.test" } });
    return container.renderToString(BaseLayout, {
      partial: false,
      props: { navigation: menus, ...props },
      request: new Request(`https://example.test${path}`),
      slots: { default: "<h1>Body</h1>" },
    });
  }
  const content = (page: string, key: "name" | "property", value: string) => metaTags(page, key, value)[0]?.attrs.content;

  it("draws the name in the header, the footer and its copyright, and the social links with fixed names", async () => {
    const page = await draw({ title: "Test page", navigation: { ...menus, site: view } });
    const header = /<header[\s\S]*?<\/header>/.exec(page)?.[0] ?? "";
    const footer = /<footer[\s\S]*<\/footer>/.exec(page)?.[0] ?? "";
    expect(header).toContain("Settings Name");
    expect(header).not.toContain("Don Coleman");
    expect(footer).toContain("Settings Name");
    expect(footer).toContain(`© ${new Date().getFullYear()} Settings Name. All rights reserved.`);
    expect(footer).not.toContain("Don Coleman");
    const social = byName(footer, "a").filter((a) => a.attrs.href?.startsWith("https://"));
    expect(social.map((a) => a.attrs.href)).toEqual(["https://github.com/settings-gh", "https://www.linkedin.com/in/settings-li/"]);
    expect(footer).toContain("GitHub");
    expect(footer).toContain("LinkedIn");
  });

  it("uses the name alone as the home title, and as the suffix elsewhere; share title and og:site_name follow", async () => {
    const home = await draw({ navigation: { ...menus, site: view } }, "/");
    expect(textOf(home, "title")).toBe("Settings Name");
    expect(content(home, "property", "og:title")).toBe("Settings Name");
    expect(content(home, "property", "og:site_name")).toBe("Settings Name");
    const inner = await draw({ title: "Test page", navigation: { ...menus, site: view } });
    expect(textOf(inner, "title")).toBe("Test page · Settings Name");
    expect(content(inner, "property", "og:title")).toBe("Test page");
  });

  it("uses the tagline as the description of a page with none, and a page's own description wins", async () => {
    const bare = await draw({ title: "Test page", navigation: { ...menus, site: view } });
    expect(content(bare, "name", "description")).toBe("A tagline from the settings.");
    expect(content(bare, "property", "og:description")).toBe("A tagline from the settings.");
    const own = await draw({ title: "Test page", description: "Its own.", navigation: { ...menus, site: view } });
    expect(content(own, "name", "description")).toBe("Its own.");
  });

  it("without `site` draws today's code values", async () => {
    const page = await draw({ title: "Test page" });
    expect(textOf(page, "title")).toBe("Test page · Don Coleman");
    expect(content(page, "property", "og:site_name")).toBe("Don Coleman");
    expect(content(page, "name", "description")).toBe(site.defaultDescription);
    expect(content(page, "property", "og:image")).toBe("https://example.test/og-default.png");
    const footer = /<footer[\s\S]*<\/footer>/.exec(page)?.[0] ?? "";
    expect(footer).toContain('href="https://github.com/drcdev"');
    expect(footer).toContain('href="https://www.linkedin.com/in/drcdev"');
  });

  it("draws the CMS default image, sized, with its alt, when the page passes none; a page's own image wins", async () => {
    getImage.mockResolvedValue({ src: "/_image?href=sized.jpg&w=1200&h=630" });
    const withImage = { ...view, shareImage: { source: "/_emdash/api/media/file/key.png", width: 2400, height: 1260, alt: "The CMS picture" } };
    const page = await draw({ title: "Test page", navigation: { ...menus, site: withImage } });
    expect(getImage).toHaveBeenCalledTimes(1);
    expect(content(page, "property", "og:image")).toBe("https://example.test/_image?href=sized.jpg&w=1200&h=630");
    expect(content(page, "property", "og:image:alt")).toBe("The CMS picture");
    getImage.mockClear();
    const own = await draw({ title: "Test page", image: "/own.png", imageAlt: "Its own alt", navigation: { ...menus, site: withImage } });
    expect(content(own, "property", "og:image")).toBe("https://example.test/own.png");
    expect(content(own, "property", "og:image:alt")).toBe("Its own alt");
    expect(getImage).not.toHaveBeenCalled();
  });

  it("falls back to og-default.png when the settings hold no usable image", async () => {
    const page = await draw({ title: "Test page", navigation: { ...menus, site: view } });
    expect(content(page, "property", "og:image")).toBe("https://example.test/og-default.png");
    expect(content(page, "property", "og:image:alt")).toBe("Don Coleman");
  });
});

// Spec 067 (FR-003): the layout hands navigation.footerNote to the footer.
describe("BaseLayout footer note", () => {
  const menus = { header: [], footer: [] };
  const draw = async (navigation: Record<string, unknown>) => {
    const container = await AstroContainer.create({ astroConfig: { site: "https://example.test" } });
    return container.renderToString(BaseLayout, {
      partial: false,
      props: { navigation },
      request: new Request("https://example.test/test-page/"),
      slots: { default: "<h1>Body</h1>" },
    });
  };

  it("draws the note inside the footer when navigation carries one", async () => {
    const footerNote = [{ _type: "block", _key: "n1", style: "normal", markDefs: [], children: [{ _type: "span", _key: "n1s", text: "Layout footer note", marks: [] }] }];
    const page = await draw({ ...menus, footerNote });
    const footer = /<footer[\s\S]*<\/footer>/.exec(page)?.[0] ?? "";
    expect(footer).toContain("data-footer-note");
    expect(footer).toContain("Layout footer note");
  });

  it("draws none when navigation has no note", async () => {
    expect(await draw(menus)).not.toContain("data-footer-note");
  });
});
