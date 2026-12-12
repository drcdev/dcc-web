// The site's own sitemap, `/sitemap.xml` (slice 9, FR-016; contracts/public-routes.md G9; research R3). It holds
// the address list that `/sitemap-writing.xml` held (the writing landing, all-posts, series and topic pages with
// every page number, every published post, the Projects page and every published project) and adds the
// published pages, at their own paths, and the wayfinder. It leaves out a page whose first segment a code route
// owns and a page whose address is a redirect source: neither can be reached. Addresses only, no `lastmod`, one
// `urlset`. A read that fails throws, so the route answers a 5xx that is never cached and never a short list.
import { redirects } from "../../config/redirects.ts";
import { topics } from "../../config/topics.ts";
import { PAGE_RESERVED_SEGMENTS } from "../content-model.ts";
import { pageCount } from "./pagination.ts";
import { getPublishedPages } from "./pages.ts";
import { getPublishedPosts } from "./posts.ts";
import type { CmsCacheHint } from "./posts.ts";
import { getPublishedProjects } from "./projects.ts";
import { RESERVED_SLUGS } from "./reserved.ts";
import { type SitemapExclusionRow, isOwnAddress, readSitemapExclusions, resolveCanonical } from "./seo-panel.ts";
import { readTopicTerms } from "./topic-terms.ts";
import { isInTopic, seriesPageIds, topicPageIds } from "./topics.ts";

const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** `base` and, for every page from 2 up, `base` + `n/`. */
function pagesOf(base: string, count: number): string[] {
  return Array.from({ length: pageCount(count) }, (_, index) => (index === 0 ? base : `${base}${index + 1}/`));
}

/** Every redirect source with the slash form dropped, so a page at `/x/` is matched by a source `/x`. */
const redirectSources = new Set(Object.keys(redirects).map((source) => source.replace(/\/$/, "")));

function isReachablePage(path: string): boolean {
  const first = path.split("/")[1] ?? "";
  if ((PAGE_RESERVED_SEGMENTS as readonly string[]).includes(first)) return false;
  return !redirectSources.has(path.replace(/\/$/, ""));
}

/**
 * Whether the panel keeps an entry out of the sitemap: marked noindex, or a canonical naming another address
 * (another path on this site, or another host). An entry with no row, or an own-address canonical, is listed.
 */
function leftOut(row: SitemapExclusionRow | undefined, ownPath: string, origin: string): boolean {
  if (!row) return false;
  if (row.noIndex) return true;
  const canonical = resolveCanonical(row.canonical, origin);
  return canonical !== undefined && !isOwnAddress(canonical, ownPath, origin);
}

/** The sitemap's `urlset` for `origin`, with the cache hint naming the collections it reads. */
export async function getSitemap(origin: string): Promise<{ xml: string; cacheHint: CmsCacheHint }> {
  const [pageRead, postRead, projectRead, panelRows, termRead] = await Promise.all([getPublishedPages(), getPublishedPosts(), getPublishedProjects(), readSitemapExclusions(), readTopicTerms()]);
  const panelOf = new Map(panelRows.map((row) => [`${row.collection}/${row.contentId}`, row]));
  const listed = (collection: string, contentId: string | undefined, ownPath: string) =>
    !leftOut(contentId === undefined ? undefined : panelOf.get(`${collection}/${contentId}`), ownPath, origin);
  const posts = postRead.posts.filter((post) => !RESERVED_SLUGS.has(post.slug));
  const inTopic = (id: string) => posts.filter((post) => isInTopic(post, id)).length;
  const addresses = [
    ...pageRead.pages.filter((page) => listed("pages", page.contentId, page.path)).map((page) => page.path).filter(isReachablePage),
    "/writing/",
    ...pagesOf("/writing/all/", posts.length),
    ...seriesPageIds(termRead.terms).flatMap((id) => pagesOf(`/writing/${id}/`, inTopic(id))),
    ...topicPageIds(posts, topics, termRead.terms).flatMap((id) => pagesOf(`/writing/topics/${id}/`, inTopic(id))),
    ...posts.filter((post) => listed("posts", post.contentId, post.href)).map((post) => post.href),
    "/projects/",
    ...projectRead.projects.filter((project) => listed("projects", project.contentId, project.href)).map((project) => project.href),
    "/interactive/wayfinder/",
  ];
  const body = [...new Set(addresses)].map((address) => `<url><loc>${escapeXml(new URL(address, origin).href)}</loc></url>`).join("");
  const tags = [...new Set(["pages", "posts", "projects", ...(pageRead.cacheHint.tags ?? []), ...(postRead.cacheHint.tags ?? []), ...(projectRead.cacheHint.tags ?? []), ...termRead.cacheHint.tags])];
  return {
    xml: `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`,
    cacheHint: { tags },
  };
}
