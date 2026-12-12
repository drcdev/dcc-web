// Component tests for src/components/Seo.astro (contracts/head-metadata.md;
// data-model.md PageMetadata/SiteConfig; FR-017, FR-017b, FR-017c, FR-019).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Seo from "../../src/components/Seo.astro";
import { site } from "../../src/config/site.ts";
import { byName, meta, textOf } from "./html.ts";

const ORIGIN = "https://example.test";

// The Worker's environment (slice 9, FR-019, GI1): the default noindex follows SITE_ENVIRONMENT, read per request
// from `cloudflare:workers`, never the build variables. Unset is production.
const { mockEnv } = vi.hoisted(() => ({ mockEnv: {} as Record<string, string | undefined> }));
vi.mock("cloudflare:workers", () => ({ env: mockEnv }));
beforeEach(() => {
  for (const key of Object.keys(mockEnv)) delete mockEnv[key];
});

async function render(props: Record<string, unknown> = {}, path = "/about/") {
  const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
  return container.renderToString(Seo, {
    props,
    request: new Request(`${ORIGIN}${path}`),
  });
}

function content(html: string, key: "name" | "property", value: string): string | undefined {
  const found = meta(html, key, value);
  expect(found, `${key}=${value}`).toHaveLength(1);
  return found[0]!.attrs.content;
}

describe("site config defaults", () => {
  it("matches data-model.md SiteConfig", () => {
    expect(site.name).toBe("Don Coleman");
    expect(site.defaultDescription.trim().length).toBeGreaterThan(0);
    expect(site.defaultImage).toBe("/og-default.png");
    expect(site.defaultImageAlt).toBe("Don Coleman");
    expect(site.locale).toBe("en_CA");
    expect(site.copyrightName).toBe("Don Coleman");
  });
});

describe("Seo with defaults", () => {
  it('renders the site name alone as the title on a page with no title ("home")', async () => {
    const html = await render({}, "/");
    expect(textOf(html, "title")).toBe("Don Coleman");
    expect(content(html, "property", "og:title")).toBe("Don Coleman");
  });

  it("renders the default description, OG and twitter tags", async () => {
    const html = await render({}, "/");
    expect(content(html, "name", "description")).toBe(site.defaultDescription);
    expect(content(html, "property", "og:description")).toBe(site.defaultDescription);
    expect(content(html, "property", "og:type")).toBe("website");
    expect(content(html, "property", "og:site_name")).toBe("Don Coleman");
    expect(content(html, "property", "og:locale")).toBe("en_CA");
    expect(content(html, "name", "twitter:card")).toBe("summary_large_image");
  });

  it("renders the default image as an absolute URL with alt text", async () => {
    const html = await render({}, "/");
    expect(content(html, "property", "og:image")).toBe(`${ORIGIN}/og-default.png`);
    expect(content(html, "property", "og:image:alt")).toBe("Don Coleman");
  });

  it("renders canonical and og:url as the origin plus the current path", async () => {
    const html = await render({}, "/about/");
    const canonical = byName(html, "link").filter((l) => l.attrs.rel === "canonical");
    expect(canonical).toHaveLength(1);
    expect(canonical[0]!.attrs.href).toBe(`${ORIGIN}/about/`);
    expect(content(html, "property", "og:url")).toBe(`${ORIGIN}/about/`);
  });

  it("takes a full canonical address through canonicalPath for the canonical link and og:url (spec 058, FR-005)", async () => {
    const html = await render({ canonicalPath: "https://elsewhere.test/other/" }, "/about/");
    expect(byName(html, "link").find((l) => l.attrs.rel === "canonical")!.attrs.href).toBe("https://elsewhere.test/other/");
    expect(content(html, "property", "og:url")).toBe("https://elsewhere.test/other/");
  });

  it("asks search engines not to index the page when SITE_ENVIRONMENT is set, and not otherwise (FR-019, GI1, GI2)", async () => {
    mockEnv.SITE_ENVIRONMENT = "preview";
    expect(content(await render(), "name", "robots")).toBe("noindex");
    delete mockEnv.SITE_ENVIRONMENT;
    expect(meta(await render(), "name", "robots")).toHaveLength(0);
  });

  // Slice 9 (FR-016, G9): the one sitemap is /sitemap.xml; the index of the build-time sitemap is gone.
  it("links the sitemap at /sitemap.xml", async () => {
    const html = await render();
    const sitemap = byName(html, "link").filter((l) => l.attrs.rel === "sitemap");
    expect(sitemap).toHaveLength(1);
    expect(sitemap[0]!.attrs.href).toBe("/sitemap.xml");
  });
});

