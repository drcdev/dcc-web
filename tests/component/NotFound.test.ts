// Component test for src/pages/404.astro via Astro's Container API
// (contracts/shell-dom.md; FR-016, FR-017c; T069). The not-found page renders
// the full shell (skip link, header, footer) with helpful copy and site
// metadata that omits canonical/og:url, matching Seo's `canonical={false}`
// contract (tests/component/Seo.test.ts).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it, vi } from "vitest";

// Slice 9 (T031, contracts/public-routes.md G6, spec FR-006a): the page reads the two menus through
// `getSiteNavigation` and nothing else: no post, project or page reader. The spies hold that.
const { getSiteNavigation, getPublishedPosts, getPublishedProjects, getPageByPath, getPagePreview } = vi.hoisted(() => ({
  getSiteNavigation: vi.fn(),
  getPublishedPosts: vi.fn(),
  getPublishedProjects: vi.fn(),
  getPageByPath: vi.fn(),
  getPagePreview: vi.fn(),
}));
vi.mock("../../src/lib/cms/navigation.ts", () => ({ getSiteNavigation }));
vi.mock("../../src/lib/cms/posts.ts", () => ({ getPublishedPosts }));
vi.mock("../../src/lib/cms/projects.ts", () => ({ getPublishedProjects }));
vi.mock("../../src/lib/cms/pages.ts", async (importOriginal) => ({ ...(await importOriginal<object>()), getPageByPath, getPagePreview }));

import NotFound from "../../src/pages/404.astro";
import PageLayout from "../../src/layouts/PageLayout.astro";
import { byName, classList, meta, textOf } from "./html.ts";

const ORIGIN = "https://example.test";

let html = "";
// Vitest clears a mock's record before each test body runs, so what the render called is read here, straight after it.
let reads = { menus: 0, posts: 0, projects: 0, pageByPath: 0, pagePreview: 0 };

beforeAll(async () => {
  getSiteNavigation.mockResolvedValue({
    navigation: {
      header: [{ label: "Home", href: "/", external: false }],
      footer: [{ label: "Privacy policy", href: "/privacy-policy/", external: false }],
    },
    cacheHint: { tags: ["emdash:menu:header", "emdash:menu:footer", "pages"] },
  });
  const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
  // A page still on the old menu reader throws here; report it as no markup so each case fails on what it expects.
  html = await container.renderToString(NotFound, { request: new Request(`${ORIGIN}/nope/`) }).catch(() => "");
  reads = {
    menus: getSiteNavigation.mock.calls.length,
    posts: getPublishedPosts.mock.calls.length,
    projects: getPublishedProjects.mock.calls.length,
    pageByPath: getPageByPath.mock.calls.length,
    pagePreview: getPagePreview.mock.calls.length,
  };
});

describe("404 page reads (FR-006a)", () => {
  it("reads the menus once and no post, project or page", () => {
    expect(reads).toEqual({ menus: 1, posts: 0, projects: 0, pageByPath: 0, pagePreview: 0 });
  });

  it("draws the current menus from EmDash", () => {
    const links = byName(html, "a").map((a) => a.attrs.href);
    expect(links).toContain("/privacy-policy/");
    expect(byName(html, "nav").filter((n) => n.attrs["aria-label"] === "Main")).toHaveLength(1);
  });
});

describe("404 page shell", () => {
  it("renders the skip link, header and footer", () => {
    expect(html).toContain("Skip to main content");
    expect(byName(html, "header")).toHaveLength(1);
    expect(byName(html, "footer")).toHaveLength(1);
  });

  it("has exactly one h1 reading 'Page not found'", () => {
    expect(byName(html, "h1")).toHaveLength(1);
    expect(textOf(html, "h1")).toBe("Page not found");
  });

  it("explains, in plain language, that older blog addresses have moved", () => {
    const text = html.toLowerCase();
    expect(text).toContain("older blog addresses");
    expect(text).toContain("moved");
  });

  it("links to the home page", () => {
    const homeLinks = byName(html, "a").filter((a) => a.attrs.href === "/");
    expect(homeLinks.length).toBeGreaterThan(0);
  });

  it("keeps the main navigation", () => {
    const mainNavs = byName(html, "nav").filter((n) => n.attrs["aria-label"] === "Main");
    expect(mainNavs).toHaveLength(1);
  });
});

describe("404 page metadata", () => {
  it("sets a title and a non-empty description", () => {
    expect(textOf(html, "title")).toBe("Page not found · Don Coleman");
    const description = meta(html, "name", "description")[0]?.attrs.content;
    expect(description?.trim().length).toBeGreaterThan(0);
  });

  it("sets a sharing title, description and image", () => {
    expect(meta(html, "property", "og:title")[0]?.attrs.content).toBe("Page not found");
    expect(meta(html, "property", "og:description")[0]?.attrs.content?.trim().length).toBeGreaterThan(0);
    expect(meta(html, "property", "og:image")[0]?.attrs.content).toBe(`${ORIGIN}/og-default.png`);
    expect(meta(html, "property", "og:image:alt")[0]?.attrs.content?.trim().length).toBeGreaterThan(0);
  });

  it("asks search engines not to index the page (FR-017c)", () => {
    expect(meta(html, "name", "robots")[0]?.attrs.content).toBe("noindex");
  });

  it("has no canonical link and no og:url (FR-017c)", () => {
    expect(byName(html, "link").filter((l) => l.attrs.rel === "canonical")).toHaveLength(0);
    expect(meta(html, "property", "og:url")).toHaveLength(0);
  });
});

describe("404 content card (FR-006)", () => {
  it("draws the same single #content-section as PageLayout, with the h1 inside", async () => {
    const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
    const layoutHtml = await container.renderToString(PageLayout, {
      partial: false,
      props: {
        page: { id: "workshops", path: "/workshops/", template: "default", title: "Workshops", description: "About workshops.", intro: { links: [] }, contactNote: [], content: [], contentAfter: [], isPreview: false },
        navigation: { header: [], footer: [] },
      },
      request: new Request(`${ORIGIN}/workshops/`),
      slots: { default: "<p>Body text.</p>" },
    });
    const cards = (markup: string) => byName(markup, "section").filter((s) => s.attrs.id === "content-section");
    const [pageCard] = cards(layoutHtml);
    const [notFoundCard] = cards(html);
    expect(cards(layoutHtml)).toHaveLength(1);
    expect(cards(html)).toHaveLength(1);
    expect([...classList(notFoundCard!)].sort()).toEqual([...classList(pageCard!)].sort());
    expect(html).toMatch(/<section[^>]*id="content-section"[^>]*>[\s\S]*<h1[^>]*>Page not found<\/h1>/);
  });
});
