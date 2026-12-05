// Topic pills from an EmDash entry's Categories (FR-012; data-model.md "TopicRef"). Pure: the
// settings list is passed in, so this runs without the CMS or Astro. Tags are ignored on posts.
import type { Palette, Topic } from "../../config/topics.ts";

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
  /** The settings name when the topic is in `src/config/topics.ts`, else the term's label. */
  label: string;
  /** Present only when the topic has a settings entry. */
  colour?: Palette;
  /** True for the two series. */
  series: boolean;
  /** True when the topic has no settings entry. */
  freeForm: boolean;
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
      setting
        ? { id: setting.id, label: setting.name, colour: setting.colour, series: setting.series === true, freeForm: false }
        : { id: term.slug, label: typeof term.label === "string" ? term.label : term.slug, series: false, freeForm: true },
    );
  }
  const firstSeries = topics.find((topic) => topic.series === true && seen.has(topic.id))?.id;
  return refs.filter((ref) => !ref.series || ref.id === firstSeries);
}

/**
 * The ids that have a topic page at `/writing/topics/<id>/`: every non-series topic in the settings
 * (a topic with no posts still has its page), then each other category a post uses, sorted. A series has
 * its own address and is never listed here.
 */
export function topicPageIds(posts: readonly { topics: readonly string[]; categories?: readonly string[] }[], settings: readonly Topic[]): string[] {
  const controlled = settings.filter((topic) => topic.series !== true).map((topic) => topic.id);
  const known = new Set(settings.map((topic) => topic.id));
  const freeForm = [...new Set(posts.flatMap((post) => post.categories ?? post.topics))].filter((id) => !known.has(id)).sort();
  return [...controlled, ...freeForm];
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
