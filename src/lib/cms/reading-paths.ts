// STUB (slice 11, T002): Phase 4 (T023) replaces the body (data-model.md sections 2 and 3).
import type { ResolvedPath } from "../content/reading-path-view.ts";
import type { CmsCacheHint } from "./posts.ts";

/** The reading paths to draw, at most four. Throws when a read fails. */
export async function getReadingPaths(request: Request): Promise<{ paths: ResolvedPath[]; cacheHint: CmsCacheHint }> {
  void request;
  throw new Error("not implemented: slice 11 Phase 4 (T023)");
}
