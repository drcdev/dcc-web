// Where the home and About pages read posts from, now that they are drawn on request (slice 8,
// research R10). The Worker cannot import src/lib/posts.ts, which reads the file-based posts and
// pulls in the Sätteri processor. These two readers are placeholders that find no posts until the
// posts are read from EmDash (tasks T017 and later), so the sections that need posts draw nothing
// for them and the pages still render.
import type { PostSummary } from "../content/post-summary.ts";

export type { PostSummary };

/** Every post visible to a visitor, newest first. */
export async function getPostSummaries(): Promise<PostSummary[]> {
  return [];
}

/** Title and draft flag of every post, by slug (for the career steps that link to posts). */
export async function getPostLookup(): Promise<Map<string, { title: string; draft: boolean }>> {
  return new Map();
}
