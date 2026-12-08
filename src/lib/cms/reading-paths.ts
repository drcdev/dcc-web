// The reading paths the home page draws (slice 11, FR-006; data-model.md sections 2 and 3). One list query of
// the published `reading_paths` entries; the posts and projects they name come from the shared draw
// (`namedPostsForRequest`, `namedProjectsForRequest`), which follows a renamed address through the slice 8
// resolver. A failed query throws, so the page answers the error page (SC3, SC6).
import { getEmDashCollection } from "emdash";
import { resolveReadingPaths, type PathEntry, type ResolvedPath } from "../content/reading-path-view.ts";
import type { CmsCacheHint } from "./posts.ts";
import { namedPostsForRequest, namedProjectsForRequest } from "./request-posts.ts";

interface RawEntry {
  id: string;
  data: Record<string, unknown>;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

function toPath(entry: RawEntry): PathEntry {
  const { data } = entry;
  const items = Array.isArray(data.items) ? (data.items as unknown[]) : [];
  return {
    id: entry.id,
    title: text(data.title),
    description: text(data.description),
    position: typeof data.position === "number" ? data.position : null,
    items: items.flatMap((item) => {
      const row = item as { kind?: unknown; entry?: unknown } | null;
      return row && typeof row.kind === "string" && typeof row.entry === "string" ? [{ kind: row.kind, entry: row.entry }] : [];
    }),
  };
}

/** The reading paths to draw, at most four. Throws when a read fails. */
export async function getReadingPaths(request: Request): Promise<{ paths: ResolvedPath[]; cacheHint: CmsCacheHint }> {
  const { entries, error, cacheHint } = await getEmDashCollection("reading_paths", { status: "published" });
  if (error) throw error;
  const paths = (entries as unknown as RawEntry[]).map(toPath);
  const named = (kind: string) => paths.flatMap((path) => path.items.filter((item) => item.kind === kind).map((item) => item.entry));
  const [posts, projects] = await Promise.all([namedPostsForRequest(request, named("post")), namedProjectsForRequest(request, named("project"))]);
  return {
    paths: resolveReadingPaths(paths, { posts, projects }),
    cacheHint,
  };
}
