// The blog feed, `/writing/rss.xml`, drawn on request from the published posts EmDash holds (slice 8, R6;
// spec 008 US6; contracts/feed.md; FR-007, FR-036, FR-037). Built with the official `@astrojs/rss` integration
// (docs.astro.build/en/recipes/rss/). `getPublishedPosts()` returns published posts only and the feed drops
// drafts again, so a draft never appears. `context.site` is the build's own origin (astro.config.mjs,
// resolveSiteOrigin), so a preview feed points at the preview. A failed read answers a 5xx that is never
// cached, not a feed with no items (L5).
import rss from "@astrojs/rss";
import type { APIRoute } from "astro";
import { cacheForPosts } from "../../lib/cms/cache.ts";
import { answerEndpointFailure } from "../../lib/cms/failure.ts";
import { getPublishedPosts } from "../../lib/cms/posts.ts";
import { feedOptions } from "../../lib/feed.ts";

export const prerender = false;

export const GET: APIRoute = async ({ site, cache }) => {
  if (!site) throw new Error("The feed needs Astro's `site` (astro.config.mjs).");
  let read: Awaited<ReturnType<typeof getPublishedPosts>>;
  try {
    read = await getPublishedPosts();
  } catch (error) {
    return answerEndpointFailure(error);
  }
  cacheForPosts(cache, read.cacheHint);
  return rss(
    feedOptions(
      read.posts.map(({ slug, title, summary, date, updated, draft }) => ({ slug, title, summary, date, updated, draft })),
      site,
    ),
  );
};
