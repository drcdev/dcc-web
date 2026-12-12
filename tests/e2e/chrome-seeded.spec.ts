// The site chrome from EmDash on the seeded fixture server (port 4321, project `e2e`; slice 9, tasks T026 to
// T028; contracts/public-routes.md GM1 to GM6, GC2 to GC4, G5 to G13, GI2; spec FR-006 to FR-008, FR-016 to
// FR-019, FR-021, SC-006). Written first and failing (Constitution I): the menus are still built from page
// files, the sitemap, robots and redirects are still static or built, and the not-found page is still a built
// asset. Every visitor request sends no cookies. Fixture slugs and texts are literals on purpose: the seed is
// test-owned content (docs/testing.md, "Real content in tests").
//
// Seeded menus (seed/fixtures.json): header = Home, Work with me, Writing (custom /writing/), Projects (custom
// /projects/), About, Contact, and "Fixture draft" (a link to a draft page, left out); footer = Privacy policy,
// Terms of use, Technology.
//
// Not covered here, with the layer that covers it:
//   - GM5, FR-007a (a menu read that throws answers the error page with no menu links, the site name still
//     linked home) and G9's failed-read 503: the seeded database cannot be made to fail, so they are held by
//     tests/component/ServerError.test.ts (T031) and tests/unit/site/sitemap.test.ts (T012).
//   - GM3's outside link and GM4's empty menu: seeding them would move the shell's pixels (research R14); the
//     unit test of `getSiteNavigation` (T011) and the component tests of the header and footer (T030) hold them.
import { test, expect, type APIResponse, type Page } from "@playwright/test";
import { REDIRECT_LINES } from "../fixtures/redirect-lines.ts";
import { expectThemeClass, setTheme } from "./color-theme.ts";
import { PRIMARY } from "./templates.ts";
import { PANEL_LEFT_OUT } from "./addresses.ts";
import { FIXTURE_SITE as SETTINGS } from "../helpers/fixture-settings.ts";

const ORIGIN = "https://www.doncoleman.ca";
const LOCAL = "http://localhost:4321";
const HEADER = PRIMARY.map(([label, href]) => ({ label, href }));
const FOOTER = [
  { label: "Privacy policy", href: "/privacy-policy/" },
  { label: "Terms of use", href: "/terms-of-use/" },
  { label: "Technology", href: "/technology/" },
];
const DRAFT_PATH = "/fixture-draft-page/";

const tagsOf = (response: APIResponse) =>
  (response.headers()["cache-tag"] ?? "").split(",").map((tag) => tag.trim()).filter(Boolean);

/** The header menu links (the site name link is not one), and the footer menu links (its first list). */
async function menus(page: Page) {
  const read = (selector: string) =>
    page.locator(selector).evaluateAll((links) => links.map((a) => ({ label: a.textContent?.trim() ?? "", href: a.getAttribute("href") ?? "" })));
  return { header: await read("header nav #primary-nav-list a"), footer: await read("footer ul >> nth=0 >> a") };
}

// One page of each kind that draws the shell.
const KINDS = [
  ["a page", "/work-with-me/"],
  ["the home page", "/"],
  ["a post", "/writing/every-part/"],
  ["a listing", "/writing/"],
  ["a project story", "/projects/every-part/"],
  ["the assessment page", "/interactive/wayfinder/"],
  ["the not-found page", "/no-such-page/"],
  ["the error page", "/500"],
] as const;
// The kinds that are cached.
const CACHED = [KINDS[2], KINDS[3], KINDS[4], KINDS[5]] as const;

