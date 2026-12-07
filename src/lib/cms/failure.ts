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
 * The page is drawn on request by the `/404` route, which the Worker rewrites to (slice 9, FR-006a, R7); no page
 * is prerendered, so there is no built `404.html` to read. Its answer is never cached. When the `/404` render
 * itself fails (its menu read threw while the database is down), the 5xx is kept and a rejected rewrite becomes
 * the error page, so a failed read is never dressed as a 404 (FR-007a, GM5).
 */
export async function answerNotFound(context: AnswerContext): Promise<Response> {
  let page: Response;
  try {
    page = await context.rewrite("/404");
  } catch (error) {
    return answerReadFailure(context, error);
  }
  return uncached(page, page.status >= 500 ? page.status : 404);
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
