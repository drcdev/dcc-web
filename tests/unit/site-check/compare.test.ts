import { describe, expect, it } from "vitest";
import { compare, formatComparison, parseAnswers } from "../../../scripts/site-check/reference.ts";
import type { FetchResult } from "../../../scripts/site-check/crawl.ts";

const BASE = "https://site.test";

const TSV = [
  "address\tstatus\tlocation\tkind",
  "/\t200\t\tpage",
  "/old\t301\t/writing/new/\t",
  "/writing/rss.xml\t200\t\tfeed",
  "/sitemap-index.xml\t200\t\tsitemap",
  "/robots.txt\t200\t\ttext",
  "/writing/sample-everything/\t404\t\t",
  "",
].join("\n");

type Route = Partial<FetchResult>;

const healthy = (): Record<string, Route> => ({
  "/": { headers: { "content-type": "text/html" }, body: "<html>" },
  "/old": { status: 301, location: "/writing/new/" },
  "/writing/rss.xml": { headers: { "content-type": "application/rss+xml" }, body: "<rss>" },
  "/sitemap-index.xml": { headers: { "content-type": "application/xml" }, body: "<sitemapindex>" },
  "/robots.txt": { headers: { "content-type": "text/plain" }, body: "x" },
});

function run(routes: Record<string, Route>, tsv = TSV) {
  const calls: string[] = [];
  const fetcher = async (url: string): Promise<FetchResult> => {
    calls.push(url);
    const route = routes[url.replace(BASE, "")];
    if (!route) return { status: 404, headers: { "content-type": "text/html" }, body: "<html>", location: null };
    return { status: 200, headers: {}, body: "", location: null, ...route };
  };
  return compare({ base: BASE, answers: tsv, fetcher, sleep: async () => {} }).then((result) => ({ result, calls }));
}

describe("parseAnswers", () => {
  it("keeps an empty field an empty field", () => {
    expect(parseAnswers(TSV)[0]).toEqual({ address: "/", status: 200, location: "", kind: "page" });
    expect(parseAnswers(TSV)[1]).toEqual({ address: "/old", status: 301, location: "/writing/new/", kind: "" });
  });
});

describe("compare", () => {
  it("passes when every address answers as recorded, and requests each exactly as listed", async () => {
    const { result, calls } = await run(healthy());
    expect(result.ok).toBe(true);
    expect(result.checked).toBe(6);
    expect(calls).toEqual(parseAnswers(TSV).map((r) => `${BASE}${r.address}`));
  });

  it("fails on a different status", async () => {
    const routes = healthy();
    delete routes["/"];
    const { result } = await run(routes);
    expect(result.ok).toBe(false);
    expect(result.mismatches).toEqual([expect.objectContaining({ address: "/", field: "status", before: "200", after: "404" })]);
  });

  it("fails on a different Location, and treats an absolute Location on the same origin as the same", async () => {
    const routes = healthy();
    routes["/old"] = { status: 301, location: `${BASE}/writing/new/` };
    expect((await run(routes)).result.ok).toBe(true);
    routes["/old"] = { status: 301, location: "/writing/other/" };
    const { result } = await run(routes);
    expect(result.mismatches).toEqual([expect.objectContaining({ address: "/old", field: "location" })]);
  });

  it("fails when a page becomes a different kind of content", async () => {
    const routes = healthy();
    routes["/writing/rss.xml"] = { headers: { "content-type": "text/html" }, body: "<html>" };
    const { result } = await run(routes);
    expect(result.mismatches).toEqual([
      expect.objectContaining({ address: "/writing/rss.xml", field: "kind", before: "feed", after: "page" }),
    ]);
  });

  it("fails when the sample post stops answering 404", async () => {
    const routes = healthy();
    routes["/writing/sample-everything/"] = { headers: { "content-type": "text/html" }, body: "<html>" };
    const { result } = await run(routes);
    expect(result.ok).toBe(false);
    expect(result.mismatches[0]).toMatchObject({ address: "/writing/sample-everything/", field: "status" });
  });

  it("fails when the reference itself records the sample post as anything but 404", async () => {
    const tsv = TSV.replace("/writing/sample-everything/\t404\t\t", "/writing/sample-everything/\t200\t\tpage");
    const { result } = await run(healthy(), tsv);
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("sample-everything");
  });

  it("fails when the reference lacks a required address", async () => {
    const tsv = TSV.replace("/robots.txt\t200\t\ttext\n", "");
    const { result } = await run(healthy(), tsv);
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("/robots.txt");
  });

  it("fails an address that cannot be reached, after one retry", async () => {
    let attempts = 0;
    const result = await compare({
      base: BASE,
      answers: TSV,
      sleep: async () => {},
      fetcher: async (url) => {
        if (url.endsWith("/robots.txt")) {
          attempts++;
          throw new Error("down");
        }
        return { status: 200, headers: { "content-type": "text/html" }, body: "<html>", location: null };
      },
    });
    expect(attempts).toBe(2);
    expect(result.mismatches.some((m) => m.address === "/robots.txt" && m.field === "status")).toBe(true);
  });

  it("formats one plain line per mismatch and a summary", async () => {
    const routes = healthy();
    delete routes["/"];
    const { result } = await run(routes);
    const lines = formatComparison(result);
    expect(lines[0]).toContain("/");
    expect(lines[0]).toContain("200");
    expect(lines.at(-1)).toMatch(/1 mismatch/);
  });
});

