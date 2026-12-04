// The error page of the on-request routes, `src/pages/500.astro`, and the shared failure path those routes use
// when a read of the content database throws (slice 8, T055, T058; FR-024e, FR-002a, FR-008a; contracts/post-rendering.md
// L5). Written first and failing: neither exists yet. Layer: component, because the seeded server cannot make its
// database fail, so the failure path is checked as a function of the route helper
// (`src/lib/cms/failure.ts`, `answerReadFailure(context)`: it rewrites to the error page and answers 500 with
// `Cloudflare-CDN-Cache-Control: no-store` and `Cache-Control: no-store`), and the page by the Container API.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { importSource } from "../helpers/source.ts";
import { byName, classList, meta, textOf } from "./html.ts";

// The page reads its menus from the content collections, which a component test does not sync.
vi.mock("../../src/lib/pages", () => ({
  getNavigation: async () => ({
    header: [{ label: "Home", href: "/", kind: "primary" }],
    footer: [{ label: "Privacy policy", href: "/privacy-policy/", kind: "footer" }],
  }),
}));

const ORIGIN = "https://example.test";

describe("500 page", () => {
  let html = "";
  beforeAll(async () => {
    const { default: ServerError } = await importSource("src/pages/500.astro");
    const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
    html = await container.renderToString(ServerError, { request: new Request(`${ORIGIN}/writing/one/`) });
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

describe("the shared failure path", () => {
  const context = () => ({
    request: new Request(`${ORIGIN}/writing/one/`),
    rewrite: vi.fn(async () => new Response("<h1>Something went wrong</h1>", { status: 200, headers: { "Content-Type": "text/html" } })),
  });

  it("answers status 500 with the error page", async () => {
    const { answerReadFailure } = await importSource("src/lib/cms/failure.ts");
    const ctx = context();
    const response: Response = await answerReadFailure(ctx, new Error("D1 is unavailable"));
    expect(response.status).toBe(500);
    expect(await response.text()).toContain("Something went wrong");
  });

  it("is never cached: Cloudflare-CDN-Cache-Control no-store and no shared-cache lifetime (FR-002a, C8)", async () => {
    const { answerReadFailure } = await importSource("src/lib/cms/failure.ts");
    const response: Response = await answerReadFailure(context(), new Error("D1 is unavailable"));
    expect(response.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect(response.headers.get("Cache-Control") ?? "").not.toMatch(/max-age=[1-9]|s-maxage|stale-while-revalidate/);
    expect(response.headers.get("Cache-Tag")).toBeNull();
  });

  it("does not put the cause in the response", async () => {
    const { answerReadFailure } = await importSource("src/lib/cms/failure.ts");
    const response: Response = await answerReadFailure(context(), new Error("D1 is unavailable: secret detail"));
    const body = await response.text();
    expect(body + [...response.headers.values()].join("\n")).not.toContain("secret detail");
  });
});
