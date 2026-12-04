// The questions API reads a post's text from the site itself (specs/054 FR-017, FR-018, contracts/post-rendering.md Q4).
// These tests go through the Worker entry (src/lib/worker-entry.ts), so the API sees the `ASSETS` stand-in the
// production Worker gives it, with a fake site behind it and a fake model. No test reaches a real model.
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkerEntry } from "../../src/lib/worker-entry";
import worker from "../src/index";
import { BUCKET_CAPACITY } from "../src/questions/config";
import { fakeAi, makeSource, ORIGIN } from "./helpers";

const MODEL_TEXT = "What evidence supports the main claim?\nWho might disagree with this view?\nWhat would change the conclusion?";
const URL_ = `${ORIGIN}/api/questions`;
const hashOf = (char: string) => char.repeat(64);

type Source = Awaited<ReturnType<typeof makeSource>>;

/** A fake site: answers a question-source address for the posts it holds, and records every request it gets. */
function fakeSite(posts: Record<string, Source>) {
  const seen: Request[] = [];
  const site = {
    async fetch(request: Request) {
      seen.push(request);
      const match = /^\/writing\/([^/]+)\/question-source\.json$/.exec(new URL(request.url).pathname);
      const post = match && posts[match[1]!];
      if (!post) return new Response("Not found", { status: 404 });
      return new Response(JSON.stringify(post), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  };
  return { site, seen };
}

/** The real ASSETS binding: it must never be asked for a question source. */
function fakeRealAssets() {
  const requested: string[] = [];
  return { requested, fetch: async (input: Request) => (requested.push(new URL(input.url).pathname), new Response("asset", { status: 200 })) };
}

async function call(
  site: { fetch(request: Request): Promise<Response> },
  body: unknown,
  { url = URL_, headers = {}, ai = fakeAi({ text: MODEL_TEXT }), assets = fakeRealAssets() }: {
    url?: string;
    headers?: Record<string, string>;
    ai?: ReturnType<typeof fakeAi>;
    assets?: ReturnType<typeof fakeRealAssets>;
  } = {},
) {
  const entry = createWorkerEntry({ api: worker as never, site: site as never });
  const ctx = createExecutionContext();
  const request = new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN, "Sec-Fetch-Site": "same-origin", ...headers },
    body: JSON.stringify(body),
  });
  const bindings = { ...env, AI: ai, ASSETS: assets } as unknown as Env;
  const response = await entry.fetch(request, bindings, ctx);
  await waitOnExecutionContext(ctx);
  return { response, ai, assets };
}

