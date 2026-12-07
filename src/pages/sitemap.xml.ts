// The site's own sitemap, `/sitemap.xml`, drawn on request (slice 9, FR-016; research R3; contracts/public-routes.md
// G9, GC3). The address list lives in `src/lib/cms/sitemap.ts`. The response is tagged `pages`, `posts` and
// `projects`, so a publish of any of them purges it. A failed read answers a 503 that is never cached, never a
// short list.
import type { APIRoute } from "astro";
import { cacheForCollections } from "../lib/cms/cache.ts";
import { answerEndpointFailure } from "../lib/cms/failure.ts";
import { getSitemap } from "../lib/cms/sitemap.ts";

export const prerender = false;

export const GET: APIRoute = async ({ site, cache }) => {
  if (!site) throw new Error("The sitemap needs Astro's `site` (astro.config.mjs).");
  let sitemap: Awaited<ReturnType<typeof getSitemap>>;
  try {
    sitemap = await getSitemap(site.origin);
  } catch (error) {
    return answerEndpointFailure(error);
  }
  cacheForCollections(cache, sitemap.cacheHint, ["pages", "posts", "projects"]);
  return new Response(sitemap.xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
