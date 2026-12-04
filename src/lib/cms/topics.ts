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