test.describe("menus on every page (GM1 to GM3)", () => {
  for (const [kind, address] of KINDS) {
    test(`GM1 ${kind} draws the seeded header and footer menus in order and label`, async ({ page }) => {
      await page.goto(address);
      const { header, footer } = await menus(page);
      expect(header).toEqual(HEADER);
      expect(footer).toEqual(FOOTER);
      await expect(page.locator("header nav[aria-label=Main]")).toHaveCount(1);
    });
  }

  test("GM2 the link to a draft page is in no kind of page and its path is in no menu", async ({ page }) => {
    for (const [kind, address] of KINDS) {
      await page.goto(address);
      await expect(page.locator(`header a[href="${DRAFT_PATH}"], footer a[href="${DRAFT_PATH}"]`), kind).toHaveCount(0);
      await expect(page.getByRole("banner"), kind).not.toContainText("Fixture draft");
      await expect(page.getByRole("contentinfo"), kind).not.toContainText("Fixture draft");
    }
  });

  test("GM3 the custom links are drawn as written and every page link lands on its page's path", async ({ page }) => {
    await page.goto("/work-with-me/");
    const { header } = await menus(page);
    const byLabel = new Map(header.map((link) => [link.label, link.href]));
    expect(byLabel.get("Writing")).toBe("/writing/");
    expect(byLabel.get("Projects")).toBe("/projects/");
    expect(byLabel.get("Home")).toBe("/");
    expect(byLabel.get("Work with me")).toBe("/work-with-me/");
    expect(byLabel.get("About")).toBe("/about/");
    expect(byLabel.get("Contact")).toBe("/contact/");
    // Every link opens in the same tab (GM6).
    await expect(page.locator("header nav a[target], footer ul a[target]")).toHaveCount(0);
  });

  test("GM3 the current page and the current section are marked", async ({ page }) => {
    await page.goto("/writing/every-part/");
    await expect(page.locator('header nav a[href="/writing/"]')).toHaveAttribute("aria-current", "true");
    await page.goto("/projects/every-part/");
    await expect(page.locator('header nav a[href="/projects/"]')).toHaveAttribute("aria-current", "true");
    await page.goto("/contact/");
    await expect(page.locator('header nav a[href="/contact/"]')).toHaveAttribute("aria-current", "page");
    await expect(page.locator("header nav a[aria-current]")).toHaveCount(1);
  });

  test("G8 the wayfinder answers 200 on request with the current menus", async ({ page }) => {
    const response = await page.goto("/interactive/wayfinder/");
    expect(response?.status()).toBe(200);
    const { header, footer } = await menus(page);
    expect(header).toEqual(HEADER);
    expect(footer).toEqual(FOOTER);
  });
});

test.describe("menu cache tags (GC2)", () => {
  for (const [kind, address] of CACHED) {
    test(`GC2 ${kind} carries pages and both menu tags beside the tags it already had`, async ({ request }) => {
      const response = await request.get(address);
      expect(response.status()).toBe(200);
      const tags = tagsOf(response);
      for (const tag of ["pages", "emdash:menu:header", "emdash:menu:footer", "emdash:settings"]) expect(tags, tag).toContain(tag);
      if (address.startsWith("/writing/") || address.startsWith("/projects/")) {
        expect(tags.some((tag) => tag === "posts" || tag === "projects"), "its own collection tag").toBe(true);
      }
    });
  }
});

// Spec 066 (FR-003 to FR-006, SC-002): the site settings the seed holds (seed/fixtures.json, read through
// tests/helpers/fixture-settings.ts) reach the shell on a real EmDash. The Default Social Image is not seeded (the
// fixture's media are not records the settings can point at), so the share image is still the code fallback.
test.describe("site settings (spec 066)", () => {
  test("the header and footer name, the title suffix and og:site_name are the Site Title", async ({ page }) => {
    await page.goto("/work-with-me/");
    await expect(page.getByRole("banner").getByRole("link", { name: SETTINGS.name, exact: true })).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText(`© ${new Date().getFullYear()} ${SETTINGS.name}. All rights reserved.`);
    await expect(page).toHaveTitle(new RegExp(` · ${SETTINGS.name}$`));
    await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", SETTINGS.name);
  });

  test("the tagline is the default description of a page with none, and og:image is still og-default.png", async ({ page }) => {
    await page.goto("/work-with-me/");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", SETTINGS.description);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", SETTINGS.description);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /og-default\.png$/);
  });

  for (const [where, path, area] of [
    ["the footer", "/work-with-me/", "contentinfo"],
    ["the home card", "/", "main"],
    ["the contact page", "/contact/", "main"],
  ] as const) {
    test(`${where} links the two social addresses from the settings`, async ({ page }) => {
      await page.goto(path);
      const scope = page.getByRole(area);
      await expect(scope.locator(`a[href="${SETTINGS.github}"]`)).toHaveCount(1);
      await expect(scope.locator(`a[href="${SETTINGS.linkedin}"]`)).toHaveCount(1);
      await expect(page.locator('a[href="https://github.com/drcdev"]')).toHaveCount(0);
    });
  }
});

