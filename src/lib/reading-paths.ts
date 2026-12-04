// Reads the reading paths for the home page's "Start here" section (specs/040-home-now-start-here,
// data-model.md "Derived: resolved home view"). Posts are plain slugs resolved when the page is drawn
// (slice 8, FR-003, FR-003b): a rename is followed, and a post that is missing or unpublished is left out.
// Projects come from getPublishedProjects(), so a draft is left out of a production build only (FR-013).
// Every project a path names must exist (a draft counts as existing), so a draft is never a build error.
import { getCollection, render } from "astro:content";
import { projectHref } from "./content/addresses.ts";
import { checkReadingPaths, type PathFile } from "../content/collections/reading-path-rules.ts";
import { resolveReadingPaths, type ResolvedPath } from "./content/reading-path-view.ts";
import { namedPostsForRequest } from "./cms/request-posts.ts";
import { getPublishedProjects } from "./projects.ts";

export type { ResolvedPath };

export async function getReadingPaths(request: Request): Promise<ResolvedPath[]> {
  const entries = await getCollection("readingPaths");
  if (entries.length === 0) return [];

  const files: PathFile[] = entries.map((entry) => ({
    id: entry.id,
    file: entry.filePath ?? `src/content/reading-paths/${entry.id}.yaml`,
    data: {
      ...entry.data,
      items: entry.data.items.map((item) => ("post" in item ? { post: item.post } : { project: item.project.id })),
    },
  }));
  const allProjects = await getCollection("projects");
  checkReadingPaths(files, {
    projects: new Set(allProjects.map((entry) => entry.id)),
  });

  const named = await namedPostsForRequest(
    request,
    files.flatMap((file) => file.data.items.flatMap((item) => ("post" in item ? [item.post] : []))),
  );
  const posts = new Map([...named].map(([slug, { title, href, minutesRead }]) => [slug, { title, href, minutesRead }] as const));
  const projects = new Map(
    await Promise.all(
      (await getPublishedProjects()).map(async (entry) => {
        // The one reading-time plugin counts a project story's body as it counts a post's.
        const { remarkPluginFrontmatter } = await render(entry);
        const minutesRead = remarkPluginFrontmatter.minutesRead;
        if (typeof minutesRead !== "number") {
          throw new Error(
            `Project file ${entry.filePath ?? entry.id}: no reading time was calculated. Check that the reading-time plugin is registered in astro.config.mjs.`,
          );
        }
        return [entry.id, { title: entry.data.title, href: projectHref(entry.id), minutesRead }] as const;
      }),
    ),
  );
  return resolveReadingPaths(files, { posts, projects });
}
