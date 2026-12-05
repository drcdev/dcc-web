import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createWorkerEntry } from "../../../src/lib/worker-entry.ts";

function setup() {
  const calls: { who: string; request: Request; env: unknown; ctx: unknown }[] = [];
  const handler = (who: string) => ({
    fetch: async (request: Request, env: unknown, ctx: unknown) => {
      calls.push({ who, request, env, ctx });
      return new Response(who, { status: 207 });
    },
  });
  const entry = createWorkerEntry({ api: handler("api"), site: handler("site") });
  return { calls, entry };
}

// Q4 (FR-017): the questions API reads `/writing/<slug>/question-source.json` through `env.ASSETS`. On
// the Worker that path is an on-demand route, so the stand-in answers it by an in-process call to the
// site, with no credentials, cookies, query or preview token, and passes every other asset request on.
describe("createWorkerEntry ASSETS stand-in (Q4)", () => {
  function standIn() {
    const siteCalls: Request[] = [];
    const assetCalls: Request[] = [];
    const realAssets = {
      fetch: async (input: Request) => {
        assetCalls.push(input);
        return new Response("asset", { status: 200 });
      },
    };
    const entry = createWorkerEntry({
      api: {
        fetch: async (_request: Request, env: { ASSETS: { fetch(r: Request): Promise<Response> } }) => {
          (entry as unknown as { seenEnv: typeof env }).seenEnv = env;
          return new Response("{}");
        },
      },
      site: {
        fetch: async (request: Request) => {
          siteCalls.push(request);
          return new Response("source", { status: 200 });
        },
      },
    });
    const run = async () => {
      await entry.fetch(new Request("https://example.test/api/questions", { method: "POST" }), { ASSETS: realAssets, KEEP: 1 } as never, {});
      return (entry as unknown as { seenEnv: { ASSETS: { fetch(r: Request): Promise<Response> }; KEEP: number } }).seenEnv;
    };
    return { siteCalls, assetCalls, run };
  }

  it("answers question-source.json by calling the site, with no cookie, authorization, query or preview token", async () => {
    const { siteCalls, assetCalls, run } = standIn();
    const env = await run();
    const request = new Request("https://example.test/writing/a-post/question-source.json?_preview=tok", {
      headers: { cookie: "s=1", authorization: "Bearer x", "cf-access-jwt-assertion": "j" },
    });
    const response = await env.ASSETS.fetch(request);
    expect(await response.text()).toBe("source");
    expect(assetCalls).toHaveLength(0);
    expect(siteCalls).toHaveLength(1);
    const sent = siteCalls[0]!;
    expect(new URL(sent.url).pathname).toBe("/writing/a-post/question-source.json");
    expect(new URL(sent.url).search).toBe("");
    expect(sent.method).toBe("GET");
    expect([...sent.headers.keys()]).toEqual([]);
  });

  it.each(["/writing/a-post/", "/writing/a-post/question-source.json/x", "/writing/a/b/question-source.json", "/favicon.svg", "/question-source.json"])(
    "passes %s to the real ASSETS",
    async (path) => {
      const { siteCalls, assetCalls, run } = standIn();
      const env = await run();
      const response = await env.ASSETS.fetch(new Request(`https://example.test${path}`));
      expect(await response.text()).toBe("asset");
      expect(siteCalls).toHaveLength(0);
      expect(assetCalls).toHaveLength(1);
    },
  );

  it("leaves the rest of the environment as it was", async () => {
    const { run } = standIn();
    expect((await run()).KEEP).toBe(1);
  });

  it("gives the site handler the real environment, not the stand-in", async () => {
    const seen: unknown[] = [];
    const real = { fetch: async () => new Response("a") };
    const entry = createWorkerEntry({
      api: { fetch: async () => new Response("") },
      site: { fetch: async (_r: Request, env: unknown) => (seen.push(env), new Response("s")) },
    });
    const env = { ASSETS: real };
    await entry.fetch(new Request("https://example.test/"), env as never, {});
    expect(seen[0]).toBe(env);
  });
});