test.describe("category term cache tag (spec 062 FR-005)", () => {
  const TOPIC_PAGES = [
    ["a series page", "/writing/drift/"],
    ["a plain topic page with a post", "/writing/topics/compliant-data/"],
    ["a plain topic page", "/writing/topics/cloud-cost/"],
    ["the writing landing", "/writing/"],
    ["a post", "/writing/every-part/"],
    ["the home page", "/"],
  ] as const;
  for (const [kind, address] of TOPIC_PAGES) {
    test(`${kind} carries emdash:taxonomy:category beside its existing tags`, async ({ request }) => {
      const response = await request.get(address);
      expect(response.status()).toBe(200);
      const tags = tagsOf(response);
      for (const tag of ["emdash:taxonomy:category", "pages", "emdash:menu:header", "emdash:menu:footer"]) expect(tags, tag).toContain(tag);
    });
  }
});

test.describe("the sitemap (G9, G10, GC3)", () => {
  test("G9 /sitemap.xml holds one urlset with every expected address and no draft, 404, 500, preview or redirect source", async ({ request }) => {
    const response = await request.get("/sitemap.xml");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("xml");
    const xml = await response.text();
    expect(xml.match(/<urlset\b/g)).toHaveLength(1);
    expect(xml).not.toContain("<sitemapindex");
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]!);
    const origins = new Set(locs.map((loc) => new URL(loc).origin));
    expect(origins.size, "one origin").toBe(1);
    expect([ORIGIN, LOCAL]).toContain([...origins][0]);
    const addresses = locs.map((loc) => new URL(loc).pathname).sort();
    const generated = Array.from({ length: 13 }, (_, i) => `fixture-post-${String(i + 1).padStart(2, "0")}`);
    const posts = ["every-part", "fixture-no-alt", "fixture-both-series", "long-title", "text-only", ...generated, "built-in-blocks", "fixture-empty"];
    const expected = [
      "/", "/about/", "/contact/", "/work-with-me/", "/privacy-policy/", "/terms-of-use/", "/technology/",
      "/fixture-home-text/", "/contact-form/", "/built-in-blocks/", "/privacy/fixture-app/", "/fixture-no-alt-page/",
      "/fixture-h1-body/", "/fixture-about-short/", "/fixture-contact-plain/", "/fixture-missing-picture/", "/fixture-rich-page/",
      "/fixture-empty-default/", "/fixture-empty-home/", "/fixture-empty-about/", "/fixture-empty-contact/",
      "/writing/", "/writing/all/", "/writing/all/2/", "/writing/drift/", "/writing/convergence/",
      "/writing/topics/agentic-ai/", "/writing/topics/agentic-ai/2/", "/writing/topics/compliant-data/",
      "/writing/topics/technology-teams/", "/writing/topics/cloud-cost/",
      "/writing/topics/fixture-cards/", "/writing/topics/fixture-empty/",
      "/projects/", ...["minimal", "every-part", "every-setting", "fixture-project-01", "fixture-project-02", "fixture-project-03", "fixture-project-04", "retired", "retired-named", "retired-to-draft", "fixture-empty"].map((slug) => `/projects/${slug}/`),
      "/interactive/wayfinder/",
      ...posts.map((slug) => `/writing/${slug}/`),
    ]
      .filter((address) => !PANEL_LEFT_OUT.includes(address))
      .sort();
    expect(addresses).toEqual(expected);
    // Spec 058 (FR-009 to FR-011): the entries the fixture-only /seo-panel/ route marks noindex or gives a canonical naming another address are listed nowhere in the sitemap.
    for (const address of PANEL_LEFT_OUT) expect(addresses, address).not.toContain(address);
    for (const absent of [DRAFT_PATH, "/404", "/500", "/pages/", "/writing/fixture-old-address/", "/projects/draft/", "/writing/fixture-draft/"]) {
      expect(addresses, absent).not.toContain(absent);
    }
    expect(addresses.filter((address) => address.includes("_preview") || address.includes("?"))).toEqual([]);
  });

  test("GC3 the sitemap carries the pages, posts and projects tags", async ({ request }) => {
    const tags = tagsOf(await request.get("/sitemap.xml"));
    for (const tag of ["pages", "posts", "projects", "emdash:taxonomy:category"]) expect(tags, tag).toContain(tag);
  });

  test("G10 the three old sitemap addresses answer 301 to /sitemap.xml and another sitemap name answers an uncached 404", async ({ request }) => {
    for (const address of ["/sitemap-index.xml", "/sitemap-0.xml", "/sitemap-writing.xml"]) {
      const response = await request.get(address, { maxRedirects: 0 });
      expect(response.status(), address).toBe(301);
      expect(new URL(response.headers()["location"]!, LOCAL).pathname, address).toBe("/sitemap.xml");
      expect(response.headers()["cache-tag"], address).toBeUndefined();
    }
    const other = await request.get("/sitemap-pages.xml", { maxRedirects: 0 });
    expect(other.status()).toBe(404);
    expect(other.headers()["cloudflare-cdn-cache-control"] ?? "").toContain("no-store");
    expect(other.headers()["cache-tag"]).toBeUndefined();
  });
});

