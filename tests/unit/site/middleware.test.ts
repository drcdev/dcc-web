// src/lib/header-middleware.ts: EmDash's `middleware.outer`, which applies the public/_headers
// contract to server-rendered public responses and removes `Server-Timing` (M1 to M3). Expected
// values come from the parsed contract, never literals.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { APIContext } from "astro";
import { headersPath } from "../../helpers/headers";
import { headersFor, parseHeaderRules } from "../../../src/lib/header-contract";
import { onRequest } from "../../../src/lib/header-middleware";

// The Worker's environment, driven per test (slice 9, FR-019, GI1, GI3: noindex is decided per request from
// SITE_ENVIRONMENT, never from build variables).
const { mockEnv } = vi.hoisted(() => ({ mockEnv: {} as Record<string, string | undefined> }));
vi.mock("cloudflare:workers", () => ({ env: mockEnv }));
beforeEach(() => {
  for (const key of Object.keys(mockEnv)) delete mockEnv[key];
});

const rules = parseHeaderRules(readFileSync(headersPath, "utf-8"));
const URLS = ["https://www.doncoleman.ca/x/", "https://br-x-dcc-web.drc-dev.workers.dev/x/"];

const run = (url: string, response: Response, isPrerendered = false) =>
  onRequest({ isPrerendered, url: new URL(url) } as unknown as APIContext, async () => response) as Promise<Response>;

describe("header middleware on a server-rendered public response (M2)", () => {
  it.each(URLS)("sends exactly the contract headers for %s, and no Server-Timing", async (url) => {
    const out = await run(url, new Response("body", { headers: { "content-type": "text/html", "server-timing": "db;dur=3" } }));
    const expected = headersFor(new URL(url), rules);
    for (const [name, value] of expected) expect(out.headers.get(name)).toBe(value);
    const extra = [...out.headers.keys()].filter((k) => !expected.has(k) && k !== "content-type");
    expect(extra).toEqual([]);
  });

  it("keeps a CSP the page already set beside the contract's", async () => {
    const own = "script-src 'sha256-abc'";
    const out = await run(URLS[0], new Response("", { headers: { "content-security-policy": own } }));
    const contract = headersFor(new URL(URLS[0]), rules).get("content-security-policy");
    expect(out.headers.get("content-security-policy")).toBe(`${own}, ${contract}`);
  });

  it("lets the contract win over a value the page set", async () => {
    const out = await run(URLS[0], new Response("", { headers: { "x-frame-options": "SAMEORIGIN" } }));
    expect(out.headers.get("x-frame-options")).toBe(headersFor(new URL(URLS[0]), rules).get("x-frame-options"));
  });

  it("passes the status and body through, also when the headers are immutable", async () => {
    const immutable = Response.redirect("https://www.doncoleman.ca/y/", 301);
    const out = await run(URLS[0], new Response("hello", { status: 404 }));
    expect([out.status, await out.text()]).toEqual([404, "hello"]);
    const out2 = await run(URLS[0], immutable);
    expect(out2.status).toBe(301);
    expect(out2.headers.get("x-frame-options")).toBeTruthy();
  });

  // FR-008: the feed and the sitemap now come from the Worker and carry what the static files carried.
  it.each(["/writing/rss.xml", "/sitemap-writing.xml", "/writing/a-post/question-source.json", "/"])(
    "applies the contract to the on-demand address %s (H1)",
    async (path) => {
      const url = `https://www.doncoleman.ca${path}`;
      const out = await run(url, new Response("<x/>", { headers: { "content-type": "application/xml", "server-timing": "q" } }));
      const expected = headersFor(new URL(url), rules);
      for (const [name, value] of expected) expect(out.headers.get(name), name).toBe(value);
      expect(out.headers.get("server-timing")).toBeNull();
    },
  );

  it("leaves an upstream Cache-Control and Cloudflare-CDN-Cache-Control alone (C2, C5, C8)", async () => {
    const out = await run(
      URLS[0],
      new Response("", {
        headers: { "cache-control": "private, no-store, no-transform", "cloudflare-cdn-cache-control": "no-store", "cache-tag": "posts" },
      }),
    );
    expect(out.headers.get("cache-control")).toBe("private, no-store, no-transform");
    expect(out.headers.get("cloudflare-cdn-cache-control")).toBe("no-store");
    expect(out.headers.get("cache-tag")).toBe("posts");
  });

  it.each([404, 500])("also covers a %s error response (FR-014)", async (status) => {
    const out = await run(URLS[0], new Response("", { status, headers: { "server-timing": "x" } }));
    expect(out.status).toBe(status);
    expect(out.headers.get("server-timing")).toBeNull();
    expect(out.headers.get("x-frame-options")).toBeTruthy();
  });
});

