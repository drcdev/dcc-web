// Topic pills from an EmDash entry's Categories (FR-012; data-model.md "TopicRef"). Pure: the
// settings list is passed in, so this runs without the CMS or Astro. Tags are ignored on posts.
import type { Topic } from "../../config/topics.ts";
import { topics as defaultTopics } from "../../config/topics.ts";

/** What the templates read from one category term of an entry. */
export interface TermLike {
  slug: string;
  label: string;
}

/** `entry.data.terms`: terms grouped by taxonomy name. */
export type TermsByTaxonomy = Partial<Record<string, readonly TermLike[]>>;

export interface TopicRef {
  /** The term's slug, which is the topic's address segment. */
  id: string;
  /** True for the two series. */
  series: boolean;
}

/**
 * The topics of a post: its Categories, a repeat once, and at most one series, the first in the
 * settings order. Order otherwise follows the terms.
 */
export function topicsFromTerms(terms: TermsByTaxonomy | undefined, topics: readonly Topic[]): TopicRef[] {
  const categories = terms?.category ?? [];
  const seen = new Set<string>();
  const refs: TopicRef[] = [];
  for (const term of categories) {
    if (!term || typeof term.slug !== "string" || term.slug === "" || seen.has(term.slug)) continue;
    seen.add(term.slug);
    const setting = topics.find((topic) => topic.id === term.slug);
    refs.push(
      { id: term.slug, series: setting !== undefined },
    );
  }
  const firstSeries = topics.find((topic) => topic.series === true && seen.has(topic.id))?.id;
  return refs.filter((ref) => !ref.series || ref.id === firstSeries);
}

/**
 * The plain topics shown in the pill row: every non-series term with at least one post in `posts`, most posts
 * first, then label A to Z (case-insensitive), then slug. A series is never listed; an address with no term is not a topic.
 */
export function pillRowIds(
  posts: readonly { topics: readonly string[]; categories?: readonly string[] }[],
  terms: readonly TopicTerm[] | undefined,
  settings: readonly Topic[] = defaultTopics,
): string[] {
  const rows = topicPageIds(terms, settings).flatMap((id) => {
    const count = posts.filter((post) => isInTopic(post, id)).length;
    return count > 0 ? [{ id, count, name: shownTopic(id, terms, settings)?.name ?? id }] : [];
  });
  return rows
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((row) => row.id);
}

/** Every non-series term's slug, once each, sorted A to Z: the ids that have a topic page at `/writing/topics/<id>/`. */
export function topicPageIds(terms: readonly TopicTerm[] | undefined, settings: readonly Topic[] = defaultTopics): string[] {
  const series = new Set(settings.filter((topic) => topic.series === true).map((topic) => topic.id));
  return [...new Set((terms ?? []).map((term) => term.slug))].filter((slug) => !series.has(slug)).sort();
}

/** Every category slug of an entry, once each, in term order. Lists read this (see `PostSummary.categories`). */
export function categoryIds(terms: TermsByTaxonomy | undefined): string[] {
  const slugs = (terms?.category ?? []).flatMap((term) => (term && typeof term.slug === "string" && term.slug !== "" ? [term.slug] : []));
  return [...new Set(slugs)];
}

/** Whether a post is listed under a topic or series: any of its categories, not only the ones its pills show. */
export function isInTopic(post: { topics: readonly string[]; categories?: readonly string[] }, id: string): boolean {
  return (post.categories ?? post.topics).includes(id);
}

/** A Category term as the topic wording reads it. */
export interface TopicTerm {
  slug: string;
  label: string;
  description?: string;
}

/** Whether a Category term exists for the address. No term means the address is not a topic. */
export function hasTopicTerm(id: string, terms: readonly TopicTerm[] | undefined): boolean {
  return (terms ?? []).some((term) => term.slug === id);
}

/** The series that have a term, in settings order. A series with no term has no page and is shown nowhere. */
export function seriesPageIds(terms: readonly TopicTerm[] | undefined, settings: readonly Topic[] = defaultTopics): string[] {
  return settings.filter((topic) => topic.series === true && hasTopicTerm(topic.id, terms)).map((topic) => topic.id);
}

export interface ShownTopic {
  id: string;
  name: string;
  description: string | undefined;
  series: boolean;
}

/**
 * The name and description a topic shows, exactly as the Category term stores them: the label (the address when
 * the label is blank) and the description (`undefined` when blank). `undefined` when the address has no term.
 * Series comes from settings only.
 */
export function shownTopic(id: string, terms: readonly TopicTerm[] | undefined, settings: readonly Topic[] = defaultTopics): ShownTopic | undefined {
  const term = (terms ?? []).find((candidate) => candidate.slug === id);
  if (!term) return undefined;
  const setting = settings.find((topic) => topic.id === id);
  return {
    id,
    name: typeof term.label === "string" && term.label.trim() !== "" ? term.label : term.slug,
    description: typeof term.description === "string" && term.description.trim() !== "" ? term.description : undefined,
    series: setting?.series === true,
  };
}