describe("Seo with overrides", () => {
  it('formats a page title as "{title} · Don Coleman" and keeps og:title without the suffix', async () => {
    const html = await render({ title: "About" });
    expect(textOf(html, "title")).toBe("About · Don Coleman");
    expect(content(html, "property", "og:title")).toBe("About");
  });

  it("overrides the description field by field", async () => {
    const html = await render({ description: "About Don." });
    expect(content(html, "name", "description")).toBe("About Don.");
    expect(content(html, "property", "og:description")).toBe("About Don.");
    expect(content(html, "property", "og:image")).toBe(`${ORIGIN}/og-default.png`);
  });

  it("overriding only the image keeps the default description", async () => {
    const html = await render({ image: "/images/about.png", imageAlt: "Don speaking" });
    expect(content(html, "property", "og:image")).toBe(`${ORIGIN}/images/about.png`);
    expect(content(html, "property", "og:image:alt")).toBe("Don speaking");
    expect(content(html, "name", "description")).toBe(site.defaultDescription);
  });

  it("keeps an already absolute image URL", async () => {
    const html = await render({ image: `${ORIGIN}/x.png`, imageAlt: "X" });
    expect(content(html, "property", "og:image")).toBe(`${ORIGIN}/x.png`);
  });

  it("omits canonical and og:url when canonical is false (not-found page, FR-017c)", async () => {
    // The not-found page passes noindex itself: the default follows the environment, which is production here (FR-019).
    const html = await render({ title: "Page not found", canonical: false, noindex: true }, "/404/");
    expect(byName(html, "link").filter((l) => l.attrs.rel === "canonical")).toHaveLength(0);
    expect(meta(html, "property", "og:url")).toHaveLength(0);
    expect(content(html, "name", "robots")).toBe("noindex");
    expect(content(html, "property", "og:image")).toBe(`${ORIGIN}/og-default.png`);
  });

  it("escapes metadata values", async () => {
    const html = await render({ title: 'A "quoted" <title>' });
    expect(html).not.toContain("<title>A \"quoted\" <title>");
    expect(textOf(html, "title")).toBe('A "quoted" <title> · Don Coleman');
  });
});

describe("Seo article times (FR-030)", () => {
  const publishedTime = new Date("2026-08-27");
  const modifiedTime = new Date("2026-09-15");

  it("emits article:published_time and article:modified_time for an article", async () => {
    const html = await render({ title: "A post", type: "article", publishedTime, modifiedTime }, "/writing/a-post/");
    expect(content(html, "property", "og:type")).toBe("article");
    expect(content(html, "property", "article:published_time")).toBe("2026-08-27");
    expect(content(html, "property", "article:modified_time")).toBe("2026-09-15");
  });

  it("omits article:modified_time when there is none", async () => {
    const html = await render({ title: "A post", type: "article", publishedTime }, "/writing/a-post/");
    expect(meta(html, "property", "article:modified_time")).toHaveLength(0);
    expect(content(html, "property", "article:published_time")).toBe("2026-08-27");
  });

  it("emits neither on a website page, even when given", async () => {
    const html = await render({ publishedTime, modifiedTime });
    expect(meta(html, "property", "article:published_time")).toHaveLength(0);
    expect(meta(html, "property", "article:modified_time")).toHaveLength(0);
  });
});