// FR-002a, C5: a request that carries `_preview`, valid or not, is never stored in a shared cache and
// never read from one, and Cloudflare adds nothing to it (no-transform keeps the Web Analytics beacon
// and any other rewrite from carrying the token to another service, FR-015).
describe("header middleware on a request carrying _preview (C5)", () => {
  const preview = "https://www.doncoleman.ca/writing/a-post/?_preview=token";

  it.each([
    ["a public response", { "cache-control": "public, max-age=300", "cloudflare-cdn-cache-control": "max-age=300, stale-while-revalidate=60", "cache-tag": "posts,abc" }],
    ["a response with no cache headers", {}],
    ["a draft response EmDash already marked private", { "cache-control": "private, no-store" }],
  ])("marks %s private, no-store and no-transform, with no CDN lifetime and no cache tag", async (_name, headers) => {
    const out = await run(preview, new Response("", { headers }));
    expect(out.headers.get("cache-control")).toBe("private, no-store, no-transform");
    expect(out.headers.get("cloudflare-cdn-cache-control")).toBe("no-store");
    expect(out.headers.get("cache-tag")).toBeNull();
    for (const [name, value] of headersFor(new URL(preview), rules)) expect(out.headers.get(name), name).toBe(value);
  });

  it("does the same for a 404, and for the feed and the listing", async () => {
    for (const path of ["/writing/", "/writing/rss.xml", "/writing/a-post/question-source.json"]) {
      const out = await run(`https://www.doncoleman.ca${path}?_preview=x`, new Response("", { status: 404 }));
      expect(out.status).toBe(404);
      expect(out.headers.get("cache-control")).toBe("private, no-store, no-transform");
    }
  });

  it("leaves a prerendered response and the admin alone", async () => {
    const out = await run(preview, new Response("", { headers: { "cache-control": "public, max-age=60" } }), true);
    expect(out.headers.get("cache-control")).toBe("public, max-age=60");
    const admin = await run("https://www.doncoleman.ca/_emdash/admin?_preview=x", new Response("", { headers: { "cache-control": "public" } }));
    expect(admin.headers.get("cache-control")).toBe("public");
  });
});

describe("header middleware leaves other responses alone (M1)", () => {
  it("returns a prerendered response untouched", async () => {
    const response = new Response("x");
    const out = await run(URLS[0], response, true);
    expect(out).toBe(response);
    expect([...out.headers.keys()]).toEqual(["content-type"]);
  });

  it.each(["/_emdash/admin", "/_emdash/api/manifest", "/_emdash/api/media/file/abc.png"])(
    "returns %s untouched, so EmDash's own headers stand",
    async (path) => {
      const response = new Response("x", { headers: { "content-security-policy": "default-src 'self' 'unsafe-inline'", "server-timing": "x" } });
      const out = await run(`https://www.doncoleman.ca${path}`, response);
      expect(out).toBe(response);
      expect(out.headers.get("server-timing")).toBe("x");
    },
  );
});

