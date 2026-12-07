import { describe, expect, it } from "vitest";
import { capture, parseRedirectSources, REFERENCE_FILES } from "../../../scripts/site-check/reference.ts";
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