test.describe("robots (G11, GC3)", () => {
  test("G11 robots.txt allows everything and names the served host's /sitemap.xml, with no Disallow and no cache tag", async ({ request }) => {
    const response = await request.get("/robots.txt");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/plain");
    const lines = (await response.text()).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    expect(lines).toContain("User-agent: *");
    expect(lines).toContain("Allow: /");
    expect(lines.filter((line) => /^disallow:/i.test(line))).toEqual([]);
    const sitemap = lines.find((line) => /^sitemap:/i.test(line));
    // FR-017: the line names the host served (the 4321 origin), never production's, so a hard-coded www fails here.
    expect(sitemap).toBe(`Sitemap: ${LOCAL}/sitemap.xml`);
    // GC3: no content tag. Astro adds one `astro-path:<pathname>` tag to every response its route cache covers (GC1 puts
    // `/robots.txt` under a route rule), so that auto tag is the only one allowed.
    expect(tagsOf(response).filter((tag) => !tag.startsWith("astro-path:"))).toEqual([]);
  });
});

test.describe("redirects (G12, G13)", () => {
  for (const line of REDIRECT_LINES) {
    test(`G12 ${line.source} answers ${line.status} to ${line.destination}`, async ({ request }) => {
      // A splat source keeps the rest of the address (the two topic sources).
      const rest = "rest/of/it";
      const source = line.source.replace("*", rest);
      const destination = line.destination.replace(":splat", rest);
      const response = await request.get(source, { maxRedirects: 0 });
      expect(response.status()).toBe(line.status);
      expect(new URL(response.headers()["location"]!, LOCAL).pathname).toBe(destination);
      expect(response.headers()["cache-tag"], "a redirect carries no Cache-Tag").toBeUndefined();
      expect(response.headers()["set-cookie"]).toBeUndefined();
    });
  }

  // T060c: a splat source asked with a trailing slash keeps it, as the old `:splat` did (`2/` stays `2/`).
  for (const line of REDIRECT_LINES.filter((l) => l.source.endsWith("*"))) {
    test(`G12 ${line.source} with a trailing-slash rest answers ${line.status} to the same rest, slash kept`, async ({ request }) => {
      const rest = "rest/of/it/";
      const response = await request.get(line.source.replace("*", rest), { maxRedirects: 0 });
      expect(response.status()).toBe(line.status);
      expect(new URL(response.headers()["location"]!, LOCAL).pathname).toBe(line.destination.replace(":splat", rest));
      expect(response.headers()["cache-tag"], "a redirect carries no Cache-Tag").toBeUndefined();
      expect(response.headers()["set-cookie"]).toBeUndefined();
    });
  }

  test("G13 an old address with no mapping answers 404", async ({ request }) => {
    for (const address of ["/convergence/2025/no-such-ghost-post/", "/drift/2025/no-such-ghost-post", "/news/2025/no-such-ghost-post/"]) {
      expect((await request.get(address, { maxRedirects: 0 })).status(), address).toBe(404);
    }
  });
});

