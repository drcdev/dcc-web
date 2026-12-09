// The preamble the four listing routes share (all posts, the two series, a topic): the page number, the read of
// the posts and the menus, the route's own choice of posts, the cut into pages, and the cache tags. It returns the
// answer to send (not found, or the read failure) or the page and the navigation to draw. The order is fixed: an
// invalid page number answers before any read, an unknown topic after it (`select` returns undefined).
import { cacheWithShell, type RouteCache } from "./cache.ts";
import { answerNotFound, answerReadFailure, type AnswerContext } from "./failure.ts";
import { getSiteNavigation, type SiteNavigation } from "./navigation.ts";
import { pageNumber, paginate, type Page } from "./pagination.ts";
import { getPublishedPosts, type CmsPostSummary } from "./posts.ts";

/** What a listing route's `Astro` gives the helper. */
export interface ListingContext extends AnswerContext {
  params: { page?: string | undefined };
  cache?: RouteCache | undefined;
}

/** Reads the listing a route draws: `select` picks the route's posts from all of them, or returns undefined for a 404. */
export async function readPostListing(
  context: ListingContext,
  select: (posts: CmsPostSummary[]) => CmsPostSummary[] | undefined,
): Promise<Response | { page: Page<CmsPostSummary>; navigation: SiteNavigation }> {
  const number = pageNumber(context.params.page);
  if (number === undefined) return answerNotFound(context);
  let read: Awaited<ReturnType<typeof getPublishedPosts>>;
  let navigationRead: Awaited<ReturnType<typeof getSiteNavigation>>;
  try {
    [read, navigationRead] = await Promise.all([getPublishedPosts(), getSiteNavigation()]);
  } catch (error) {
    return answerReadFailure(context, error);
  }
  const chosen = select(read.posts);
  const page = chosen && paginate(chosen, number);
  if (!page) return answerNotFound(context);
  cacheWithShell(context.cache, read.cacheHint, ["posts"], navigationRead.cacheHint);
  return { page, navigation: navigationRead.navigation };
}
