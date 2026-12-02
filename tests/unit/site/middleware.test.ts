// src/middleware.ts: applies the public/_headers contract to server-rendered responses.
// Expected values come from the parsed contract, never literals.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { APIContext } from "astro";
import { headersPath } from "../../helpers/headers";
import { headersFor, parseHeaderRules } from "../../../src/lib/header-contract";
import { onRequest } from "../../../src/middleware";

const rules = parseHeaderRules(readFileSync(headersPath, "utf-8"));
const URLS = ["https://www.doncoleman.ca/x/", "https://br-x-dcc-web.drc-dev.workers.dev/x/"];

const run = (url: string, response: Response, isPrerendered = false) =>
  onRequest({ isPrerendered, url: new URL(url) } as unknown as APIContext, async () => response) as Promise<Response>;

describe("middleware on an on-demand page", () => {
  it.each(URLS)("sends exactly the contract headers for %s", async (url) => {
    const out = await run(url, new Response("body", { headers: { "content-type": "text/html" } }));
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
});

describe("middleware on a prerendered page", () => {
  it("returns the same response untouched", async () => {
    const response = new Response("x");
    const out = await run(URLS[0], response, true);
    expect(out).toBe(response);
    expect([...out.headers.keys()]).toEqual(["content-type"]);
  });
});
