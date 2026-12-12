// The error page of the on-request routes, `src/pages/500.astro`, and the shared failure path those routes use
// when a read of the content database throws (slice 8, T055, T058; FR-024e, FR-002a, FR-008a; contracts/post-rendering.md
// L5). Written first and failing: neither exists yet. Layer: component, because the seeded server cannot make its
// database fail, so the failure path is checked as a function of the route helper
// (`src/lib/cms/failure.ts`, `answerReadFailure(context)`: it rewrites to the error page and answers 500 with
// `Cloudflare-CDN-Cache-Control: no-store` and `Cache-Control: no-store`), and the page by the Container API.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it, vi } from "vitest";
import ServerError from "../../src/pages/500.astro";
import { answerReadFailure } from "../../src/lib/cms/failure.ts";
import { byName, classList, meta, textOf } from "./html.ts";

// Slice 9 (T031, GM5): the page reads its menus through `getSiteNavigation`.
const { getSiteNavigation } = vi.hoisted(() => ({ getSiteNavigation: vi.fn() }));
vi.mock("../../src/lib/cms/navigation.ts", () => ({ getSiteNavigation }));

const MENUS = {
  navigation: {
    header: [{ label: "Home", href: "/", external: false }],
    footer: [{ label: "Privacy policy", href: "/privacy-policy/", external: false }],
  },
  cacheHint: { tags: ["emdash:menu:header", "emdash:menu:footer", "pages"] },
};

const ORIGIN = "https://example.test";

describe("500 page", () => {
  let html = "";
  // Vitest clears a mock's record before each test body runs, so the count is read here, straight after the render.
  let menuReads = 0;
  let footerNoteOption: boolean | undefined;
  beforeAll(async () => {
    getSiteNavigation.mockResolvedValue(MENUS);
    const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
    // A page still on the old menu reader throws here; report it as no markup so each case fails on what it expects.
    html = await container.renderToString(ServerError, { request: new Request(`${ORIGIN}/writing/one/`) }).catch(() => "");
    menuReads = getSiteNavigation.mock.calls.length;
    footerNoteOption = (getSiteNavigation.mock.calls[0]?.[0] as { footerNote?: boolean } | undefined)?.footerNote;
  });

  // Spec 067 (FR-010): the error page asks for no footer note, so it makes no widget read.
  it("asks for the navigation without the footer note and draws none", () => {
    expect(footerNoteOption).toBe(false);
    expect(html).not.toContain("data-footer-note");
  });

  it("draws the current menus from EmDash", () => {
    expect(menuReads).toBeGreaterThan(0);
    expect(byName(html, "a").map((a) => a.attrs.href)).toContain("/privacy-policy/");
  });

  it("with empty menus keeps the site name linked home and draws no menu links (GM5)", async () => {
    getSiteNavigation.mockResolvedValue({ ...MENUS, navigation: { header: [], footer: [] } });
    const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
    const empty = await container.renderToString(ServerError, { request: new Request(`${ORIGIN}/writing/one/`) }).catch(() => "");
    expect(empty).toContain("<h1");
    expect(byName(empty, "a").filter((a) => a.attrs.href === "/" && !classList(a).includes("sr-only")).length).toBeGreaterThan(0);
    expect(byName(empty, "a").map((a) => a.attrs.href)).not.toContain("/privacy-policy/");
    expect(empty).not.toContain('id="primary-nav-list"');
    getSiteNavigation.mockResolvedValue(MENUS);
  });

  it("uses the site layout: skip link, header and footer", () => {
    expect(html).toContain("Skip to main content");
    expect(byName(html, "header")).toHaveLength(1);
    expect(byName(html, "footer")).toHaveLength(1);
  });

  it("has exactly one level-1 heading, and a link to the home page", () => {
    expect(byName(html, "h1")).toHaveLength(1);
    expect(textOf(html, "h1")).toMatch(/\S/);
    const home = byName(html, "a").filter((a) => a.attrs.href === "/" && !classList(a).includes("sr-only"));
    expect(home.length).toBeGreaterThan(0);
    expect(html).toMatch(/<main[\s\S]*<a [^>]*href="\/"[^>]*>[^<]+<\/a>[\s\S]*<\/main>/);
  });

  it("has no canonical link and no Open Graph address, and asks not to be indexed (FR-008a)", () => {
    expect(byName(html, "link").filter((l) => l.attrs.rel === "canonical")).toHaveLength(0);
    expect(meta(html, "property", "og:url")).toHaveLength(0);
    expect(meta(html, "name", "robots")[0]?.attrs.content).toBe("noindex");
  });

  it("says nothing about the cause: no database, error text, stack or address", () => {
    const text = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ");
    expect(text).not.toMatch(/D1|database|SQL|stack|exception|Error:|\/writing\//i);
  });
});

describe("500 page with the menus and settings unreadable (spec 066, FR-010)", () => {
  it("draws the code name, the code social links and the code description, and never throws", async () => {
    getSiteNavigation.mockRejectedValue(new Error("settings read failed"));
    const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
    const page = await container.renderToString(ServerError, { request: new Request(`${ORIGIN}/writing/one/`) });
    getSiteNavigation.mockResolvedValue(MENUS);
    expect(page).toContain("Don Coleman");
    const hrefs = byName(page, "a").map((a) => a.attrs.href);
    expect(hrefs).toContain("https://github.com/drcdev");
    expect(hrefs).toContain("https://www.linkedin.com/in/drcdev");
    expect(meta(page, "name", "description")[0]?.attrs.content).toBe("This page could not be shown just now. Try again in a moment.");
    expect(meta(page, "property", "og:site_name")[0]?.attrs.content).toBe("Don Coleman");
  });
});

describe("the shared failure path", () => {
  const context = () => ({
    request: new Request(`${ORIGIN}/writing/one/`),
    rewrite: vi.fn(async () => new Response("<h1>Something went wrong</h1>", { status: 200, headers: { "Content-Type": "text/html" } })),
  });

  it("answers status 500 with the error page", async () => {
    const ctx = context();
    const response: Response = await answerReadFailure(ctx, new Error("D1 is unavailable"));
    expect(response.status).toBe(500);
    expect(await response.text()).toContain("Something went wrong");
  });

  it("is never cached: Cloudflare-CDN-Cache-Control no-store and no shared-cache lifetime (FR-002a, C8)", async () => {
    const response: Response = await answerReadFailure(context(), new Error("D1 is unavailable"));
    expect(response.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect(response.headers.get("Cache-Control") ?? "").not.toMatch(/max-age=[1-9]|s-maxage|stale-while-revalidate/);
    expect(response.headers.get("Cache-Tag")).toBeNull();
  });

  it("does not put the cause in the response", async () => {
    const response: Response = await answerReadFailure(context(), new Error("D1 is unavailable: secret detail"));
    const body = await response.text();
    expect(body + [...response.headers.values()].join("\n")).not.toContain("secret detail");
  });
});