test.describe("indexing in production (GI2)", () => {
  test("GI2 with SITE_ENVIRONMENT unset, published pages, listings, the assessment page, the sitemap and robots carry no no-index signal", async ({ request }) => {
    for (const address of ["/", "/about/", "/work-with-me/", "/writing/", "/writing/every-part/", "/projects/", "/projects/every-part/", "/interactive/wayfinder/", "/sitemap.xml", "/robots.txt"]) {
      const response = await request.get(address);
      expect(response.status(), address).toBe(200);
      expect(response.headers()["x-robots-tag"] ?? "", address).not.toContain("noindex");
      if ((response.headers()["content-type"] ?? "").includes("html")) {
        expect(await response.text(), address).not.toMatch(/<meta[^>]+name="robots"[^>]*noindex/i);
      }
    }
  });

  test("GI2 the 404, the 500 and a draft preview carry the meta tag", async ({ request }) => {
    const draft = await (await request.get("/preview-link/?collection=pages&slug=fixture-draft-page")).json() as { path: string };
    for (const address of ["/no-such-page/", "/500", draft.path]) {
      const html = await (await request.get(address)).text();
      expect(html, address).toMatch(/<meta[^>]+name="robots"[^>]*noindex/i);
    }
  });
});

test.describe("the not-found page (G5 to G7, G13, SC-006)", () => {
  async function notFound(request: Page["request"], address: string) {
    const response = await request.get(address, { maxRedirects: 0 });
    return { response, body: await response.text() };
  }

  test("G6 an unknown address, a draft page's address and an address under a page answer the site's not-found page, never cached", async ({ page }) => {
    for (const address of ["/no-such-page/", DRAFT_PATH, "/about/nothing/"]) {
      const response = await page.goto(address);
      expect(response?.status(), address).toBe(404);
      await expect(page.locator("main h1"), address).toHaveText("Page not found");
      const { header, footer } = await menus(page);
      expect(header, address).toEqual(HEADER);
      expect(footer, address).toEqual(FOOTER);
      await expect(page.locator('meta[name="robots"]'), address).toHaveAttribute("content", /noindex/);
      await expect(page.locator('link[rel="canonical"]'), address).toHaveCount(0);
      const headers = response!.headers();
      expect(headers["cloudflare-cdn-cache-control"] ?? "", address).toContain("no-store");
      expect(headers["cache-tag"], address).toBeUndefined();
    }
  });

  test("G6 an address the path rule can never hold gets the same page and status", async ({ request }) => {
    const reference = await notFound(request, "/no-such-page/");
    expect(reference.response.status()).toBe(404);
    for (const address of ["/wp-login.php", "/.env"]) {
      const { response, body } = await notFound(request, address);
      expect(response.status(), address).toBe(404);
      expect(body, address).toContain("Page not found");
      expect(response.headers()["cache-tag"], address).toBeUndefined();
      expect(response.headers()["cloudflare-cdn-cache-control"] ?? "", address).toContain("no-store");
    }
  });

  test("G7 a draft and an absent address are indistinguishable", async ({ request }) => {
    const draft = await notFound(request, DRAFT_PATH);
    const absent = await notFound(request, "/fixture-absent-page/");
    expect(draft.response.status()).toBe(404);
    expect(absent.response.status()).toBe(404);
    // The pages differ only by nothing: same body, same cache headers.
    expect(draft.body).toBe(absent.body);
    expect(draft.response.headers()["cloudflare-cdn-cache-control"]).toBe(absent.response.headers()["cloudflare-cdn-cache-control"]);
    expect(draft.response.headers()["cache-tag"]).toBe(absent.response.headers()["cache-tag"]);
  });

  test("G13 the not-found answer carries no cookie", async ({ request }) => {
    const { response } = await notFound(request, "/convergence/2025/no-such-ghost-post/");
    expect(response.status()).toBe(404);
    expect(response.headers()["set-cookie"]).toBeUndefined();
  });
});

