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

/** The hint with each named collection's tag added once. */
export function withCollectionTags(hint: CmsCacheHint, collections: readonly string[]): { tags: string[]; lastModified?: Date } {
  return { tags: [...new Set([...collections, ...(hint.tags ?? [])])], ...(hint.lastModified ? { lastModified: hint.lastModified } : {}) };
}

/** The hint with the `posts` tag added once. */
export function withPostsTag(hint: CmsCacheHint): { tags: string[]; lastModified?: Date } {
  return withCollectionTags(hint, ["posts"]);
}

/** Tags the route's response for the edge cache with each collection's tag, the entry's id and its references' ids (in the hint). */
export function cacheForCollections(cache: RouteCache | undefined, hint: CmsCacheHint, collections: readonly string[]): void {
  cache?.set(withCollectionTags(hint, collections));
}

/** Tags the route's response for the edge cache. */
export function cacheForPosts(cache: RouteCache | undefined, hint: CmsCacheHint): void {
  cacheForCollections(cache, hint, ["posts"]);
}

/**
 * Tags the route's response with its own collections and with what the shell reads: the `pages` tag and both menu
 * tags (slice 9, GC2). Every page draws the header and the footer, so a change to a menu or to a published page's
 * address purges every page.
 */
export function cacheWithShell(cache: RouteCache | undefined, hint: CmsCacheHint, collections: readonly string[], shell: { tags: readonly string[] }): void {
  cache?.set(withCollectionTags({ ...hint, tags: [...(hint.tags ?? []), ...shell.tags] }, collections));
}
