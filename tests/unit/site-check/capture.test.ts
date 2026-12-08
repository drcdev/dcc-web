import { describe, expect, it } from "vitest";
import { capture, compare, parseRedirectSources, REFERENCE_FILES } from "../../../scripts/site-check/reference.ts";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "../../../scripts/site-check/cli.ts";
import type { FetchResult } from "../../../scripts/site-check/crawl.ts";

const BASE = "https://site.test";

const urlset = (...paths: string[]) =>
  `<?xml version="1.0"?><urlset>${paths.map((p) => `<url><loc>https://example.org${p}</loc></url>`).join("")}</urlset>`;
const index = (...paths: string[]) =>
  `<?xml version="1.0"?><sitemapindex>${paths.map((p) => `<sitemap><loc>https://example.org${p}</loc></sitemap>`).join("")}</sitemapindex>`;

type Route = Partial<FetchResult>;

function makeFetcher(routes: Record<string, Route>) {
  const calls: string[] = [];
  const fetcher = async (url: string): Promise<FetchResult> => {
    calls.push(url);
    const route = routes[url.replace(BASE, "")];
    if (!route) return { status: 404, headers: { "content-type": "text/html" }, body: "", location: null };
    return { status: 200, headers: {}, body: "", location: null, ...route };
  };
  return { fetcher, calls };
}

const REDIRECTS = [
  "# a comment",
  "",
  "/old /writing/new/ 301",
  "/old/ /writing/new/ 301",
  "/writing/topics/drift/* /writing/drift/:splat 301",
].join("\n");

const site = (): Record<string, Route> => ({
  "/sitemap-index.xml": { headers: { "content-type": "application/xml" }, body: index("/sitemap-0.xml", "/sitemap-1.xml") },
  "/sitemap-0.xml": { headers: { "content-type": "application/xml" }, body: urlset("/", "/about/") },
  "/sitemap-1.xml": { headers: { "content-type": "application/xml" }, body: urlset("/writing/a/") },
  "/": { headers: { "content-type": "text/html; charset=utf-8" }, body: "<html></html>" },
  "/about/": { headers: { "content-type": "text/html" }, body: "<html></html>" },
  "/writing/a/": { headers: { "content-type": "text/html" }, body: "<html></html>" },
  "/old": { status: 301, location: "/writing/new/" },
  "/old/": { status: 301, location: "/writing/new/" },
  "/writing/topics/drift/*": { status: 301, location: "/writing/drift/*" },
  "/writing/rss.xml": { headers: { "content-type": "application/rss+xml" }, body: "<rss></rss>" },
  "/robots.txt": { headers: { "content-type": "text/plain" }, body: "User-agent: *" },
});

describe("parseRedirectSources", () => {
  it("returns the source of every rule and skips comments and blank lines", () => {
    expect(parseRedirectSources(REDIRECTS)).toEqual(["/old", "/old/", "/writing/topics/drift/*"]);
  });
});