// Slice 9 (FR-021, GA2, GA3): `accept: ["sitemap-move"]` is a named list of the only differences this slice may
// cause: the three old sitemap addresses now forward 301 to /sitemap.xml, and robots.txt names /sitemap.xml. It is
// not a loosening of the comparison: anything else still fails, and without the name the comparison is unchanged.
describe("compare with the sitemap-move acceptance", () => {
  const TSV_MOVE = [
    "address\tstatus\tlocation\tkind",
    "/\t200\t\tpage",
    "/sitemap-index.xml\t200\t\tsitemap",
    "/sitemap-0.xml\t200\t\tsitemap",
    "/sitemap-writing.xml\t200\t\tsitemap",
    "/robots.txt\t200\t\ttext",
    "/writing/rss.xml\t200\t\tfeed",
    "/writing/sample-everything/\t404\t\t",
    "",
  ].join("\n");
  const ROBOTS = `User-agent: *\nAllow: /\n\nSitemap: ${BASE}/sitemap.xml\n`;
  const moved = (): Record<string, Route> => ({
    "/": { headers: { "content-type": "text/html" }, body: "<html>" },
    "/sitemap-index.xml": { status: 301, location: "/sitemap.xml" },
    "/sitemap-0.xml": { status: 301, location: "/sitemap.xml" },
    "/sitemap-writing.xml": { status: 301, location: "/sitemap.xml" },
    "/robots.txt": { headers: { "content-type": "text/plain" }, body: ROBOTS },
    "/writing/rss.xml": { headers: { "content-type": "application/rss+xml" }, body: "<rss>" },
  });
  const go = (routes: Record<string, Route>, accept?: string[]) =>
    compare({
      base: BASE,
      answers: TSV_MOVE,
      accept,
      fetcher: async (url: string): Promise<FetchResult> => {
        const route = routes[url.replace(BASE, "")];
        if (!route) return { status: 404, headers: { "content-type": "text/html" }, body: "<html>", location: null };
        return { status: 200, headers: {}, body: "", location: null, ...route };
      },
      sleep: async () => {},
    } as Parameters<typeof compare>[0]);

  it("accepts exactly the three sitemap forwards and the new robots.txt line", async () => {
    const result = await go(moved(), ["sitemap-move"]);
    expect(result.mismatches).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("without the flag the old comparison is unchanged and the moved addresses fail", async () => {
    const result = await go(moved());
    expect(result.ok).toBe(false);
    expect(result.mismatches.map((m) => m.address).sort()).toEqual(["/sitemap-0.xml", "/sitemap-index.xml", "/sitemap-writing.xml"]);
  });

  it("still fails a sitemap address that forwards somewhere else", async () => {
    const routes = moved();
    routes["/sitemap-0.xml"] = { status: 301, location: "/elsewhere/" };
    const result = await go(routes, ["sitemap-move"]);
    expect(result.ok).toBe(false);
    expect(result.mismatches).toEqual([expect.objectContaining({ address: "/sitemap-0.xml", field: "location" })]);
  });

  it("still fails a sitemap address that answers 404, and any other changed address", async () => {
    const routes = moved();
    delete routes["/sitemap-writing.xml"];
    delete routes["/writing/rss.xml"];
    const result = await go(routes, ["sitemap-move"]);
    expect(result.ok).toBe(false);
    expect(result.mismatches.map((m) => m.address).sort()).toEqual(["/sitemap-writing.xml", "/writing/rss.xml"]);
  });

  it("still fails when robots.txt does not name /sitemap.xml, or still names the old index", async () => {
    for (const body of ["User-agent: *\nAllow: /\n", `User-agent: *\nAllow: /\n\nSitemap: ${BASE}/sitemap-index.xml\n`]) {
      const routes = moved();
      routes["/robots.txt"] = { headers: { "content-type": "text/plain" }, body };
      const result = await go(routes, ["sitemap-move"]);
      expect(result.ok, body).toBe(false);
    }
  });

  it("refuses an acceptance name it does not know", async () => {
    await expect(go(moved(), ["everything"])).rejects.toThrow(/everything/);
  });
});
