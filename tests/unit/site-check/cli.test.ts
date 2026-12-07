import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseArgs, run } from "../../../scripts/site-check/cli.ts";

const seen: IncomingMessage["headers"][] = [];
let server: Server;
let base = "";
let sampleStatus = 404;

beforeAll(async () => {
  server = createServer((req, res) => {
    seen.push(req.headers);
    const url = req.url ?? "";
    if (url === "/sitemap-index.xml") {
      res.setHeader("content-type", "application/xml");
      res.end(`<sitemapindex><sitemap><loc>https://x.example/sitemap-0.xml</loc></sitemap></sitemapindex>`);
    } else if (url === "/sitemap-0.xml") {
      res.setHeader("content-type", "application/xml");
      res.end(`<urlset><url><loc>https://x.example/</loc></url></urlset>`);
    } else if (url === "/") {
      res.setHeader("content-type", "text/html");
      res.end("<html></html>");
    } else if (url === "/old") {
      res.statusCode = 301;
      res.setHeader("location", "/new/");
      res.end();
    } else if (url === "/writing/rss.xml") {
      res.setHeader("content-type", "application/rss+xml");
      res.end("<rss></rss>");
    } else if (url === "/robots.txt") {
      res.setHeader("content-type", "text/plain");
      res.end("User-agent: *");
    } else if (url === "/writing/sample-everything/") {
      res.statusCode = sampleStatus;
      res.setHeader("content-type", "text/html");
      res.end("<html></html>");
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const address = server.address();
  base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
});

afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe("parseArgs", () => {
  it("reads a mode and its flags", () => {
    // `--redirects` is required for capture since slice 9 (T015): public/_redirects is gone, so no default.
    expect(parseArgs(["capture", "--base", "https://a.test", "--out", "dir", "--redirects", "r.txt"])).toMatchObject({
      mode: "capture",
      base: "https://a.test",
      out: "dir",
    });
  });

  it("reads --accept for compare as a list of names", () => {
    expect(parseArgs(["compare", "--base", "https://a.test", "--accept", "sitemap-move"])).toMatchObject({ accept: ["sitemap-move"] });
    expect(parseArgs(["compare", "--base", "https://a.test"])).toMatchObject({ accept: [] });
  });
  it("rejects an unknown mode and a missing base", () => {
    expect(() => parseArgs(["fetch", "--base", "https://a.test"])).toThrow(/capture|compare/);
    expect(() => parseArgs(["capture"])).toThrow(/--base/);
  });
});

describe("capture then compare against a local stub", () => {
  it("writes the reference, compares clean, sends no credential, then fails when the sample post appears", async () => {
    const dir = mkdtempSync(join(tmpdir(), "site-check-"));
    const out = join(dir, "reference");
    mkdirSync(out);
    const redirects = join(dir, "_redirects");
    writeFileSync(redirects, "/old /new/ 301\n");
    const log: string[] = [];
    const io = { log: (s: string) => log.push(s) };

    expect(await run(["capture", "--base", base, "--out", out, "--redirects", redirects], io)).toBe(0);
    const answers = readFileSync(join(out, "answers-before.tsv"), "utf-8");
    expect(answers).toContain("/old\t301\t/new/\t\n");
    expect(readFileSync(join(out, "sitemap-index.xml"), "utf-8")).toContain("sitemapindex");

    expect(await run(["compare", "--base", base, "--reference", out], io)).toBe(0);

    sampleStatus = 200;
    expect(await run(["compare", "--base", base, "--reference", out], io)).toBe(1);
    sampleStatus = 404;

    for (const headers of seen) {
      expect(headers.authorization).toBeUndefined();
      expect(headers.cookie).toBeUndefined();
      expect(Object.keys(headers).filter((k) => k.startsWith("cf-access"))).toEqual([]);
      expect(String(headers["user-agent"] ?? "")).toMatch(/^site-check/);
    }
  });
});
