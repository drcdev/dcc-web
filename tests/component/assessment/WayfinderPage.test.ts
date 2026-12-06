// Component test for the self-assessment's own page, src/pages/interactive/wayfinder.astro (slice 8, FR-019,
// FR-008a; contracts/post-rendering.md A1). One level-1 heading (the page title), an introduction and a link
// to the post inside the main landmark and before the assessment, whose own heading is level 2; the
// canonical link is the page's address with no query string; the page is open to search engines.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { sampleAssessment } from "../../helpers/assessment.ts";
import { byName, meta, tags, textOf } from "../html.ts";

// The page reads the menus and the assessment file from the content collections, which a component
// test does not sync. A fixed pair of menus and the test-owned assessment are enough: this test is
// about the page's structure.
// Slice 9 (T031, G8): the page is drawn on request and reads the current menus through `getSiteNavigation`.
vi.mock("../../../src/lib/cms/navigation.ts", () => ({
  getSiteNavigation: async () => ({
    navigation: {
      header: [{ label: "Home", href: "/", external: false }],
      footer: [{ label: "Privacy policy", href: "/privacy-policy/", external: false }],
    },
    cacheHint: { tags: ["emdash:menu:header", "emdash:menu:footer", "pages"] },
  }),
}));
vi.mock("../../../src/lib/assessment/lookup.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../src/lib/assessment/lookup.ts")>()),
  resolveAssessment: async (_file: string, _id: string, data?: unknown) => data ?? sampleAssessment(),
}));

import WayfinderPage from "../../../src/pages/interactive/wayfinder.astro";

const ORIGIN = "https://www.doncoleman.ca";
const data = sampleAssessment();

let html = "";
let main = "";

beforeAll(async () => {
  const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
  // A page still on the old menu reader throws here; report it as no markup so each case fails on what it expects.
  html = await container
    .renderToString(WayfinderPage, { partial: false, request: new Request(`${ORIGIN}/interactive/wayfinder/?utm=1`) })
    .catch(() => "");
  main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
});

describe("the assessment page menus (G8, GM1)", () => {
  it("draws the current menus read from EmDash on request", () => {
    expect(byName(html, "a").map((a) => a.attrs.href)).toContain("/privacy-policy/");
    expect(byName(html, "nav").filter((n) => n.attrs["aria-label"] === "Main")).toHaveLength(1);
  });
});

describe("the assessment page", () => {
  it("has exactly one level-1 heading, inside main, and it is the page title", () => {
    expect(byName(html, "h1")).toHaveLength(1);
    expect(byName(main, "h1")).toHaveLength(1);
    expect(textOf(html, "h1")).toBe(textOf(html, "title")?.split(" · ")[0]);
  });

  it("puts an introduction and a link to the post in main, before the assessment (A1)", () => {
    const section = main.indexOf("data-assessment=");
    const intro = /<p\b[^>]*>(?!\s*<a\b)([^<][\s\S]*?)<\/p>/.exec(main.slice(0, section));
    expect(intro, "an introduction paragraph before the assessment").not.toBeNull();
    const links = byName(main.slice(0, section), "a").filter((tag) => tag.attrs.href === data.post);
    expect(links).toHaveLength(1);
    expect(main.indexOf(links[0]!.raw)).toBeGreaterThan(main.indexOf("<h1"));
    expect(main.indexOf(links[0]!.raw)).toBeLessThan(section);
    expect(main.slice(main.indexOf(links[0]!.raw))).toMatch(/^<a\b[^>]*>\s*Read the Wayfinder post\s*<\/a>/);
  });

  it("draws the assessment after them, with a level-2 heading and no other level-1 heading", () => {
    expect(byName(main, "section").filter((tag) => "data-assessment" in tag.attrs)).toHaveLength(1);
    const after = main.slice(main.indexOf("data-assessment="));
    expect(/<h2\b[^>]*>([\s\S]*?)<\/h2>/.exec(after)?.[1]?.trim()).toBe(data.title);
  });

  it("holds no inline script, style attribute or event handler (FR-008)", () => {
    for (const tag of tags(html)) {
      expect(tag.attrs.style, `<${tag.name}> has a style attribute`).toBeUndefined();
      for (const name of Object.keys(tag.attrs)) expect(name.startsWith("on"), `<${tag.name} ${name}>`).toBe(false);
    }
  });

  it("has the canonical link of the page with no query string (FR-008a)", () => {
    const canonical = byName(html, "link").filter((tag) => tag.attrs.rel === "canonical");
    expect(canonical.map((tag) => tag.attrs.href)).toEqual([`${ORIGIN}/interactive/wayfinder/`]);
    expect(meta(html, "property", "og:url")[0]?.attrs.content).toBe(`${ORIGIN}/interactive/wayfinder/`);
  });

  it("has no menu entry of its own in the header or footer (A6)", () => {
    for (const name of ["header", "footer"]) {
      const part = new RegExp(`<${name}\\b[\\s\\S]*?</${name}>`).exec(html)?.[0] ?? "";
      expect(part, `the ${name} is drawn`).not.toBe("");
      expect(byName(part, "a").map((link) => link.attrs.href)).not.toContain("/interactive/wayfinder/");
    }
  });
});

describe("the assessment page in a main build", () => {
  afterEach(() => {
    vi.doUnmock("astro:env/server");
  });

  it("is open to search engines: no robots meta", async () => {
    vi.resetModules();
    vi.doMock("astro:env/server", () => ({ WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }));
    const { default: Page } = await import("../../../src/pages/interactive/wayfinder.astro");
    const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
    const out = await container.renderToString(Page, { partial: false, request: new Request(`${ORIGIN}/interactive/wayfinder/`) });
    expect(meta(out, "name", "robots")).toHaveLength(0);
  });
});
