// Gives a post read's cache hint to Astro's route cache (slice 8, contracts/public-routes.md C2, C3, R2).
// The hint holds the tags EmDash purges on every publish, edit and unpublish (the `posts` tag, and an
// entry's own id for one post); `posts` is added here so every page that shows a post carries it even when
// a query returns no tags. The lifetime comes from `routeRules` (src/config/cache.ts). `cache` is optional
// so a unit test can call a route without one.
import type { CmsCacheHint } from "./posts.ts";

/** The part of `Astro.cache` these routes use. */
export interface RouteCache {
  set(hint: { tags?: string[]; lastModified?: Date }): void;
}

/** The hint with the `posts` tag added once. */
export function withPostsTag(hint: CmsCacheHint): { tags: string[]; lastModified?: Date } {
  return { tags: [...new Set(["posts", ...(hint.tags ?? [])])], ...(hint.lastModified ? { lastModified: hint.lastModified } : {}) };
}

/** Tags the route's response for the edge cache. */
export function cacheForPosts(cache: RouteCache | undefined, hint: CmsCacheHint): void {
  cache?.set(withPostsTag(hint));
}
