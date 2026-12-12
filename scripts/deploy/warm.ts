// scripts/deploy/warm.ts — the cache warm-up that runs after a production deploy. Cloudflare keys the Worker
// cache per Worker version, so a new deploy starts empty; this requests every address in `/sitemap.xml` once so
// the first visitor to each page gets a stored copy. Public GET requests to the production host only, no
// credentials. It never throws: a failure only means a slower first visit (docs/operations.md#workers-builds).

export interface WarmOptions {
  origin: string;
  fetch?: typeof fetch;
  concurrency?: number;
  timeoutMs?: number;
  userAgent?: string;
}

export interface WarmResult {
  total: number;
  ok: number;
  failed: number;
  sitemapOk: boolean;
}

/** Every `<loc>` of the sitemap on `origin` (`&amp;` unescaped), plus `origin/`, de-duplicated, in order. */
export function sitemapAddresses(xml: string, origin: string): string[] {
  const seen = new Set<string>();
  for (const match of xml.matchAll(/<loc>\s*([^<]*?)\s*<\/loc>/g)) {
    const address = match[1]!.replace(/&amp;/g, "&");
    let parsed: URL;
    try {
      parsed = new URL(address);
    } catch {
      continue;
    }
    if (parsed.origin === origin) seen.add(address);
  }
  seen.add(`${origin}/`);
  return [...seen];
}

/** Read the sitemap, then GET each address once, at most `concurrency` at a time. Never throws. */
export async function warmCache(options: WarmOptions): Promise<WarmResult> {
  const doFetch = options.fetch ?? globalThis.fetch;
  const concurrency = Math.max(1, options.concurrency ?? 4);
  const timeoutMs = options.timeoutMs ?? 15000;
  const headers = { "user-agent": options.userAgent ?? "cache-warm/1" };
  const get = async (url: string): Promise<boolean> => {
    try {
      const response = await doFetch(url, { method: "GET", headers, signal: AbortSignal.timeout(timeoutMs) });
      await response.arrayBuffer();
      return response.status >= 200 && response.status < 300;
    } catch {
      return false;
    }
  };

  let addresses: string[];
  try {
    const response = await doFetch(`${options.origin}/sitemap.xml`, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return { total: 0, ok: 0, failed: 0, sitemapOk: false };
    addresses = sitemapAddresses(await response.text(), options.origin);
  } catch {
    return { total: 0, ok: 0, failed: 0, sitemapOk: false };
  }

  let ok = 0;
  let next = 0;
  const worker = async () => {
    while (next < addresses.length) {
      if (await get(addresses[next++]!)) ok++;
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, addresses.length) }, worker));
  return { total: addresses.length, ok, failed: addresses.length - ok, sitemapOk: true };
}
