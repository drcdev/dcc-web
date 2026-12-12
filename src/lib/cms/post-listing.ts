// The preamble the four listing routes share (all posts, the two series, a topic): the page number, the read of
// the posts and the menus, the route's own choice of posts, the cut into pages, and the cache tags. It returns the
// answer to send (not found, or the read failure) or the page and the navigation to draw. The order is fixed: an
// invalid page number answers before any read, an unknown topic after it (`select` returns undefined).
import { cacheWithShell, type RouteCache } from "./cache.ts";
import { answerNotFound, answerReadFailure, type AnswerContext } from "./failure.ts";
import { getSiteNavigation, type SiteNavigation } from "./navigation.ts";
import { readTopicTerms, useTopicTerms } from "./topic-terms.ts";
import { pageNumber, paginate, type Page } from "./pagination.ts";
import type { TopicTerm } from "./topics.ts";
import { getPublishedPosts, type CmsPostSummary } from "./posts.ts";

/** What a listing route's `Astro` gives the helper. */
export interface ListingContext extends AnswerContext {
  locals: App.Locals;
  params: { page?: string | undefined };
  cache?: RouteCache | undefined;
}

/** Reads the listing a route draws: `select` picks the route's posts from all of them, or returns undefined for a 404. */
export async function readPostListing(
  context: ListingContext,
  select: (posts: CmsPostSummary[], terms: TopicTerm[]) => CmsPostSummary[] | undefined,
): Promise<Response | { page: Page<CmsPostSummary>; navigation: SiteNavigation; posts: CmsPostSummary[] }> {
  const number = pageNumber(context.params.page);
  if (number === undefined) return answerNotFound(context);
  let read: Awaited<ReturnType<typeof getPublishedPosts>>;
  let navigationRead: Awaited<ReturnType<typeof getSiteNavigation>>;
  let termsRead: Awaited<ReturnType<typeof readTopicTerms>>;
  try {
    [read, navigationRead, termsRead] = await Promise.all([getPublishedPosts(), getSiteNavigation(), readTopicTerms()]);
  } catch (error) {
    return answerReadFailure(context, error);
  }
  const chosen = select(read.posts, termsRead.terms);
  const page = chosen && paginate(chosen, number);
  if (!page) return answerNotFound(context);
  useTopicTerms(context.locals, termsRead);
  // The term read adds `emdash:taxonomy:category`, so a rename of a topic purges the page (FR-005).
  cacheWithShell(context.cache, read.cacheHint, ["posts"], { tags: [...navigationRead.cacheHint.tags, ...termsRead.cacheHint.tags] });
  return { page, navigation: navigationRead.navigation, posts: read.posts };
}
