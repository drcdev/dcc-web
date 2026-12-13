// Unit tests for astro.config.mjs's build-environment-dependent `site` value
// (contracts/site-origin.md, R2). Re-imports the config module fresh for each
// environment so each test sees the value astro.config.mjs computes at that
// moment.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fontProviders } from "astro/config";
import { resolveSiteOrigin } from "../../../src/lib/site-origin.ts";
import { INTER_UNICODE_RANGE, MONO_FALLBACK_STACK, SYSTEM_FONT_STACK } from "../../../src/lib/fonts/charset.ts";

const ORIGINAL_ENV = { ...process.env };

async function importFreshConfig() {
  vi.resetModules();
  return (await import("../../../astro.config.mjs")).default;
}

describe("astro.config.mjs site resolution", () => {
  beforeEach(() => {
    delete process.env.WORKERS_CI;
    delete process.env.WORKERS_CI_BRANCH;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("defaults to https://www.doncoleman.ca with no WORKERS_CI", async () => {
    const config = await importFreshConfig();
    expect(config.site).toBe("https://www.doncoleman.ca");
  });

  it("resolves to https://www.doncoleman.ca when WORKERS_CI=1 and branch is main", async () => {
    process.env.WORKERS_CI = "1";
    process.env.WORKERS_CI_BRANCH = "main";
    const config = await importFreshConfig();
    expect(config.site).toBe("https://www.doncoleman.ca");
  });

  it("resolves via resolveSiteOrigin for a non-main branch", async () => {
    process.env.WORKERS_CI = "1";
    process.env.WORKERS_CI_BRANCH = "002-site-foundation";
    const config = await importFreshConfig();

    const setupConfigPath = fileURLToPath(new URL("../../../setup/config.json", import.meta.url));
    const setupConfig = JSON.parse(readFileSync(setupConfigPath, "utf-8"));
    const expected = resolveSiteOrigin(
      { WORKERS_CI: "1", WORKERS_CI_BRANCH: "002-site-foundation" },
      setupConfig,
    );
    expect(config.site).toBe(expected);
  });

  it("sets trailingSlash to ignore", async () => {
    const config = await importFreshConfig();
    expect(config.trailingSlash).toBe("ignore");
  });

  // Slice 9 (specs/055-pages-from-emdash FR-016, R3): the site serves its own /sitemap.xml on request, and the
  // build-time sitemap lists only prerendered pages, of which none is left. The integration is removed.
  it("registers no @astrojs/sitemap integration and none of its options (FR-016)", async () => {
    const config = (await importFreshConfig()) as unknown as { integrations: Array<{ name?: string }> };
    const names = (config.integrations ?? []).map((integration) => integration?.name);
    expect(names).not.toContain("@astrojs/sitemap");
    const source = readFileSync(fileURLToPath(new URL("../../../astro.config.mjs", import.meta.url)), "utf-8");
    expect(source).not.toMatch(/@astrojs\/sitemap|drawnOnRequest|draftPages|customSitemaps/);
  });

  // Slice 9 (FR-018, G12, R9): the old-site redirects are the Astro `redirects` config, from one module.
  it("takes its redirects from src/config/redirects.ts (G12)", async () => {
    const { redirects } = await import("../../../src/config/redirects.ts");
    const config = (await importFreshConfig()) as unknown as { redirects?: Record<string, unknown> };
    expect(Object.keys(redirects).length).toBeGreaterThan(0);
    expect(config.redirects).toEqual(redirects);
  });

  it("registers the Tailwind Vite plugin", async () => {
    const config = (await importFreshConfig()) as unknown as {
      vite?: { plugins?: unknown[] };
    };
    const plugins: Array<{ name?: string }> = [];
    const collect = (value: unknown): void => {
      if (Array.isArray(value)) {
        for (const item of value) collect(item);
      } else if (value && typeof value === "object") {
        plugins.push(value as { name?: string });
      }
    };
    collect(config.vite?.plugins ?? []);
    const hasTailwindPlugin = plugins.some((plugin) => plugin?.name?.startsWith("@tailwindcss/vite"));
    expect(hasTailwindPlugin).toBe(true);
  });

  // Slice 11 (RM4, FR-023): no content file is read, so nothing needs an MDX integration, a Markdown
  // processor, Shiki settings or the step that pruned unreferenced content images.
  it("registers no MDX integration and sets no Markdown options (RM4)", async () => {
    const config = (await importFreshConfig()) as unknown as { integrations: Array<{ name?: string }>; markdown?: unknown };
    const names = config.integrations.flat().map((integration) => integration?.name);
    expect(names).not.toContain("@astrojs/mdx");
    expect(config.markdown).toBeUndefined();
  }, 60_000);

  it("names no MDX, Markdown processor or draft-asset pruning in the config source (RM4)", () => {
    const source = readFileSync(fileURLToPath(new URL("../../../astro.config.mjs", import.meta.url)), "utf-8");
    expect(source).not.toMatch(/@astrojs\/mdx|markdown-satteri|satteri\(|\bmdx\(/);
    expect(source).not.toMatch(/pruneDraftAssets|prune-unreferenced-assets/);
    expect(source).not.toMatch(/\bmarkdown\s*:/);
  });

  it.each(["@astrojs/mdx", "@astrojs/markdown-satteri", "satteri", "@astrojs/sitemap"])("names %s in no direct dependency (RM3)", (name) => {
    const pkg = JSON.parse(readFileSync(fileURLToPath(new URL("../../../package.json", import.meta.url)), "utf-8")) as {
      dependencies?: object;
      devDependencies?: object;
    };
    expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })).not.toContain(name);
  });
});

// Self-hosted Inter through Astro's Fonts API (FR-001, FR-002, FR-005, FR-006).
describe("fonts", () => {
  type Variant = { weight: number | string; style: string; src: string[]; display?: string; unicodeRange?: string[] };
  type Family = {
    name: string;
    cssVariable: string;
    provider: { name: string };
    fallbacks: string[];
    optimizedFallbacks: boolean;
    options: { variants: Variant[] };
  };

  async function inter(): Promise<Family> {
    const config = (await importFreshConfig()) as unknown as { fonts?: Family[] };
    // Two families since feature 019 (FR-001, FR-005); this supersedes the length-1 check of 018.
    expect(config.fonts).toHaveLength(2);
    return config.fonts![0]!;
  }

  async function mono(): Promise<Family> {
    const config = (await importFreshConfig()) as unknown as { fonts?: Family[] };
    expect(config.fonts).toHaveLength(2);
    return config.fonts![1]!;
  }

  it("declares one Inter family from the local provider on --font-inter", async () => {
    const family = await inter();
    expect(family.name).toBe("Inter");
    expect(family.cssVariable).toBe("--font-inter");
    expect(family.provider.name).toBe(fontProviders.local().name);
  });

  it("has four variants from src/assets/fonts, with swap and the shared unicode-range", async () => {
    const { variants } = (await inter()).options;
    expect(variants.map((v) => [String(v.weight), v.style, v.src])).toEqual([
      ["400", "normal", ["./src/assets/fonts/Inter-Regular.woff2"]],
      ["400", "italic", ["./src/assets/fonts/Inter-Italic.woff2"]],
      ["700", "normal", ["./src/assets/fonts/Inter-Bold.woff2"]],
      ["700", "italic", ["./src/assets/fonts/Inter-BoldItalic.woff2"]],
    ]);
    for (const variant of variants) {
      expect(variant.display).toBe("swap");
      expect(variant.unicodeRange).toEqual([...INTER_UNICODE_RANGE]);
    }
  });

  it("falls back to today's system stack, generic last, with optimized fallbacks on", async () => {
    const family = await inter();
    expect(family.fallbacks).toEqual([...SYSTEM_FONT_STACK]);
    expect(family.fallbacks.at(-1)).toBe("sans-serif");
    expect(family.optimizedFallbacks).toBe(true);
  });

  it("declares JetBrains Mono from the local provider on --font-jetbrains-mono (M01, M02)", async () => {
    const family = await mono();
    expect(family.name).toBe("JetBrains Mono");
    expect(family.cssVariable).toBe("--font-jetbrains-mono");
    expect(family.provider.name).toBe(fontProviders.local().name);
  });

  it("has four mono variants from src/assets/fonts/jetbrains-mono, with swap and the shared unicode-range", async () => {
    const { variants } = (await mono()).options;
    const dir = "./src/assets/fonts/jetbrains-mono/";
    expect(variants.map((v) => [String(v.weight), v.style, v.src])).toEqual([
      ["400", "normal", [`${dir}JetBrainsMono-Regular.woff2`]],
      ["400", "italic", [`${dir}JetBrainsMono-Italic.woff2`]],
      ["700", "normal", [`${dir}JetBrainsMono-Bold.woff2`]],
      ["700", "italic", [`${dir}JetBrainsMono-BoldItalic.woff2`]],
    ]);
    for (const variant of variants) {
      expect(variant.display).toBe("swap");
      expect(variant.unicodeRange).toEqual([...INTER_UNICODE_RANGE]);
    }
  });

  it("falls back to the mono stack, generic last, with optimized fallbacks on (M03)", async () => {
    const family = await mono();
    expect(family.fallbacks).toEqual([...MONO_FALLBACK_STACK]);
    expect(family.fallbacks.at(-1)).toBe("monospace");
    expect(family.optimizedFallbacks).toBe(true);
  });
});

describe("astro.config.mjs PUBLIC_TURNSTILE_SITE_KEY (research R6)", () => {
  beforeEach(() => {
    delete process.env.WORKERS_CI;
    delete process.env.WORKERS_CI_BRANCH;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  type Field = { context: string; access: string; type: string; default?: string; optional?: boolean };
  const field = async () =>
    ((await importFreshConfig()).env?.schema as unknown as Record<string, Field> | undefined)?.PUBLIC_TURNSTILE_SITE_KEY;

  it("is a public client string", async () => {
    expect(await field()).toMatchObject({ context: "client", access: "public", type: "string" });
  });

  it("defaults to Cloudflare's always-pass test key outside Workers Builds", async () => {
    expect((await field())?.default).toBe("1x00000000000000000000AA");
  });

  it("has no default under Workers Builds, so a missing variable fails the build", async () => {
    process.env.WORKERS_CI = "1";
    process.env.WORKERS_CI_BRANCH = "main";
    const key = await field();
    expect(key?.default).toBeUndefined();
    expect(key?.optional).not.toBe(true);
  });
});

// The CMS in the Astro config (slice 5, contracts/configuration.md A2 to A5). EmDash keeps the
// options it was given private, so they are read from src/lib/emdash-options.ts, the module that
// astro.config.mjs passes to `emdash()`.
describe("EmDash in astro.config.mjs", () => {
  const setup = JSON.parse(readFileSync(fileURLToPath(new URL("../../../setup/config.json", import.meta.url)), "utf-8")) as {
    accessTeamDomain: string;
  };

  it("registers the React and EmDash integrations (A2)", async () => {
    const config = (await importFreshConfig()) as unknown as { integrations: Array<{ name?: string }> };
    const names = config.integrations.map((integration) => integration?.name);
    expect(names).toContain("@astrojs/react");
    expect(names).toContain("emdash");
  }, 60_000);

  it("passes emdash() the options module, so the tests read what the build uses (A2)", () => {
    const source = readFileSync(fileURLToPath(new URL("../../../astro.config.mjs", import.meta.url)), "utf-8");
    expect(source).toMatch(/emdash\(\s*emdashOptions\(/);
  });

  it("holds the CMS to D1, R2 and Cloudflare Access, with every optional feature off (A3)", async () => {
    const { emdashOptions } = await import("../../../src/lib/emdash-options.ts");
    const options = emdashOptions(setup.accessTeamDomain) as unknown as { database: { entrypoint: string }; storage: { entrypoint: string } } & Record<string, unknown>;
    expect(options.database).toMatchObject({ config: { binding: "CONTENT_DB" } });
    expect(options.database.entrypoint).toMatch(/d1$/);
    expect(options.storage).toMatchObject({ config: { binding: "MEDIA" } });
    expect(options.storage.entrypoint).toMatch(/r2$/);
    expect(options.auth).toMatchObject({
      type: "cloudflare-access",
      config: { teamDomain: setup.accessTeamDomain, audienceEnvVar: "CF_ACCESS_AUDIENCE", defaultRole: 10 },
    });
    // `imagePlaceholders` must stay false: a blurhash placeholder puts a `style` attribute on a body picture, which the strict CSP and FR-010b forbid.
    for (const off of ["mcp", "coEditing", "registry", "toolbar", "fonts", "imagePlaceholders"]) {
      expect(options[off], off).toBe(false);
    }
    expect(options.admin).toEqual({ locales: ["en"] });
    expect(options.updateCheck).toEqual({ minimumReleaseAge: "24h" });
    for (const absent of ["plugins", "sandboxed", "sandboxRunner", "siteUrl"]) {
      expect(options, absent).not.toHaveProperty(absent);
    }
    expect(options.middleware).toEqual({ outer: "./src/lib/header-middleware.ts" });
  }, 60_000);

  it("takes the Access team domain from setup/config.json, never a literal in the config (A3)", () => {
    expect(setup.accessTeamDomain).toMatch(/^[a-z0-9-]+\.cloudflareaccess\.com$/);
    const source = readFileSync(fileURLToPath(new URL("../../../astro.config.mjs", import.meta.url)), "utf-8");
    expect(source).not.toContain("cloudflareaccess.com");
    expect(source).toContain("accessTeamDomain");
  });

  it("lets the image service resize media served from the site's own media route only (A4)", async () => {
    const config = (await importFreshConfig()) as unknown as {
      image?: { remotePatterns?: { protocol?: string; hostname?: string; pathname?: string }[] };
    };
    const patterns = config.image?.remotePatterns ?? [];
    expect(patterns.map((p) => p.hostname).sort()).toEqual(["**.drc-dev.workers.dev", "www.doncoleman.ca"]);
    for (const pattern of patterns) {
      expect(pattern.protocol).toBe("https");
      expect(pattern.pathname).toBe("/_emdash/api/media/file/**");
    }
  }, 60_000);

  it("registers no prerender stand-in for cloudflare:workers", async () => {
    const config = (await importFreshConfig()) as unknown as { vite?: { plugins?: unknown[] } };
    const flat = (config.vite?.plugins ?? []).flat(Infinity) as { applyToEnvironment?: unknown }[];
    expect(flat.filter((plugin) => plugin?.applyToEnvironment)).toEqual([]);
    const source = readFileSync(fileURLToPath(new URL("../../../astro.config.mjs", import.meta.url)), "utf-8");
    expect(source).not.toMatch(/prerenderEnvironment|prerenderConflictBehavior/);
  }, 60_000);
});

// Slice 8 (specs/054-posts-from-emdash, contracts/public-routes.md C1, FR-002, FR-009, FR-026): on-demand
// pages are served from the edge cache, and the image endpoint resizes on request.
describe("astro.config.mjs on-demand platform settings", () => {
  it("C1: uses the Cloudflare cache provider", async () => {
    const config = (await importFreshConfig()) as unknown as { cache?: { provider?: { name?: string; entrypoint?: string } } };
    expect(config.cache?.provider?.name).toBe("cloudflare");
    expect(config.cache?.provider?.entrypoint).toBe("@astrojs/cloudflare/cache/provider");
  });

  it("C1: takes its route rules from src/config/cache.ts, one lifetime of 5 minutes with 30 days stale-while-revalidate", async () => {
    const { CACHE_LIFETIME, CACHE_ROUTES, cacheRouteRules } = await import("../../../src/config/cache.ts");
    const config = (await importFreshConfig()) as unknown as { routeRules?: Record<string, { maxAge?: number; swr?: number }> };
    expect(CACHE_LIFETIME).toEqual({ maxAge: 300, swr: 2592000 });
    expect(config.routeRules).toEqual(cacheRouteRules());
    expect(Object.keys(config.routeRules ?? {}).sort()).toEqual([...CACHE_ROUTES].sort());
    for (const rule of Object.values(config.routeRules ?? {})) expect(rule).toEqual({ ...CACHE_LIFETIME });
  });

  // Every page file is cached or named here with its reason (a no-store answer or a forward), so a new page cannot skip the cache by accident.
  it("covers every file under src/pages with a cache rule or a named exception", async () => {
    const { CACHE_ROUTES } = await import("../../../src/config/cache.ts");
    const UNCACHED = ["/404", "/500", "/sitemap-[collection].xml", "/writing/topics/drift/[...page]", "/writing/topics/convergence/[...page]"];
    const root = fileURLToPath(new URL("../../../src/pages", import.meta.url));
    const routes = (readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.(astro|ts)$/.test(f)).map((f) => "/" + f.replace(/\.(astro|ts)$/, "").replace(/(^|\/)index$/, ""));
    for (const route of routes) expect([...CACHE_ROUTES, ...UNCACHED], `${route} needs a CACHE_ROUTES entry or an UNCACHED reason`).toContain(route);
    for (const route of UNCACHED) expect(routes, `${route} no longer exists`).toContain(route);
  });

  // Slice 9 (GC1): the page catch-all, the assessment page, the sitemap and robots join; "/", "/about" and the
  // writing sitemap leave (the pages are served by the catch-all, the sitemap moved to /sitemap.xml). Nothing
  // under /_emdash/. The catch-all is named only as the rest route `/[...slug]`.
  it("GC1: names each on-demand route, the catch-all included, and nothing under /_emdash/", async () => {
    const { CACHE_ROUTES } = await import("../../../src/config/cache.ts");
    expect([...CACHE_ROUTES].sort()).toEqual(
      [
        "/[...slug]",
        "/interactive/wayfinder",
        "/projects",
        "/projects/[slug]",
        "/robots.txt",
        "/sitemap.xml",
        "/writing",
        "/writing/[slug]",
        "/writing/[slug]/question-source.json",
        "/writing/all/[...page]",
        "/writing/convergence/[...page]",
        "/writing/drift/[...page]",
        "/writing/rss.xml",
        "/writing/topics/[topic]/[...page]",
      ].sort(),
    );
    for (const route of CACHE_ROUTES) expect(route.startsWith("/_emdash"), route).toBe(false);
  });

  it("injects one series route per series id from one entrypoint, not prerendered", async () => {
    const { seriesIds, seriesRoutePattern } = await import("../../../src/config/topics.ts");
    const { CACHE_ROUTES } = await import("../../../src/config/cache.ts");
    const config = (await importFreshConfig()) as unknown as {
      integrations: Array<{ name?: string; hooks?: { "astro:config:setup"?: (options: unknown) => unknown } }>;
    };
    const integration = config.integrations.flat().find((item) => item?.name === "series-pages");
    expect(integration).toBeDefined();
    const injected: unknown[] = [];
    await integration!.hooks!["astro:config:setup"]!({ injectRoute: (route: unknown) => injected.push(route) });
    expect(injected).toEqual(
      seriesIds.map((id) => ({ pattern: seriesRoutePattern(id), entrypoint: "./src/routes/writing-series.astro", prerender: false })),
    );
    for (const id of seriesIds) expect(CACHE_ROUTES).toContain(seriesRoutePattern(id));
  }, 60_000);

  it("FR-009: serves images on request through the IMAGES binding", () => {
    const source = readFileSync(fileURLToPath(new URL("../../../astro.config.mjs", import.meta.url)), "utf-8");
    expect(source).toMatch(/imageService:\s*"cloudflare-binding"/);
  });
});
