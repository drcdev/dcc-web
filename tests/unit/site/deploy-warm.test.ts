// Unit tests for scripts/deploy/warm.ts, the post-deploy cache warm-up. `fetch` is always a stub: no network.
import { describe, expect, it } from "vitest";
import { sitemapAddresses, warmCache } from "../../../scripts/deploy/warm.ts";

const ORIGIN = "https://www.example.test";
const sitemap = (...locs: string[]) =>
  `<?xml version="1.0"?><urlset>${locs.map((l) => `<url><loc>${l}</loc></url>`).join("")}</urlset>`;

interface Call {
  url: string;
  method?: string;
  userAgent?: string;
}

function stub(handler: (url: string) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fn = ((input: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    calls.push({ url: String(input), method: init?.method, userAgent: headers.get("user-agent") ?? undefined });
    return Promise.resolve(handler(String(input)));
  }) as unknown as typeof fetch;
  return { fn, calls };
}

describe("sitemapAddresses", () => {
  it("keeps same-origin addresses, unescapes &amp;, adds the home page and de-duplicates in order", () => {
    const xml = sitemap(`${ORIGIN}/about/`, `${ORIGIN}/a/?x=1&amp;y=2`, "https://other.test/z/", `${ORIGIN}/about/`, "http://www.example.test/q/");
    expect(sitemapAddresses(xml, ORIGIN)).toEqual([`${ORIGIN}/about/`, `${ORIGIN}/a/?x=1&y=2`, `${ORIGIN}/`]);
  });
});

describe("warmCache", () => {
  it("reads the sitemap first, then requests each same-host address once with GET and the user agent", async () => {
    const { fn, calls } = stub((url) =>
      url.endsWith("/sitemap.xml")
        ? new Response(sitemap(`${ORIGIN}/about/`, `${ORIGIN}/`, "https://other.test/x/"))
        : new Response("page"),
    );
    const result = await warmCache({ origin: ORIGIN, fetch: fn });
    expect(calls[0]!.url).toBe(`${ORIGIN}/sitemap.xml`);
    expect(calls.slice(1).map((c) => c.url).sort()).toEqual([`${ORIGIN}/`, `${ORIGIN}/about/`]);
    expect(calls.every((c) => (c.method ?? "GET") === "GET" && c.userAgent === "cache-warm/1")).toBe(true);
    expect(calls.some((c) => c.url.includes("other.test"))).toBe(false);
    expect(result).toEqual({ total: 2, ok: 2, failed: 0, sitemapOk: true });
  });

  it("never has more than the concurrency in flight", async () => {
    const locs = Array.from({ length: 10 }, (_, i) => `${ORIGIN}/p${i}/`);
    let inFlight = 0;
    let peak = 0;
    const calls: string[] = [];
    const fn = (async (input: string) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith("/sitemap.xml")) return new Response(sitemap(...locs));
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      return new Response("ok");
    }) as unknown as typeof fetch;
    const result = await warmCache({ origin: ORIGIN, fetch: fn, concurrency: 4 });
    expect(peak).toBe(4);
    expect(result.ok).toBe(11);
  });

  it("counts a 500, a rejection and a timeout as failed and still resolves", async () => {
    const fn = ((input: string, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/sitemap.xml")) return Promise.resolve(new Response(sitemap(`${ORIGIN}/a/`, `${ORIGIN}/b/`, `${ORIGIN}/c/`)));
      if (url.endsWith("/a/")) return Promise.resolve(new Response("no", { status: 500 }));
      if (url.endsWith("/b/")) return Promise.reject(new Error("boom"));
      if (url.endsWith("/c/"))
        return new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))));
      return Promise.resolve(new Response("ok"));
    }) as unknown as typeof fetch;
    const result = await warmCache({ origin: ORIGIN, fetch: fn, timeoutMs: 20 });
    expect(result).toEqual({ total: 4, ok: 1, failed: 3, sitemapOk: true });
  });

  it("returns sitemapOk false with no further requests when the sitemap fails", async () => {
    for (const handler of [() => new Response("x", { status: 503 }), () => Promise.reject(new Error("down"))]) {
      const { fn, calls } = stub(handler as () => Response);
      const result = await warmCache({ origin: ORIGIN, fetch: fn });
      expect(result).toEqual({ total: 0, ok: 0, failed: 0, sitemapOk: false });
      expect(calls).toHaveLength(1);
    }
  });
});
