// The two series, the only topics with settings in code (data-model.md "Topic"; research R2). Only the id,
// colour and series flag live here. A series' name and description live on its Category term in the CMS and are
// never written in code. Every other Category term is a plain topic: it needs no entry here, takes the one mist
// pill and banner style, and is addressed at /writing/topics/{id}/. A series has its own address,
// /writing/{id}/, so keep its id once a post uses it.
//
// To add a series: add one entry below and, if its colour is not yet in
// src/components/post/topic-styles.ts, one entry there (the unit test fails until both exist). The series
// route, its cache rule and its injected-route class follow from this list.

/** The colours of the two series, from the palettes in src/styles/global.css. */
export type SeriesColour = "lavender" | "sage";

export interface Topic {
  /** Lower-case letters, digits and hyphens, at most 40 characters, unique. */
  id: string;
  colour: SeriesColour;
  /** Every entry is a series, which has its own address and a marker. */
  series: true;
}

export const topics = [
  {
    id: "drift",
    colour: "lavender",
    series: true,
  },
  {
    id: "convergence",
    colour: "sage",
    series: true,
  },
] as const satisfies readonly Topic[];

export type TopicId = (typeof topics)[number]["id"];

/** The ids of the series, in list order. */
export const seriesIds = topics.map((topic) => topic.id) as readonly TopicId[];

/** The route pattern of a series' pages, `/writing/{id}/[...page]`; injected once per series id (astro.config.mjs). */
export const seriesRoutePattern = (id: string): string => `/writing/${id}/[...page]`;

/** The address of a topic page: /writing/{id}/ for a series, /writing/topics/{id}/ for any other topic. */
export function topicHref(id: string): string {
  return seriesIds.includes(id as TopicId) ? `/writing/${id}/` : `/writing/topics/${id}/`;
}

/** The other series id, for the series banner's "Read {other}" link. */
export function otherSeries(id: string): TopicId {
  const other = seriesIds.find((seriesId) => seriesId !== id);
  if (!other) throw new Error(`No series other than "${id}".`);
  return other;
}

/** The topic with this id, or undefined. */
export function findTopic(id: string): (typeof topics)[number] | undefined {
  return topics.find((topic) => topic.id === id);
}

/** The series id among a post's topics, or undefined when the post is in no series. */
export function seriesOf(postTopics: readonly string[]): TopicId | undefined {
  return seriesIds.find((id) => postTopics.includes(id));
}
