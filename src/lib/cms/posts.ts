// Where posts are read from EmDash (slice 8; data-model.md 1 and 2). Two readers serve the pages:
// `getPublishedPosts()` for lists, and `getPostBySlug()` for one post. Each returns the CMS cache hint
// for the route to pass to `Astro.cache.set()` (C2, C3). A failed query throws, so the route answers
// the error page and never a short list (L5, FR-024e). Entries are mapped one by one: a missing or
// unusable value is left out and the rest is kept (FR-013).
//
// The two placeholder readers at the foot (`getPostSummaries`, `getPostLookup`) keep the home and
// About sections drawing until they are wired to the readers above (task T057).
import { getEmDashCollection, getEmDashEntry } from "emdash";
import type { ImageValue } from "emdash";
import { seriesIds, topics } from "../../config/topics.ts";
import { selectRelated, sortNewestFirst } from "../content/post-order.ts";
import type { PostSummary } from "../content/post-summary.ts";
import { readingMinutes } from "../reading-time.ts";
import { topicsFromTerms, type TermsByTaxonomy, type TopicRef } from "./topics.ts";

export type { PostSummary };

/** The cache hint EmDash returns with a read, for `Astro.cache.set()`. */
export interface CmsCacheHint {
  tags?: string[];
  lastModified?: Date;
}

/** Addresses under /writing/ that a code route owns; a post with one of these slugs is unreachable. */
const RESERVED_SLUGS: ReadonlySet<string> = new Set(["all", "topics", "rss.xml", ...seriesIds]);

/** `PostSummary` with the feature picture as the EmDash image value (T043 makes this the one `PostSummary`). */
export interface CmsPostSummary extends Omit<PostSummary, "featureImage"> {
  featureImage?: { value: ImageValue; alt: string; caption?: string };
  topicRefs: TopicRef[];
}

export interface CmsPostView extends CmsPostSummary {
  /** Portable Text blocks. */
  content: unknown[];
  isPreview: boolean;
  seriesId?: string;
  relatedPosts: CmsPostSummary[];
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
  if (typeof image.src !== "string" || image.src === "") {
    if (typeof image.id !== "string" || image.id === "") return undefined;
  }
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
    topicRefs,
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

/** Every post visible to a visitor, newest first (placeholder until T057). */
export async function getPostSummaries(): Promise<PostSummary[]> {
  return [];
}

/** Title and draft flag of every post, by slug (placeholder until T057). */
export async function getPostLookup(): Promise<Map<string, { title: string; draft: boolean }>> {
  return new Map();
}
