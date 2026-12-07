// STUB (slice 11, T001): Phase 4 (T022) replaces the body (data-model.md sections 2 and 3).
import type { CmsCacheHint } from "./posts.ts";

export interface NowView {
  /** `YYYY-MM-DD`, the UTC day of the stored datetime; absent when unreadable. */
  updated?: string;
  topics: { workingOn: string; reading: string; mbaResearch: string; aiExperiments: string };
  /** Present only when both stored fields hold text. */
  openTo?: { sentence: string; label: string };
}

/** The Now entry to draw, or null when none is published. Throws when the read fails. */
export async function getNow(request: Request): Promise<{ now: NowView | null; cacheHint: CmsCacheHint }> {
  void request;
  throw new Error("not implemented: slice 11 Phase 4 (T022)");
}
