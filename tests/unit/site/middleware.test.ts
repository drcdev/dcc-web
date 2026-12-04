// src/lib/header-middleware.ts: EmDash's `middleware.outer`, which applies the public/_headers
// contract to server-rendered public responses and removes `Server-Timing` (M1 to M3). Expected
// values come from the parsed contract, never literals.
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { APIContext } from "astro";
import { headersPath } from "../../helpers/headers";
import { headersFor, parseHeaderRules } from "../../../src/lib/header-contract";
import { onRequest } from "../../../src/lib/header-middleware";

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

  it("imports no EmDash runtime", () => {
    const source = readFileSync(fileURLToPath(new URL("../../../src/lib/header-middleware.ts", import.meta.url)), "utf-8");
    expect(source).not.toMatch(/from\s+["'](emdash|@emdash-cms)/);
  });
});
