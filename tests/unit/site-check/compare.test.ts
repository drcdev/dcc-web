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
