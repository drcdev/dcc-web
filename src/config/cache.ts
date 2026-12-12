// The edge cache's one lifetime and the routes it covers (slice 8, contracts/public-routes.md C1,
// research R2). Every public page that shows a post is drawn on request and served from Cloudflare's cache. A copy is
// fresh for 5 minutes, then for up to 30 more days it is served at once while a fresh one is drawn in the
// background (docs.astro.build/en/guides/caching/). EmDash purges the `posts` tag and the entry's id on every
// publish, edit and unpublish, so a change shows at once; a page a missed purge left stale corrects itself on
// the first visit after the 5 minutes (that visitor gets the old copy). The series routes come from
// src/config/topics.ts (plain data), so the Astro
// config and the tests read the same list.
import { seriesIds, seriesRoutePattern } from "./topics.ts";

/** Seconds a copy is fresh, and seconds it may still be served stale while a new one is drawn. */
export const CACHE_LIFETIME = { maxAge: 300, swr: 2592000 } as const;

/**
 * Astro route patterns (the same `[param]` and `[...rest]` syntax as file-based routing) of the
 * on-demand public routes, the page catch-all `/[...slug]` included (slice 9, GC1). Nothing under /_emdash/: the admin and the
 * API are never cached, and a route with no rule declares no cache intent, so the adapter marks its
 * response `no-store`.
 */
export const CACHE_ROUTES: readonly string[] = [
  "/[...slug]",
  "/interactive/wayfinder",
  "/projects",
  "/projects/[slug]",
  "/writing",
  "/writing/[slug]",
  "/writing/[slug]/question-source.json",
  "/writing/all/[...page]",
  ...seriesIds.map(seriesRoutePattern),
  "/writing/topics/[topic]/[...page]",
  "/writing/rss.xml",
  "/sitemap.xml",
  "/robots.txt",
];

/** The `routeRules` value for astro.config.mjs: every route above with the one lifetime. */
export function cacheRouteRules(): Record<string, { maxAge: number; swr: number }> {
  return Object.fromEntries(CACHE_ROUTES.map((route) => [route, { ...CACHE_LIFETIME }]));
}