// C6: the API router does not pass through Astro, so the adapter's default no-store does not reach it.
describe("createWorkerEntry /api/* cache header (C6)", () => {
  it.each([200, 404, 429, 503])("marks a %s API response Cloudflare-CDN-Cache-Control: no-store", async (status) => {
    const entry = createWorkerEntry({
      api: { fetch: async () => new Response("x", { status, headers: { "content-type": "application/json" } }) },
      site: { fetch: async () => new Response("s") },
    });
    const response = await entry.fetch(new Request("https://example.test/api/questions"), {} as never, {});
    expect(response.status).toBe(status);
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.text()).toBe("x");
  });

  it("works when the API response has immutable headers", async () => {
    const entry = createWorkerEntry({
      api: { fetch: async () => Response.redirect("https://example.test/y", 302) },
      site: { fetch: async () => new Response("s") },
    });
    const response = await entry.fetch(new Request("https://example.test/api/x"), {} as never, {});
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe("no-store");
  });

  it("does not add the header to a site response", async () => {
    const entry = createWorkerEntry({
      api: { fetch: async () => new Response("a") },
      site: { fetch: async () => new Response("s") },
    });
    const response = await entry.fetch(new Request("https://example.test/"), {} as never, {});
    expect(response.headers.has("cloudflare-cdn-cache-control")).toBe(false);
  });
});

describe("createWorkerEntry", () => {
  it.each(["/api/contact", "/api/questions", "/api/nope", "/api/messages/x"])("sends %s to the API router", async (path) => {
    const { calls, entry } = setup();
    const request = new Request(`https://example.test${path}`);
    const env = {};
    const ctx = {};
    const response = await entry.fetch(request as never, env as never, ctx);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ who: "api" });
    expect(calls[0].request).toBe(request);
    // The API gets the environment with the ASSETS stand-in laid over it (Q4), and everything else as it was.
    expect(calls[0].env).toMatchObject(env);
    expect(calls[0].ctx).toBe(ctx);
    expect(await response.text()).toBe("api");
    expect(response.status).toBe(207);
  });

  it.each(["/", "/about/", "/apix", "/writing/rss.xml", "/api"])("sends %s to the site", async (path) => {
    const { calls, entry } = setup();
    const request = new Request(`https://example.test${path}`);
    const env = {};
    const ctx = {};
    const response = await entry.fetch(request as never, env as never, ctx);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ who: "site" });
    expect(calls[0].request).toBe(request);
    expect(calls[0].env).toBe(env);
    expect(calls[0].ctx).toBe(ctx);
    expect(await response.text()).toBe("site");
  });
});

// E1: src/worker.ts hands everything except /api/* to EmDash's Worker fetch, and exports nothing
// else, so there is no cron handler, plugin bridge or co-editing class.
describe("src/worker.ts", () => {
  const source = readFileSync(fileURLToPath(new URL("../../../src/worker.ts", import.meta.url)), "utf-8");

  it("builds its export with createWorkerEntry and takes the site handler from EmDash's Worker", () => {
    expect(source).toContain("createWorkerEntry");
    expect(source).toMatch(/from\s+["']@emdash-cms\/cloudflare\/worker["']/);
    expect(source).not.toContain("@astrojs/cloudflare/handler");
  });

  it("exports only the default entry, with no scheduled handler, PluginBridge, EmDashRoom or EmDashRoomSite", () => {
    expect([...source.matchAll(/^export\s+(?:default|\{|const|class|function|\*)[^\n]*/gm)].map((m) => m[0].split(/[ ({]/)[1])).toEqual(["default"]);
    for (const banned of ["scheduled", "PluginBridge", "EmDashRoom", "EmDashRoomSite", "EmDashWorker"]) {
      expect(source, banned).not.toContain(banned);
    }
  });
});