// Ported from the removed tests/e2e/not-found.spec.ts and writing-redirects.spec.ts (slice 9, T054, FR-024). The old
// rows ran on the 4321 server, where Cloudflare's static 404 handling answered; the 404 is drawn on request now (FR-006a),
// so they run here. Same addresses, same expectations. The old "built addresses return 200" row is G1 in
// pages-seeded.spec.ts (every page) and G11 above (robots.txt).
// Retired Ghost blog addresses that no redirect maps (the mapped ones are G12), Ghost-only addresses (FR-019,
// FR-027a) and the Services and Speaking pages that merged into Work with me (FR-007, SC-003).
const RETIRED_ADDRESSES = ["/drift/2025/x/", "/topic/x/"] as const;
const GHOST_ADDRESSES = ["/tag/x/", "/author/x/", "/rss/", "/ghost/", "/2024/05/an-old-ghost-post/"] as const;
const REMOVED_PAGES = ["/services/", "/services", "/services/x/", "/speaking/", "/speaking", "/speaking/x/"] as const;
const NOT_FOUND_ADDRESSES = [...RETIRED_ADDRESSES, ...GHOST_ADDRESSES, ...REMOVED_PAGES] as const;

test.describe("not-found status and content (ported from not-found.spec.ts)", () => {
  for (const path of NOT_FOUND_ADDRESSES) {
    test(`NF ${path} returns HTTP 404`, async ({ request }) => {
      expect((await request.get(path)).status()).toBe(404);
    });

    test(`NF ${path} shows the not-found page inside the shell`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
      await expect(page.getByRole("banner")).toHaveCount(1);
      await expect(page.getByRole("contentinfo")).toHaveCount(1);
    });
  }

  test("NF the not-found page renders in the visitor's currently-chosen theme", async ({ page }) => {
    await setTheme(page, "light");
    await page.goto(NOT_FOUND_ADDRESSES[0]);
    await expectThemeClass(page, "light");
    await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  });

  // FR-007, SC-003: removed with no redirect.
  for (const path of REMOVED_PAGES) {
    test(`NF ${path} is a 404 with no redirect`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status()).toBe(404);
      expect(response.headers()["location"]).toBeUndefined();
    });
  }

  for (const path of GHOST_ADDRESSES) {
    test(`NF ${path} is a 404 with no redirect`, async ({ request }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status()).toBe(404);
      expect(response.headers()["location"]).toBeUndefined();
    });

    test(`NF ${path} explains the page does not exist, links home and has one main heading`, async ({ page }) => {
      await page.goto(path);
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(main.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
      await expect(main).toContainText(/nothing here/i);
      await expect(main).toContainText(/older blog addresses/i);
      await expect(main).toContainText(/not carried over/i);
      await expect(main.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");
    });
  }
});

// Ported from the removed tests/e2e/writing-redirects.spec.ts (spec 013 FR-008a): the four topic 301s, kept as the same
// addresses (G12 above holds every source line, with a splat rest of "rest/of/it"), and the page past the last page.
for (const [from, to] of [
  ["/writing/topics/drift", "/writing/drift/"],
  ["/writing/topics/drift/", "/writing/drift/"],
  ["/writing/topics/drift/2/", "/writing/drift/2/"],
  ["/writing/topics/convergence/", "/writing/convergence/"],
] as const) {
  test(`G12 topic address ${from} answers 301 to ${to}`, async ({ request }) => {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status()).toBe(301);
    // Exact, trailing slash included, as the old `_redirects` splat answered (FR-018, T060c).
    expect(new URL(response.headers().location!, LOCAL).pathname).toBe(to);
  });
}

test("G12 following the redirect for a page past the last ends on the not-found page with status 404", async ({ request }) => {
  const response = await request.get("/writing/topics/drift/99/");
  expect(response.status()).toBe(404);
  expect(new URL(response.url()).pathname).toBe("/writing/drift/99/");
});
