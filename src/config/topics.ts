// The controlled list of post topics (data-model.md "Topic"; research R2;
// FR-016). Only the id, colour and series flag live here. A topic's name and description live on its
// Category term in the CMS and are never written in code. A post names topics by `id`; the post schema accepts only these ids,
// so a typo of a controlled id fails the build; an id that is not controlled and not a near miss
// builds as a free-form topic (FR-011). The id is the topic's address,
// /writing/topics/{id}/, so keep an id once a post uses it.
//
// To add a topic: add one entry below and, if its colour is not yet in
// src/components/post/topic-styles.ts, one entry there (the unit test fails
// until both exist). Colours are the site's existing palettes and are unique.

/** The palettes defined in src/styles/global.css. */
export type Palette = "rust" | "sage" | "lavender" | "mist" | "sand" | "mauve" | "dusk";

export interface Topic {
  /** Lower-case letters, digits and hyphens, at most 40 characters, unique. */
  id: string;
  colour: Palette;
  /** Present (true) only on the two series, which have their own address and a marker. */
  series?: true;
}

export const topics = [
  {
    id: "compliant-data",
    colour: "rust",
  },
  {
    id: "technology-teams",
    colour: "sand",
  },
  {
    id: "agentic-ai",
    colour: "mauve",
  },
  {
    id: "healthcare-leadership",
    colour: "mist",
  },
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

/** The ids of the topics that are series, in list order. */
export const seriesIds = topics.filter((topic) => "series" in topic).map((topic) => topic.id) as readonly TopicId[];

/** The route pattern of a series' pages, `/writing/{id}/[...page]`; injected once per series id (astro.config.mjs). */
export const seriesRoutePattern = (id: string): string => `/writing/${id}/[...page]`;

/** The controlled topics shown in the pill row: every one that is not a series (FR-006). */
export const pillRowTopics = topics.filter((topic) => !("series" in topic));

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
