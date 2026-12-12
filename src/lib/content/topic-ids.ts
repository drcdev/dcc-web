// Pure display helpers for post topic ids (data-model.md "Post"; FR-011). A post's topics are its
// Category terms, of which the series are named in src/config/topics.ts. Posts are in EmDash, which keeps
// them as category terms, so no file rule checks a topic id.
import { seriesIds } from "../../config/topics.ts";

const isSeries = (id: string) => (seriesIds as readonly string[]).includes(id);

/** The topics with the series first and the rest in written order. */
export function orderTopics<T extends string>(topics: readonly T[]): T[] {
  return [...topics.filter(isSeries), ...topics.filter((id) => !isSeries(id))];
}