describe("capture", () => {
  it("saves the sitemap index and every child sitemap it names as served", async () => {
    const { fetcher } = makeFetcher(site());
    const result = await capture({ base: BASE, redirects: REDIRECTS, fetcher });
    expect(result.files[REFERENCE_FILES.index]).toContain("<sitemapindex>");
    expect(result.files["sitemap-0.xml"]).toContain("https://example.org/about/");
    expect(result.files["sitemap-1.xml"]).toContain("https://example.org/writing/a/");
    expect(result.problems).toEqual([]);
  });

  it("records status, Location and content kind for every address, with empty fields left empty", async () => {
    const { fetcher } = makeFetcher(site());
    const { files } = await capture({ base: BASE, redirects: REDIRECTS, fetcher });
    const lines = files[REFERENCE_FILES.answers]!.replace(/\n$/, "").split("\n");
    expect(lines[0]).toBe("address\tstatus\tlocation\tkind");
    const rows = new Map(lines.slice(1).map((l) => [l.split("\t")[0]!, l.split("\t")]));
    expect(rows.get("/about/")).toEqual(["/about/", "200", "", "page"]);
    expect(rows.get("/old")).toEqual(["/old", "301", "/writing/new/", ""]);
    expect(rows.get("/writing/rss.xml")).toEqual(["/writing/rss.xml", "200", "", "feed"]);
    expect(rows.get("/sitemap-index.xml")).toEqual(["/sitemap-index.xml", "200", "", "sitemap"]);
    expect(rows.get("/robots.txt")).toEqual(["/robots.txt", "200", "", "text"]);
    expect(rows.get("/writing/sample-everything/")).toEqual(["/writing/sample-everything/", "404", "", ""]);
    expect(rows.get("/writing/topics/drift/*")?.[2]).toBe("/writing/drift/*");
  });

  it("covers every sitemap address, every redirect source and the fixed extras, once each, requested as listed", async () => {
    const { fetcher, calls } = makeFetcher(site());
    const { rows } = await capture({ base: BASE, redirects: REDIRECTS, fetcher });
    expect(rows.map((r) => r.address)).toEqual([
      "/",
      "/about/",
      "/writing/a/",
      "/old",
      "/old/",
      "/writing/topics/drift/*",
      "/writing/rss.xml",
      "/sitemap-index.xml",
      "/robots.txt",
      "/writing/sample-everything/",
    ]);
    expect(calls.filter((c) => c === `${BASE}/old`)).toHaveLength(1);
  });

  it("requests the base origin, not the origin the sitemap declares", async () => {
    const { fetcher, calls } = makeFetcher(site());
    await capture({ base: BASE, redirects: REDIRECTS, fetcher });
    expect(calls.every((c) => c.startsWith(`${BASE}/`))).toBe(true);
  });

  it("reports a problem when a sitemap address does not answer 200", async () => {
    const routes = site();
    delete routes["/writing/a/"];
    const { fetcher } = makeFetcher(routes);
    const result = await capture({ base: BASE, redirects: REDIRECTS, fetcher });
    expect(result.problems.join("\n")).toContain("/writing/a/");
  });

  it("refuses to write a reference when the sitemap index cannot be read", async () => {
    const { fetcher } = makeFetcher({});
    await expect(capture({ base: BASE, redirects: REDIRECTS, fetcher })).rejects.toThrow(/sitemap-index\.xml/);
  });

  it("sends nothing but the address to the fetcher", async () => {
    const seen: unknown[][] = [];
    const inner = makeFetcher(site()).fetcher;
    const fetcher = async (...args: unknown[]) => {
      seen.push(args);
      return inner(args[0] as string);
    };
    await capture({ base: BASE, redirects: REDIRECTS, fetcher: fetcher as never });
    expect(seen.every((a) => a.length === 1)).toBe(true);
  });
});

