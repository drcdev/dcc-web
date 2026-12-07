// Reads the reading paths for the home page's "Start here" section (specs/040-home-now-start-here,
// data-model.md "Derived: resolved home view"). Posts and projects are plain slugs resolved when the page
// is drawn (slice 8, FR-003, FR-003b; slice 10, FR-026): a rename is followed, and one that is missing or
// unpublished is left out. A project's reading time comes from its body's Portable Text (research R14).
import { getCollection } from "astro:content";
import { checkReadingPaths, type PathFile } from "../content/collections/reading-path-rules.ts";
import { resolveReadingPaths, type PathEntry, type ResolvedPath } from "./content/reading-path-view.ts";
import { namedPostsForRequest, namedProjectsForRequest } from "./cms/request-posts.ts";

export type { ResolvedPath };

export async function getReadingPaths(request: Request): Promise<ResolvedPath[]> {
  const entries = await getCollection("readingPaths");
  if (entries.length === 0) return [];

  const files: PathFile[] = entries.map((entry) => ({
    id: entry.id,
    file: entry.filePath ?? `src/content/reading-paths/${entry.id}.yaml`,
    data: entry.data,
  }));
  checkReadingPaths(files);

  const items = files.flatMap((file) => file.data.items);
  const named = await namedPostsForRequest(
    request,
    items.flatMap((item) => ("post" in item ? [item.post] : [])),
  );
  const namedProjects = await namedProjectsForRequest(
    request,
    items.flatMap((item) => ("project" in item ? [item.project] : [])),
  );
  const posts = new Map([...named].map(([slug, { title, href, minutesRead }]) => [slug, { title, href, minutesRead }] as const));
  const projects = new Map([...namedProjects].map(([slug, { title, href, minutesRead }]) => [slug, { title, href, minutesRead }] as const));
  // Temporary adapter until Phase 5 (T028) moves the pages onto src/lib/cms/reading-paths.ts: files become entries.
  const pathEntries = files.map(({ id, data }): PathEntry => ({
    id,
    title: data.title,
    description: data.description,
    position: data.position,
    items: data.items.map((item) => ("post" in item ? { kind: "post", entry: item.post } : { kind: "project", entry: item.project })),
  }));
  return resolveReadingPaths(pathEntries, { posts, projects });
}