const rows = async () =>
  (await env.DB.prepare("SELECT slug, content_hash FROM question_sets ORDER BY created_at").all<{ slug: string; content_hash: string }>()).results;

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM question_sets").run();
  await env.DB.prepare("UPDATE usage_bucket SET tokens = ?, updated_at = ? WHERE id = 1").bind(BUCKET_CAPACITY, Date.now()).run();
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("questions API: the source comes from the site (FR-017)", () => {
  it("generates from the published post's text, read through the site and never the real assets", async () => {
    const source = await makeSource({ slug: "a-post", text: "UNIQUE-SITE-TEXT written decisions beat meetings." });
    const { site, seen } = fakeSite({ "a-post": source });
    const { response, ai, assets } = await call(site, { slug: "a-post", hash: source.hash });
    expect(response.status).toBe(200);
    expect(((await response.json()) as { source: string }).source).toBe("generated");
    expect(seen).toHaveLength(1);
    expect(new URL(seen[0]!.url).pathname).toBe("/writing/a-post/question-source.json");
    expect(JSON.stringify(ai.calls[0]!.inputs)).toContain("UNIQUE-SITE-TEXT");
    expect(assets.requested).toEqual([]);
  });

  it("sends the site a bare GET: no cookie, authorization, query, preview token or caller header", async () => {
    const source = await makeSource({ slug: "a-post", text: "Some text." });
    const { site, seen } = fakeSite({ "a-post": source });
    const { response } = await call(
      site,
      { slug: "a-post", hash: source.hash, path: "/writing/other/question-source.json", url: "https://evil.example/x", _preview: "token" },
      {
        url: `${URL_}?slug=other&_preview=abc&text=injected`,
        headers: {
          Cookie: "session=secret",
          Authorization: "Bearer secret",
          "CF-Access-Jwt-Assertion": "jwt",
          "X-Preview-Token": "abc",
        },
      },
    );
    expect(response.status).toBe(200);
    const read = seen[0]!;
    const readUrl = new URL(read.url);
    expect(read.method).toBe("GET");
    expect(readUrl.pathname).toBe("/writing/a-post/question-source.json");
    expect(readUrl.search).toBe("");
    expect(readUrl.origin).toBe(ORIGIN);
    for (const name of ["cookie", "authorization", "cf-access-jwt-assertion", "x-preview-token"]) {
      expect(read.headers.get(name)).toBeNull();
    }
    expect([...read.headers.keys()].sort()).toEqual([]);
  });

  it("a draft and an unknown address get the same status and body and call no model", async () => {
    // The site answers a draft's question source exactly as it answers an unknown address's (404).
    const { site } = fakeSite({});
    const ai = fakeAi({ text: MODEL_TEXT });
    const draft = await call(site, { slug: "a-draft", hash: hashOf("a") }, { ai });
    const unknown = await call(site, { slug: "no-such-post", hash: hashOf("a") }, { ai });
    expect(draft.response.status).toBe(404);
    expect(draft.response.status).toBe(unknown.response.status);
    expect(await draft.response.text()).toBe(await unknown.response.text());
    expect(ai.calls).toHaveLength(0);
  });

  it("a request from another origin is refused before the site is asked", async () => {
    const source = await makeSource({ slug: "a-post", text: "Some text." });
    const { site, seen } = fakeSite({ "a-post": source });
    const { response, ai } = await call(site, { slug: "a-post", hash: source.hash }, { headers: { Origin: "https://evil.example" } });
    expect(response.status).toBe(403);
    expect(seen).toHaveLength(0);
    expect(ai.calls).toHaveLength(0);
  });

  it("a post with a changed hash regenerates once for the new version and the old set is dropped", async () => {
    const v1 = await makeSource({ slug: "a-post", text: "First version of the text." });
    const v2 = await makeSource({ slug: "a-post", text: "Second version of the text." });
    const ai = fakeAi({ text: MODEL_TEXT });
    const first = await call(fakeSite({ "a-post": v1 }).site, { slug: "a-post", hash: v1.hash }, { ai });
    expect(((await first.response.json()) as { source: string }).source).toBe("generated");
    // The post is republished: the site now holds the second version.
    const { site, seen } = fakeSite({ "a-post": v2 });
    const regenerated = await call(site, { slug: "a-post", hash: v2.hash }, { ai });
    expect(((await regenerated.response.json()) as { source: string }).source).toBe("generated");
    const again = await call(site, { slug: "a-post", hash: v2.hash }, { ai });
    expect(((await again.response.json()) as { source: string }).source).toBe("cached");
    expect(ai.calls).toHaveLength(2);
    expect(seen).toHaveLength(1);
    expect(await rows()).toEqual([{ slug: "a-post", content_hash: v2.hash }]);
  });

  it("a page still showing the old version is told it is stale and no model runs", async () => {
    const v1 = await makeSource({ slug: "a-post", text: "First version of the text." });
    const v2 = await makeSource({ slug: "a-post", text: "Second version of the text." });
    const ai = fakeAi({ text: MODEL_TEXT });
    const { response } = await call(fakeSite({ "a-post": v2 }).site, { slug: "a-post", hash: v1.hash }, { ai });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ ok: false, error: "stale" });
    expect(ai.calls).toHaveLength(0);
  });
});
