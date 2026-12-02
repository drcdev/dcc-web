import { describe, expect, it } from "vitest";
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
    expect(calls[0].env).toBe(env);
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