describe("one place applies the contract (M3)", () => {
  it("has no src/middleware.ts, so the contract is not applied twice", () => {
    expect(existsSync(fileURLToPath(new URL("../../../src/middleware.ts", import.meta.url)))).toBe(false);
  });

  // GC5 (research R1): EmDash purges `pages` and the entry id on a page write and `emdash:menu:<name>` on a menu
  // write, so the site calls no purge of its own.
  it("GC5: no file under src/ calls a cache purge", () => {
    const root = fileURLToPath(new URL("../../../src/", import.meta.url));
    const files = (readdirSync(root, { recursive: true }) as string[]).filter((name) => /\.(ts|tsx|js|mjs|astro)$/.test(name));
    expect(files.length).toBeGreaterThan(50);
    const offenders = files.filter((name) => /\binvalidate\s*\(|\bpurge[A-Za-z]*\s*\(|purge_cache|\/zones\//i.test(readFileSync(join(root, name), "utf-8")));
    expect(offenders).toEqual([]);
  });

  it("imports no EmDash runtime", () => {
    const source = readFileSync(fileURLToPath(new URL("../../../src/lib/header-middleware.ts", import.meta.url)), "utf-8");
    expect(source).not.toMatch(/from\s+["'](emdash|@emdash-cms)/);
  });
});

// Slice 9 (GI1, GI3): outside production every response the middleware handles carries X-Robots-Tag: noindex,
// the page, the 404, the 500, the sitemap, robots, the feed, a redirect and the question source included; on
// production none does; the admin and the API stay untouched. Replaces the build-time decision of build-env.test.ts.
describe("header middleware and X-Robots-Tag (GI1, GI3)", () => {
  // Every address is asked on the production host, so the preview-host rule of public/_headers cannot give the
  // header: only SITE_ENVIRONMENT can. The question source carries noindex from the contract on every host, so it
  // is not in the production list.
  const ADDRESSES = ["/", "/about/", "/404", "/500", "/sitemap.xml", "/robots.txt", "/writing/rss.xml", "/old-address"];
  const WWW = "https://www.doncoleman.ca";
  const ok = () => new Response("x", { headers: { "content-type": "text/html" } });

  it.each([...ADDRESSES, "/writing/a-post/question-source.json"])("adds noindex to %s when SITE_ENVIRONMENT is preview", async (path) => {
    mockEnv.SITE_ENVIRONMENT = "preview";
    const out = await run(`${WWW}${path}`, ok());
    expect(out.headers.get("x-robots-tag")).toBe("noindex");
  });

  it("adds noindex for a redirect and for an error status", async () => {
    mockEnv.SITE_ENVIRONMENT = "preview";
    expect((await run(`${WWW}/old/`, Response.redirect("https://x.test/y/", 301))).headers.get("x-robots-tag")).toBe("noindex");
    expect((await run(`${WWW}/nothing/`, new Response("", { status: 404 }))).headers.get("x-robots-tag")).toBe("noindex");
  });

  it("fails safe: a misspelled non-empty value also means noindex", async () => {
    mockEnv.SITE_ENVIRONMENT = "previw";
    expect((await run(URLS[0], ok())).headers.get("x-robots-tag")).toBe("noindex");
  });

  it.each([undefined, ""])("adds no X-Robots-Tag on production (SITE_ENVIRONMENT %j)", async (value) => {
    if (value !== undefined) mockEnv.SITE_ENVIRONMENT = value;
    for (const path of ADDRESSES) expect((await run(`${WWW}${path}`, ok())).headers.get("x-robots-tag"), path).toBeNull();
  });

  it("is not decided by WORKERS_CI or the branch", async () => {
    mockEnv.WORKERS_CI = "1";
    mockEnv.WORKERS_CI_BRANCH = "main";
    mockEnv.SITE_ENVIRONMENT = "preview";
    expect((await run(URLS[0], ok())).headers.get("x-robots-tag")).toBe("noindex");
  });

  it.each(["/_emdash/admin", "/_emdash/api/manifest"])("leaves %s untouched in a preview", async (path) => {
    mockEnv.SITE_ENVIRONMENT = "preview";
    const response = new Response("x");
    expect(await run(`${WWW}${path}`, response)).toBe(response);
  });

  it("adds no X-Robots-Tag to /api/* in a preview", async () => {
    mockEnv.SITE_ENVIRONMENT = "preview";
    expect((await run(`${WWW}/api/contact`, new Response("{}"))).headers.get("x-robots-tag")).toBeNull();
  });
});

// Slice 9 (053 FR-015, 055 FR-006a, research R6): with no `not_found_handling`, every address with no static file
// reaches the Worker, so the routes EmDash and Astro add outside /_emdash/ answer unless the site stops them. The
// routes no spec makes public (src/config/injected-routes.ts) answer the site's not-found page, matched by the
// route pattern Astro resolved (so the slash and no-slash forms are one entry), before EmDash's pipeline runs.
describe("header middleware and the routes no spec makes public (053 FR-015, 055 FR-006a)", () => {
  const NOT_FOUND_PAGE = "<h1>Page not found</h1>";
  const call = async (path: string, routePattern: string) => {
    const next = vi.fn(async () => new Response("discovery document", { headers: { "content-type": "application/json" } }));
    const rewrite = vi.fn(
      async () => new Response(NOT_FOUND_PAGE, { headers: { "content-type": "text/html", "cache-tag": "pages", "server-timing": "db;dur=1" } }),
    );
    const context = { isPrerendered: false, url: new URL(`https://www.doncoleman.ca${path}`), routePattern, rewrite };
    const out = (await onRequest(context as unknown as APIContext, next)) as Response;
    return { out, next, rewrite };
  };

  it("GW4: lists exactly the two OAuth discovery routes and Astro's server-island route", async () => {
    const { NOT_FOUND_ROUTES } = await import("../../../src/config/injected-routes.ts");
    expect([...NOT_FOUND_ROUTES].sort()).toEqual([
      "/.well-known/oauth-authorization-server/_emdash",
      "/.well-known/oauth-protected-resource",
      "/_server-islands/[name]",
    ]);
  });

  it.each([
    ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource"],
    ["/.well-known/oauth-protected-resource/", "/.well-known/oauth-protected-resource"],
    ["/.well-known/oauth-authorization-server/_emdash", "/.well-known/oauth-authorization-server/_emdash"],
    ["/_server-islands/Anything", "/_server-islands/[name]"],
  ])("GW4: answers %s with the not-found page, 404, never cached, with the contract headers", async (path, pattern) => {
    const { out, next, rewrite } = await call(path, pattern);
    expect(next).not.toHaveBeenCalled();
    expect(rewrite).toHaveBeenCalledWith("/404");
    expect(out.status).toBe(404);
    expect(await out.text()).toBe(NOT_FOUND_PAGE);
    expect(out.headers.get("cloudflare-cdn-cache-control")).toBe("no-store");
    expect(out.headers.get("cache-control")).toBe("no-store");
    expect(out.headers.get("cache-tag")).toBeNull();
    expect(out.headers.get("server-timing")).toBeNull();
    const expected = headersFor(new URL(`https://www.doncoleman.ca${path}`), rules);
    for (const [name, value] of expected) if (name !== "cache-control") expect(out.headers.get(name), name).toBe(value);
  });

  it("GW4, GM5: keeps a 5xx, never cached, when the not-found page cannot be drawn (FR-007a)", async () => {
    const next = vi.fn(async () => new Response("never"));
    const rewrite = vi.fn(async () => new Response("<h1>Error</h1>", { status: 500, headers: { "cache-tag": "pages" } }));
    const context = { isPrerendered: false, url: new URL("https://www.doncoleman.ca/_server-islands/x"), routePattern: "/_server-islands/[name]", rewrite };
    const out = (await onRequest(context as unknown as APIContext, next)) as Response;
    expect(out.status).toBe(500);
    expect(out.headers.get("cloudflare-cdn-cache-control")).toBe("no-store");
    expect(out.headers.get("cache-tag")).toBeNull();
  });

  it.each([
    ["/about/", "/[...slug]"],
    ["/.well-known/security.txt", "/[...slug]"],
    ["/sitemap.xml", "/sitemap.xml"],
  ])("lets %s through to the route", async (path, pattern) => {
    const { out, next, rewrite } = await call(path, pattern);
    expect(next).toHaveBeenCalledOnce();
    expect(rewrite).not.toHaveBeenCalled();
    expect(await out.text()).toBe("discovery document");
  });
});

// Slice 9 (053 L2, research R6 "Unserved addresses under /_emdash/"): the page catch-all `/[...slug]` matches every
// address no other route serves, those under /_emdash/ included. Before this slice no route matched an address there
// that EmDash does not serve, and the asset layer answered the static 404; since then the catch-all matches it, and
// EmDash's sign-in check (which goes by the address, not the route) answers an /_emdash/api/ one 401 before the page
// can answer. So an address under a reserved system prefix that resolved to the catch-all answers the site's not-found
// page in the outer middleware, before EmDash's pipeline runs, with the public header contract (as the static 404 had),
// and a route EmDash serves there is left to EmDash.
describe("header middleware and addresses under /_emdash/ that no EmDash route serves (053 L2, R6)", () => {
  const NOT_FOUND_PAGE = "<h1>Page not found</h1>";
  const call = async (path: string, routePattern: string) => {
    const next = vi.fn(async () => new Response("emdash", { status: 401, headers: { "content-security-policy": "default-src 'self' 'unsafe-inline'" } }));
    const rewrite = vi.fn(async () => new Response(NOT_FOUND_PAGE, { headers: { "content-type": "text/html", "cache-tag": "pages" } }));
    const context = { isPrerendered: false, url: new URL(`https://www.doncoleman.ca${path}`), routePattern, rewrite };
    const out = (await onRequest(context as unknown as APIContext, next)) as Response;
    return { out, next, rewrite };
  };

  it("names /_emdash as the one reserved system prefix and /[...slug] as the page catch-all", async () => {
    const { RESERVED_PREFIXES, PAGE_CATCH_ALL_ROUTE } = await import("../../../src/config/injected-routes.ts");
    expect(RESERVED_PREFIXES).toEqual(["/_emdash"]);
    expect(PAGE_CATCH_ALL_ROUTE).toBe("/[...slug]");
  });

  it.each(["/_emdash/api/mcp", "/_emdash/api/no-such-route/", "/_emdash/api/content", "/_emdash/no-such-page", "/_emdash/", "/_emdash"])(
    "answers %s, resolved to the page catch-all, with the not-found page, 404, never cached, with the public contract",
    async (path) => {
      const { out, next, rewrite } = await call(path, "/[...slug]");
      expect(next).not.toHaveBeenCalled();
      expect(rewrite).toHaveBeenCalledWith("/404");
      expect(out.status).toBe(404);
      expect(await out.text()).toBe(NOT_FOUND_PAGE);
      expect(out.headers.get("cloudflare-cdn-cache-control")).toBe("no-store");
      expect(out.headers.get("cache-tag")).toBeNull();
      const expected = headersFor(new URL(`https://www.doncoleman.ca${path}`), rules);
      for (const [name, value] of expected) if (name !== "cache-control") expect(out.headers.get(name), name).toBe(value);
      expect(out.headers.get("content-security-policy") ?? "").not.toContain("'unsafe-inline'");
    },
  );

  it.each([
    ["/_emdash/api/manifest", "/_emdash/api/manifest"],
    ["/_emdash/api/content/posts", "/_emdash/api/content/[collection]"],
    ["/_emdash/admin/no-such-screen", "/_emdash/admin/[...path]"],
    ["/_emdash/admin", "/_emdash/admin/[...path]"],
  ])("leaves %s, a route EmDash serves, to EmDash, untouched", async (path, pattern) => {
    const { out, next, rewrite } = await call(path, pattern);
    expect(next).toHaveBeenCalledOnce();
    expect(rewrite).not.toHaveBeenCalled();
    expect(out.status).toBe(401);
    expect(out.headers.get("content-security-policy")).toBe("default-src 'self' 'unsafe-inline'");
  });

  it.each(["/_emdashx/page/", "/x/_emdash/", "/about/"])("lets %s, not under the prefix, through to the catch-all", async (path) => {
    const { next, rewrite } = await call(path, "/[...slug]");
    expect(next).toHaveBeenCalledOnce();
    expect(rewrite).not.toHaveBeenCalled();
  });
});
