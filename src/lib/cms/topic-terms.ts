// The one read of the Category terms that topic names and descriptions come from (FR-001, FR-002, FR-005, FR-009).
import { getTaxonomyTermsWithCacheHint } from "emdash";
import type { TopicTerm } from "./topics.ts";

interface TermTree {
  slug: string;
  label: string;
  description?: string;
  children?: readonly TermTree[];
}

function flatten(terms: readonly TermTree[]): TopicTerm[] {
  return terms.flatMap((term) => [
    { slug: term.slug, label: term.label, ...(term.description === undefined ? {} : { description: term.description }) },
    ...flatten(term.children ?? []),
  ]);
}

export interface TopicTermsRead {
  terms: TopicTerm[];
  cacheHint: { tags: string[] };
}

/** Reads every Category term, flattened. A rejection propagates so the route answers the read failure. */
export async function readTopicTerms(): Promise<TopicTermsRead> {
  const { data, cacheHint } = await getTaxonomyTermsWithCacheHint("category", { includeCounts: false });
  return { terms: flatten(data as readonly TermTree[]), cacheHint: { tags: [...(cacheHint.tags ?? [])] } };
}

/** Puts the terms on `locals` for components to read through `shownTopic`. */
export function useTopicTerms(locals: App.Locals, read: TopicTermsRead): void {
  locals.topicTerms = read.terms;
}
