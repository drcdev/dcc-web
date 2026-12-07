// The three old sitemap addresses (`/sitemap-index.xml`, `/sitemap-0.xml`, `/sitemap-writing.xml`) answer a 301 to
// `/sitemap.xml`; any other `/sitemap-<name>.xml` answers a plain 404 that is never cached (slice 9, FR-016;
// contracts/public-routes.md G10). The redirect carries no cache tag.
import type { APIRoute } from "astro";
import { answerEndpointNotFound } from "../lib/cms/failure.ts";

export const prerender = false;

const OLD_NAMES = new Set(["index", "0", "writing"]);

// The page catch-all's route rule (`/[...slug]`) also matches this address, so a plain redirect would be tagged and
// cached by Astro's route cache. `no-store` keeps it out, the way the never-cached answers in failure.ts do.
export const GET: APIRoute = ({ params }) => {
  if (OLD_NAMES.has(params.collection ?? "")) {
    return new Response(null, {
      status: 301,
      headers: { Location: "/sitemap.xml", "Cloudflare-CDN-Cache-Control": "no-store", "Cache-Control": "no-store" },
    });
  }
  return answerEndpointNotFound();
};