// Slice 8 (T041; FR-008a, FR-015): a canonical link never carries a query string, so a draft preview opened on a
// signed link (`?_preview=...`) and a listing opened with a stray query both point at the plain public address.
// This already holds (the address is built from the path), so these are guards that the switch keeps it.
describe("Seo canonical link and a query string (FR-008a)", () => {
  it("drops the preview token from the canonical link and og:url", async () => {
    const html = await render({ title: "A draft", type: "article" }, "/writing/a-draft/?_preview=signed-token");
    expect(byName(html, "link").find((l) => l.attrs.rel === "canonical")!.attrs.href).toBe(`${ORIGIN}/writing/a-draft/`);
    expect(content(html, "property", "og:url")).toBe(`${ORIGIN}/writing/a-draft/`);
    expect(html).not.toContain("signed-token");
  });

  it("drops any other query string, so page 2 keeps its own address", async () => {
    const html = await render({ title: "Writing" }, "/writing/all/2/?utm_source=x");
    expect(byName(html, "link").find((l) => l.attrs.rel === "canonical")!.attrs.href).toBe(`${ORIGIN}/writing/all/2/`);
  });
});

// The default follows SITE_ENVIRONMENT (FR-019, GI1); an explicit noindex wins (the 404, the 500 and a draft preview).
describe("Seo robots meta follows the environment", () => {
  afterEach(() => {
    vi.doUnmock("cloudflare:workers");
    vi.resetModules();
  });

  async function renderIn(env: Record<string, string>, props: Record<string, unknown> = {}) {
    vi.resetModules();
    vi.doMock("cloudflare:workers", () => ({ env }));
    const { default: FreshSeo } = await import("../../src/components/Seo.astro");
    const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
    return container.renderToString(FreshSeo, { props, request: new Request(`${ORIGIN}/about/`) });
  }

  it("leaves the robots meta tag out when SITE_ENVIRONMENT is unset or empty (production)", async () => {
    expect(meta(await renderIn({}), "name", "robots")).toHaveLength(0);
    expect(meta(await renderIn({ SITE_ENVIRONMENT: "" }), "name", "robots")).toHaveLength(0);
  });

  it("is not decided by the build variables: a main Workers Builds build with no SITE_ENVIRONMENT is production", async () => {
    expect(meta(await renderIn({ WORKERS_CI: "1", WORKERS_CI_BRANCH: "042-sample-feature" }), "name", "robots")).toHaveLength(0);
  });

  it.each(["preview", "previw"])("adds noindex when SITE_ENVIRONMENT is %s", async (value) => {
    expect(content(await renderIn({ SITE_ENVIRONMENT: value }), "name", "robots")).toBe("noindex");
  });

  it("lets an explicit noindex win on production (draft preview, 404, 500)", async () => {
    expect(content(await renderIn({}, { noindex: true }), "name", "robots")).toBe("noindex");
  });
});

// Spec 066 (FR-003, FR-004): the site name and the default description come in as props.
describe("settings props", () => {
  it("uses the given site name in the title suffix, the home title and og:site_name", async () => {
    const page = await render({ title: "About", siteName: "Another Name" });
    expect(textOf(page, "title")).toBe("About · Another Name");
    expect(content(page, "property", "og:site_name")).toBe("Another Name");
    const home = await render({ siteName: "Another Name" }, "/");
    expect(textOf(home, "title")).toBe("Another Name");
    expect(content(home, "property", "og:title")).toBe("Another Name");
  });

  it("uses the given default description when the page has none, and the page's own when it has", async () => {
    const page = await render({ defaultDescription: "A tagline." });
    expect(content(page, "name", "description")).toBe("A tagline.");
    expect(content(page, "property", "og:description")).toBe("A tagline.");
    const own = await render({ defaultDescription: "A tagline.", description: "Its own." });
    expect(content(own, "name", "description")).toBe("Its own.");
  });

  it("draws the code values when the props are omitted", async () => {
    const page = await render({ title: "About" });
    expect(textOf(page, "title")).toBe(`About · ${site.name}`);
    expect(content(page, "name", "description")).toBe(site.defaultDescription);
  });
});
