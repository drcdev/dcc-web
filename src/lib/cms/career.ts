// STUB (slice 11, T003): Phase 4 (T024) replaces the body (data-model.md sections 2 and 3).
import type { Timeline } from "../content/career-view.ts";
import type { CmsCacheHint } from "./posts.ts";

/** The career timeline to draw. Throws when a read fails. */
export async function getCareerTimeline(request: Request): Promise<{ timeline: Timeline; cacheHint: CmsCacheHint }> {
  void request;
  throw new Error("not implemented: slice 11 Phase 4 (T024)");
}