// Slice 9 (FR-021, T015): `public/_redirects` is deleted by this slice, so `capture` takes its redirect sources only
// from the file `--redirects` names (the capture in the final phase passes the copy from `origin/main`).
describe("capture's redirect sources", () => {
  it("refuses to run without --redirects, and takes the named file", () => {
    expect(() => parseArgs(["capture", "--base", "https://a.test"])).toThrow(/--redirects/);
    expect(parseArgs(["capture", "--base", "https://a.test", "--redirects", "/tmp/r"])).toMatchObject({ redirects: "/tmp/r" });
  });

  it("does not need --redirects to compare", () => {
    expect(() => parseArgs(["compare", "--base", "https://a.test"])).not.toThrow();
  });

  it("names no default redirects file", () => {
    const source = readFileSync(fileURLToPath(new URL("../../../scripts/site-check/cli.ts", import.meta.url)), "utf-8");
    expect(source).not.toMatch(/DEFAULT_REDIRECTS|["']public\/_redirects["']/);
  });
});

// Slice 11 (T019, RS1, RS2): production now serves one sitemap at /sitemap.xml and holds its redirects in
// src/config/redirects.ts, so `capture` gains `--sitemap <path>` (default stays /sitemap-index.xml) and
// `--redirects-config` (read the sources from the config module, not a file). The new options are not in
// CaptureOptions until T041, so the tests pass them through `asOptions`.
const asOptions = (options: Record<string, unknown>) => options as unknown as Parameters<typeof capture>[0];

const OLD_SITEMAP_ADDRESSES = ["/sitemap-index.xml", "/sitemap-0.xml", "/sitemap-writing.xml"];
const REDIRECT_SOURCES = ["/old", "/drift", "/writing/topics/drift"];

const singleSitemapSite = (): Record<string, Route> => ({
  "/sitemap.xml": { headers: { "content-type": "application/xml" }, body: urlset("/", "/about/", "/writing/a/") },
  "/": { headers: { "content-type": "text/html; charset=utf-8" }, body: "<html></html>" },
  "/about/": { headers: { "content-type": "text/html" }, body: "<html></html>" },
  "/writing/a/": { headers: { "content-type": "text/html" }, body: "<html></html>" },
  "/old": { status: 301, location: "/writing/new/" },
  "/drift": { status: 301, location: "/writing/drift/" },
  "/writing/topics/drift": { status: 301, location: "/writing/drift/" },
  "/sitemap-index.xml": { status: 301, location: "/sitemap.xml" },
  "/sitemap-0.xml": { status: 301, location: "/sitemap.xml" },
  "/sitemap-writing.xml": { status: 301, location: "/sitemap.xml" },
  "/writing/rss.xml": { headers: { "content-type": "application/rss+xml" }, body: "<rss></rss>" },
  "/robots.txt": { headers: { "content-type": "text/plain" }, body: "User-agent: *\nSitemap: https://site.test/sitemap.xml" },
});

describe("capture --sitemap /sitemap.xml with redirect sources from the config (RS1)", () => {
  it("saves the sitemap as served and lists every sitemap address, /sitemap.xml, robots.txt, every redirect source and the old sitemap addresses", async () => {
    const { fetcher } = makeFetcher(singleSitemapSite());
    const result = await capture(asOptions({ base: BASE, sitemap: "/sitemap.xml", redirectSources: REDIRECT_SOURCES, fetcher }));
    expect(result.problems).toEqual([]);
    expect(result.files["sitemap.xml"]).toContain("<urlset>");
    expect(result.files["sitemap.xml"]).toContain("https://example.org/writing/a/");
    const addresses = result.rows.map((row) => row.address);
    for (const expected of ["/", "/about/", "/writing/a/", "/sitemap.xml", "/robots.txt", "/writing/rss.xml", ...REDIRECT_SOURCES, ...OLD_SITEMAP_ADDRESSES]) {
      expect(addresses, expected).toContain(expected);
    }
    expect(new Set(addresses).size).toBe(addresses.length);
  });

  it("records the answer of each, the old sitemap addresses as redirects, and the retired sample post as a 404", async () => {
    const { fetcher } = makeFetcher(singleSitemapSite());
    const { files } = await capture(asOptions({ base: BASE, sitemap: "/sitemap.xml", redirectSources: REDIRECT_SOURCES, fetcher }));
    const rows = new Map(files[REFERENCE_FILES.answers]!.trim().split("\n").slice(1).map((line) => [line.split("\t")[0]!, line.split("\t")]));
    expect(rows.get("/sitemap.xml")).toEqual(["/sitemap.xml", "200", "", "sitemap"]);
    expect(rows.get("/robots.txt")).toEqual(["/robots.txt", "200", "", "text"]);
    expect(rows.get("/old")).toEqual(["/old", "301", "/writing/new/", ""]);
    expect(rows.get("/sitemap-index.xml")).toEqual(["/sitemap-index.xml", "301", "/sitemap.xml", ""]);
    expect(rows.get("/sitemap-writing.xml")).toEqual(["/sitemap-writing.xml", "301", "/sitemap.xml", ""]);
    expect(rows.get("/writing/sample-everything/")).toEqual(["/writing/sample-everything/", "404", "", ""]);
  });

  it("makes public GET requests only: one argument, the address, and no header", async () => {
    const seen: unknown[][] = [];
    const inner = makeFetcher(singleSitemapSite()).fetcher;
    const fetcher = async (...args: unknown[]) => {
      seen.push(args);
      return inner(args[0] as string);
    };
    await capture(asOptions({ base: BASE, sitemap: "/sitemap.xml", redirectSources: REDIRECT_SOURCES, fetcher }));
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((args) => args.length === 1 && typeof args[0] === "string")).toBe(true);
  });

  it("refuses to write a reference when the named sitemap cannot be read", async () => {
    const { fetcher } = makeFetcher({});
    await expect(capture(asOptions({ base: BASE, sitemap: "/sitemap.xml", redirectSources: REDIRECT_SOURCES, fetcher }))).rejects.toThrow(
      /sitemap\.xml/,
    );
  });

  it("keeps today's default: with no --sitemap the index at /sitemap-index.xml is read", async () => {
    const { fetcher } = makeFetcher(site());
    const result = await capture({ base: BASE, redirects: REDIRECTS, fetcher });
    expect(result.files[REFERENCE_FILES.index]).toContain("<sitemapindex>");
  });
});

describe("compare against a set captured from /sitemap.xml (RS2)", () => {
  it("is clean when every answer is the same, and names the address and field that changed", async () => {
    const routes = singleSitemapSite();
    const { files } = await capture(asOptions({ base: BASE, sitemap: "/sitemap.xml", redirectSources: REDIRECT_SOURCES, fetcher: makeFetcher(routes).fetcher }));
    const answers = files[REFERENCE_FILES.answers]!;
    const clean = await compare({ base: BASE, answers, fetcher: makeFetcher(routes).fetcher });
    expect(clean.mismatches).toEqual([]);
    expect(clean.problems).toEqual([]);
    expect(clean.ok).toBe(true);
    const changed = { ...routes, "/old": { status: 301, location: "/somewhere/else/" } };
    const result = await compare({ base: BASE, answers, fetcher: makeFetcher(changed).fetcher });
    expect(result.ok).toBe(false);
    expect(result.mismatches).toEqual([{ address: "/old", field: "location", before: "/writing/new/", after: "/somewhere/else/" }]);
  });
});
