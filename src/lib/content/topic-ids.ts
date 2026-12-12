// Pure display helpers for post topic ids (data-model.md "Free-form topic" and "Post"; FR-011).
// A post's topics may be controlled (src/config/topics.ts) or free-form. Posts are in EmDash, which keeps
// them as category terms, so no file rule checks a topic id.
import { findTopic, seriesIds } from "../../config/topics.ts";

const isSeries = (id: string) => (seriesIds as readonly string[]).includes(id);

/** The topics with the series first and the rest in written order. */
export function orderTopics<T extends string>(topics: readonly T[]): T[] {
  return [...topics.filter(isSeries), ...topics.filter((id) => !isSeries(id))];
}

/** The series id if any, else the first controlled id, else undefined. Colours a text-only card's border. */
export function mainTopic<T extends string>(topics: readonly T[]): T | undefined {
  return topics.find(isSeries) ?? topics.find((id) => findTopic(id) !== undefined);
}
