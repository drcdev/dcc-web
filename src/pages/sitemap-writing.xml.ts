// The part of the sitemap that is drawn on request, `/sitemap-writing.xml` (slice 8, R10, R11; FR-026;
// research R6). The built sitemap (`sitemap-0.xml`) holds the prerendered pages; the sitemap index names this
// one through `customSitemaps` (astro.config.mjs), so the index is still the one address robots.txt names.
// It lists the home page, About, the writing landing, all-posts, series and topic pages with every page number,
// and every published post, the Projects page and every published project (slice 10): addresses only, no `lastmod`, no draft and no post whose slug a code route owns.
// The self-assessment page is prerendered, so it is in `sitemap-0.xml`, not here. A failed read answers a
// 5xx that is never cached, never a short list (L5).
import type { APIRoute } from "astro";
import { seriesIds, topics } from "../config/topics.ts";
import { cacheForCollections } from "../lib/cms/cache.ts";
import { answerEndpointFailure } from "../lib/cms/failure.ts";
import { pageCount } from "../lib/cms/pagination.ts";
import { getPublishedPosts } from "../lib/cms/posts.ts";
import { getPublishedProjects } from "../lib/cms/projects.ts";
import { RESERVED_SLUGS } from "../lib/cms/reserved.ts";
import { isInTopic, topicPageIds } from "../lib/cms/topics.ts";

export const prerender = false;

const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** `base` and, for every page from 2 up, `base` + `n/`. */
function pagesOf(base: string, count: number): string[] {
  return Array.from({ length: pageCount(count) }, (_, index) => (index === 0 ? base : `${base}${index + 1}/`));
}

export const GET: APIRoute = async ({ site, cache }) => {
  if (!site) throw new Error("The sitemap needs Astro's `site` (astro.config.mjs).");
  let read: Awaited<ReturnType<typeof getPublishedPosts>>;
  let projectRead: Awaited<ReturnType<typeof getPublishedProjects>>;
  try {
    [read, projectRead] = await Promise.all([getPublishedPosts(), getPublishedProjects()]);
  } catch (error) {
    return answerEndpointFailure(error);
  }
  const posts = read.posts.filter((post) => !RESERVED_SLUGS.has(post.slug));
  const inTopic = (id: string) => posts.filter((post) => isInTopic(post, id)).length;
  const addresses = [
    "/",
    "/about/",
    "/writing/",
    ...pagesOf("/writing/all/", posts.length),
    ...(seriesIds as readonly string[]).flatMap((id) => pagesOf(`/writing/${id}/`, inTopic(id))),
    ...topicPageIds(posts, topics).flatMap((id) => pagesOf(`/writing/topics/${id}/`, inTopic(id))),
    ...posts.map((post) => post.href),
    "/projects/",
    ...projectRead.projects.map((project) => project.href),
  ];
  // The sitemap names both collections, so a publish of either purges it.
  cacheForCollections(cache, { ...read.cacheHint, tags: [...(read.cacheHint.tags ?? []), ...(projectRead.cacheHint.tags ?? [])] }, ["posts", "projects"]);
  const body = [...new Set(addresses)].map((address) => `<url><loc>${escapeXml(new URL(address, site).href)}</loc></url>`).join("");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
};
