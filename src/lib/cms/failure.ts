// The shared answers of the on-request routes when a read cannot give a page (slice 8, FR-002a, FR-014,
// FR-024e; contracts/public-routes.md C8, contracts/post-rendering.md L5). Every route that reads posts
// answers a failed read with the site's error page and a 5xx, and a missing page with the shared not-found
// page and a 404. Neither is ever cached: `Cloudflare-CDN-Cache-Control: no-store` tells the edge so, and
// no cache tag is sent. The answers carry `Cache-Control: no-store` too, and that header is what keeps them
// out of Astro's route cache: EmDash's middleware calls `cache.set(false)` for a response with
// `private` or `no-store`, and without that Astro would apply the route rule's five-minute lifetime to
// the answer whatever its status. The cause is logged on the server and never reaches the response, and a
// failed read never becomes a short or empty page.

/** What an Astro page or endpoint context gives these helpers. */
export interface AnswerContext {
  rewrite(path: string): Promise<Response>;
}

const NO_STORE = { "Cloudflare-CDN-Cache-Control": "no-store", "Cache-Control": "no-store" } as const;

/** A copy of `page` with the given status and the never-cached headers, and no cache tag. */
async function uncached(page: Response, status: number): Promise<Response> {
  const headers = new Headers(page.headers);
  headers.delete("Cache-Tag");
  for (const [name, value] of Object.entries(NO_STORE)) headers.set(name, value);
  return new Response(await page.arrayBuffer(), { status, headers });
}

/** The site's error page with status 500, for a page whose read of the content database threw. */
export async function answerReadFailure(context: AnswerContext, error: unknown): Promise<Response> {
  console.error("A read of the posts failed:", error);
  return uncached(await context.rewrite("/500"), 500);
}

/**
 * The site's not-found page with status 404, the same for a draft, an unknown address and a reserved one.
 * The page is the prerendered `404.html`, which Astro cannot rewrite to from an on-demand route
 * (docs.astro.build/en/reference/errors/forbidden-rewrite/), so it is read from the Worker's static
 * assets: the very page a visitor to any other missing address gets. Its answer is never cached.
 */
export async function answerNotFound(context: { request: Request }): Promise<Response> {
  const { env } = await import("cloudflare:workers");
  const assets = env.ASSETS;
  const origin = new URL(context.request.url).origin;
  let page = await assets?.fetch(new Request(new URL("/404", origin)));
  // The asset layer may answer with a redirect to the page's canonical address.
  const location = page && page.status >= 300 && page.status < 400 ? page.headers.get("Location") : null;
  if (location && assets) page = await assets.fetch(new Request(new URL(location, origin)));
  if (!page || !page.ok) {
    return new Response("Page not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE } });
  }
  return uncached(page, 404);
}

/** For an endpoint that is not a page (feed, sitemap, question source): a plain 503, never cached. */
export function answerEndpointFailure(error: unknown): Response {
  console.error("A read of the posts failed:", error);
  return new Response("The posts could not be read. Try again shortly.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE },
  });
}

/** For an endpoint with nothing to answer: a plain 404 with one fixed body, never cached. */
export function answerEndpointNotFound(): Response {
  return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE } });
}
