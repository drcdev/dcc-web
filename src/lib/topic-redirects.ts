// The two old topic splat redirects (`/writing/topics/drift/*` and `/writing/topics/convergence/*` in the old
// public/_redirects; spec 013 FR-008a), answered on request (slice 9, FR-018, T060c). Cloudflare's `:splat` kept the
// rest of the address exactly, trailing slash included (`/writing/topics/drift/2/` went to `/writing/drift/2/`).
// Astro's `redirects` config fills a rest parameter without its trailing slash, which `trailingSlash` cannot change,
// so these two sources are small routes (src/pages/writing/topics/<series>/[...page].ts) instead of config entries,
// as the old sitemap addresses are (src/pages/sitemap-[collection].xml.ts). The bare `/writing/topics/<series>`
// stays a config entry in src/config/redirects.ts. tests/unit/site/redirects.test.ts holds every target to the old
// file's lines.
import type { APIContext } from "astro";

/** The series whose old topic addresses forward to `/writing/<series>/` with the rest of the address kept. */
export const TOPIC_FORWARD_SERIES = ["drift", "convergence"] as const;

/** Where the old file sent `pathname`, a request under `/writing/topics/<series>/`: the rest kept as asked. */
export function topicForwardTarget(series: string, pathname: string): string {
  const prefix = `/writing/topics/${series}/`;
  return `/writing/${series}/${pathname.startsWith(prefix) ? pathname.slice(prefix.length) : ""}`;
}

/**
 * The 301 for a topic forward route. The listing route rule (`/writing/topics/[topic]/[...page]`) also matches these
 * addresses, so `no-store` keeps the redirect out of Astro's route cache and the edge cache, with no cache tag.
 */
export function answerTopicForward(series: string, context: Pick<APIContext, "url">): Response {
  return new Response(null, {
    status: 301,
    headers: {
      Location: topicForwardTarget(series, context.url.pathname),
      "Cloudflare-CDN-Cache-Control": "no-store",
      "Cache-Control": "no-store",
    },
  });
}
