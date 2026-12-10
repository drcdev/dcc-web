// Where posts are read from EmDash (slice 8; data-model.md 1 and 2). Two readers serve the pages:
// `getPublishedPosts()` for lists, and `getPostBySlug()` for one post. Each returns the CMS cache hint
// for the route to pass to `Astro.cache.set()` (C2, C3). A failed query throws, so the route answers
// the error page and never a short list (L5, FR-024e). Entries are mapped one by one: a missing or
// unusable value is left out and the rest is kept (FR-013).
import { getEmDashCollection, getEmDashEntry } from "emdash";
import type { ImageValue } from "emdash";
import { topics } from "../../config/topics.ts";
import { selectRelated, sortNewestFirst } from "../content/post-order.ts";
import type { PostSummary } from "../content/post-summary.ts";
import { readingMinutes } from "../reading-time.ts";
import { toSeoPanel, type SeoPanel } from "./seo-panel.ts";
import { RESERVED_SLUGS } from "./reserved.ts";
import { categoryIds, topicsFromTerms, type TermsByTaxonomy, type TopicRef } from "./topics.ts";

export type { PostSummary };

/** The cache hint EmDash returns with a read, for `Astro.cache.set()`. */
export interface CmsCacheHint {
  tags?: string[];
  lastModified?: Date;
}

/** `PostSummary` with the category terms it was made from (labels and series flags). */
export interface CmsPostSummary extends PostSummary {
  topicRefs: TopicRef[];
  /** The post's translation group: the key the career step relation links to (slice 11, R2). */
  group?: string;
  /** EmDash's id for the entry (`data.id`), the key the sitemap matches the SEO panel table on (spec 058). */
  contentId?: string;
}

export interface CmsPostView extends CmsPostSummary {
  /** Portable Text blocks. */
  content: unknown[];
  isPreview: boolean;
  seriesId?: string;
  relatedPosts: CmsPostSummary[];
  /** The entry's SEO panel, normalised (spec 058). */
  seo: SeoPanel;
}

interface RawEntry {
  id: string;
  data: Record<string, unknown>;
}

function toDate(value: unknown): Date | undefined {
  if (value instanceof Date || typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }
  return undefined;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function toFeatureImage(value: unknown): CmsPostSummary["featureImage"] {
  if (typeof value !== "object" || value === null) return undefined;
  const image = value as Record<string, unknown>;
  // EmDash fills `meta.storageKey` from the media record when it saves a local picture (`normalizeFieldValues`), so a
  // value with neither an address nor a storage key names a record that is gone and is left out, as for pages.
  const storageKey = (image.meta as { storageKey?: unknown } | undefined)?.storageKey;
  const usable = (typeof image.src === "string" && image.src !== "") || (typeof storageKey === "string" && storageKey !== "");
  if (!usable) return undefined;
  const caption = text(image.caption);
  return { value: image as unknown as ImageValue, alt: text(image.alt), ...(caption ? { caption } : {}) };
}

/** One entry as a card or list item, or undefined when it has no slug, a reserved slug or no usable date. */
export function toPostSummary(entry: RawEntry): CmsPostSummary | undefined {
  const slug = entry.id;
  if (typeof slug !== "string" || slug === "" || RESERVED_SLUGS.has(slug)) return undefined;
  const { data } = entry;
  const date = toDate(data.date);
  if (!date) return undefined;
  const updated = toDate(data.updated);
  const topicRefs = topicsFromTerms(data.terms as TermsByTaxonomy | undefined, topics);
  const featureImage = toFeatureImage(data.feature_image);
  return {
    slug,
    href: `/writing/${slug}/`,
    title: text(data.title),
    summary: text(data.summary),
    date,
    ...(updated && updated.getTime() >= date.getTime() ? { updated } : {}),
    topics: topicRefs.map((ref) => ref.id),
    categories: categoryIds(data.terms as TermsByTaxonomy | undefined),
    topicRefs,
    ...(text(data.id) ? { contentId: text(data.id) } : {}),
    ...(typeof data.translationGroup === "string" && data.translationGroup !== "" ? { group: data.translationGroup } : {}),
    ...(featureImage ? { featureImage } : {}),
    featured: data.featured === true,
    draft: data.status === "draft",
    minutesRead: readingMinutes(data.content as unknown[]),
  };
}

/** One entry as the post page needs it: the summary, the body, the series and the related posts. */
export function toPostView(
  entry: RawEntry,
  published: readonly CmsPostSummary[],
  { isPreview }: { isPreview: boolean },
): CmsPostView | undefined {
  const summary = toPostSummary(entry);
  if (!summary) return undefined;
  const content = Array.isArray(entry.data.content) ? (entry.data.content as unknown[]) : [];
  const seriesId = summary.topicRefs.find((ref) => ref.series)?.id;
  return {
    ...summary,
    content,
    isPreview,
    ...(seriesId ? { seriesId } : {}),
    relatedPosts: selectRelated(summary, published),
    seo: toSeoPanel(entry),
  };
}

/** Every published post, newest first, in one query however many there are (FR-002c). */
export async function getPublishedPosts(): Promise<{ posts: CmsPostSummary[]; cacheHint: CmsCacheHint }> {
  const { entries, error, cacheHint } = await getEmDashCollection("posts", { status: "published" });
  if (error) throw error;
  const posts = entries.flatMap((entry) => toPostSummary(entry as unknown as RawEntry) ?? []);
  return { posts: sortNewestFirst(posts), cacheHint };
}

/**
 * One post by slug, with its related posts. `post` is null for an unknown slug, a reserved slug, and
 * a draft outside a preview (the route answers the same not-found page for all three, FR-014).
 */
export async function getPostBySlug(
  slug: string,
  { preview }: { preview: boolean },
): Promise<{ post: CmsPostView | null; isPreview: boolean; cacheHint: CmsCacheHint }> {
  const none = { post: null, isPreview: false, cacheHint: {} };
  if (RESERVED_SLUGS.has(slug)) return none;
  const { entry, error, isPreview, cacheHint } = await getEmDashEntry("posts", slug);
  if (error) throw error;
  const previewing = preview && isPreview;
  if (!entry || (!previewing && entry.data.status !== "published")) return { ...none, cacheHint };
  const list = await getPublishedPosts();
  const post = toPostView(entry as unknown as RawEntry, list.posts, { isPreview: previewing }) ?? null;
  return {
    post,
    isPreview: previewing,
    cacheHint: { ...list.cacheHint, ...cacheHint, tags: [...new Set([...(cacheHint.tags ?? []), ...(list.cacheHint.tags ?? [])])] },
  };
}
